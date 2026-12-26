
import { NextRequest, NextResponse } from "next/server";
import { Pool } from "@neondatabase/serverless";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";

const editPaymentSchema = z.object({
  payment_method: z.enum(["CASH", "UPI", "BANK_TRANSFER"]),
  payment_date: z.string().datetime(),
  notes: z.string().max(500).default(""),
  allocations: z.array(
    z.object({
      installment_id: z.string().uuid(),
      amount: z.coerce.number().positive().finite(),
    })
  ).min(1),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

function errorResponse(message: string, status = 400) {
  return NextResponse.json(
    { success: false, message },
    { status }
  );
}

// ==========================================
// GET: FETCH PAYMENT AND EDITABLE INSTALMENTS
// ==========================================

export async function GET(
  _request: NextRequest,
  { params }: RouteContext
) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return errorResponse("Please login first.", 401);
    }

    if (user.role !== "ADMIN") {
      return errorResponse("Access denied.", 403);
    }

    const { id } = await params;

    if (!z.string().uuid().safeParse(id).success) {
      return errorResponse("Invalid payment ID.", 400);
    }

    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 1,
    });

    try {
      const client = await pool.connect();

      try {
        const paymentResult = await client.query(
          `
            SELECT
              p.id,
              p.borrower_id,
              p.loan_id,
              p.amount,
              p.payment_method,
              p.receipt_number,
              p.payment_date,
              p.notes,
              b.name AS borrower_name,
              b.phone AS borrower_phone
            FROM payments p
            JOIN borrowers b ON b.id = p.borrower_id
            WHERE p.id = $1
          `,
          [id]
        );

        if (paymentResult.rows.length === 0) {
          return errorResponse("Payment not found.", 404);
        }

        const payment = paymentResult.rows[0];

        const installmentResult = await client.query(
          `
            SELECT
              i.id,
              i.installment_number,
              i.due_date,
              i.amount_due,
              i.amount_paid,
              COALESCE(old_alloc.allocated_amount, 0) AS current_payment_allocation,

              (
                i.amount_paid -
                COALESCE(old_alloc.allocated_amount, 0)
              ) AS adjusted_amount_paid,

              (
                i.amount_due -
                (
                  i.amount_paid -
                  COALESCE(old_alloc.allocated_amount, 0)
                )
              ) AS remaining_amount

            FROM installments i

            LEFT JOIN (
              SELECT
                installment_id,
                SUM(allocated_amount) AS allocated_amount
              FROM payment_allocations
              WHERE payment_id = $1
              GROUP BY installment_id
            ) old_alloc
              ON old_alloc.installment_id = i.id

            WHERE i.loan_id = $2
            ORDER BY i.installment_number ASC
          `,
          [id, payment.loan_id]
        );

        const allocationResult = await client.query(
          `
            SELECT
              pa.installment_id,
              i.installment_number,
              i.due_date,
              pa.allocated_amount
            FROM payment_allocations pa
            JOIN installments i
              ON i.id = pa.installment_id
            WHERE pa.payment_id = $1
            ORDER BY i.installment_number
          `,
          [id]
        );

        return NextResponse.json({
          success: true,
          payment,
          installments: installmentResult.rows,
          allocations: allocationResult.rows,
        });
      } finally {
        client.release();
      }
    } finally {
      await pool.end();
    }
  } catch (error) {
    console.error("Payment edit GET error:", error);
    return errorResponse("Unable to load payment details.", 500);
  }
}

// ==========================================
// PUT: UPDATE PAYMENT SAFELY
// ==========================================

export async function PUT(
  request: NextRequest,
  { params }: RouteContext
) {
  let pool: Pool | null = null;

  // Use a flexible client type to avoid incorrect
  // ReturnType inference from the Neon Pool.connect overload.
  let client: any = null;

  let transactionStarted = false;

  try {
    const user = await getCurrentUser();

    if (!user) {
      return errorResponse("Please login first.", 401);
    }

    if (user.role !== "ADMIN") {
      return errorResponse("Access denied.", 403);
    }

    const { id } = await params;

    if (!z.string().uuid().safeParse(id).success) {
      return errorResponse("Invalid payment ID.", 400);
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return errorResponse("Invalid JSON request.", 400);
    }

    const parsed = editPaymentSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid payment details.",
          errors: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const {
      payment_method,
      payment_date,
      notes,
      allocations,
    } = parsed.data;

    // Convert payment amounts to paise.
    const normalizedAllocations = allocations.map((item) => {
      const amountPaise = Math.round(item.amount * 100);

      return {
        installment_id: item.installment_id,
        amount_paise: amountPaise,
        amount: (amountPaise / 100).toFixed(2),
      };
    });

    if (
      normalizedAllocations.some(
        (item, index) =>
          !Number.isSafeInteger(item.amount_paise) ||
          item.amount_paise <= 0 ||
          Math.abs(
            allocations[index].amount * 100 -
            item.amount_paise
          ) > 0.000001
      )
    ) {
      return errorResponse(
        "Invalid amount. Use at most two decimal places."
      );
    }

    const installmentIds = normalizedAllocations.map(
      (item) => item.installment_id
    );

    if (
      new Set(installmentIds).size !== installmentIds.length
    ) {
      return errorResponse(
        "Duplicate instalments are not allowed."
      );
    }

    const totalPaise = normalizedAllocations.reduce(
      (sum, item) => sum + item.amount_paise,
      0
    );

    if (
      !Number.isSafeInteger(totalPaise) ||
      totalPaise <= 0
    ) {
      return errorResponse("Invalid total payment amount.");
    }

    const totalAmount = (totalPaise / 100).toFixed(2);

    // Create database connection.
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 1,
    });

    client = await pool.connect();

    // Start transaction.
    await client.query("BEGIN");
    transactionStarted = true;

    // Read the loan ID so that we can lock the loan first.
    const initialPaymentResult = await client.query(
      `
        SELECT id, loan_id
        FROM payments
        WHERE id = $1
      `,
      [id]
    );

    if (initialPaymentResult.rows.length === 0) {
      throw new Error("PAYMENT_NOT_FOUND");
    }

    const loanId = initialPaymentResult.rows[0].loan_id;

    // Lock the loan to serialize payment changes for this loan.
    const loanResult = await client.query(
      `
        SELECT id, status
        FROM loans
        WHERE id = $1
        FOR UPDATE
      `,
      [loanId]
    );

    if (loanResult.rows.length === 0) {
      throw new Error("LOAN_NOT_FOUND");
    }

    // Lock the payment and verify it still belongs to this loan.
    const paymentResult = await client.query(
      `
        SELECT id, loan_id, borrower_id, receipt_number
        FROM payments
        WHERE id = $1
        FOR UPDATE
      `,
      [id]
    );

    if (
      paymentResult.rows.length === 0 ||
      paymentResult.rows[0].loan_id !== loanId
    ) {
      throw new Error("PAYMENT_NOT_FOUND");
    }

    // Lock every instalment belonging to the loan.
    const allInstallmentsResult = await client.query(
      `
        SELECT
          id,
          loan_id,
          amount_due,
          amount_paid
        FROM installments
        WHERE loan_id = $1
        ORDER BY id
        FOR UPDATE
      `,
      [loanId]
    );

    const installmentMap = new Map<
      string,
      {
        amount_due: number;
        amount_paid: number;
      }
    >();

    for (const item of allInstallmentsResult.rows) {
      installmentMap.set(item.id, {
        amount_due: Math.round(Number(item.amount_due) * 100),
        amount_paid: Math.round(Number(item.amount_paid) * 100),
      });
    }

    // Read this payment's existing allocations.
    const oldAllocationResult = await client.query(
      `
        SELECT installment_id, allocated_amount
        FROM payment_allocations
        WHERE payment_id = $1
      `,
      [id]
    );

    const oldAllocationMap = new Map<string, number>();

    for (const item of oldAllocationResult.rows) {
      const amountPaise = Math.round(
        Number(item.allocated_amount) * 100
      );

      oldAllocationMap.set(
        item.installment_id,
        (oldAllocationMap.get(item.installment_id) || 0) +
          amountPaise
      );
    }

    // Reverse the old payment in memory.
    const adjustedPaidMap = new Map<string, number>();

    for (const [installmentId, installment] of installmentMap) {
      const oldAmount =
        oldAllocationMap.get(installmentId) || 0;

      const adjustedPaid = installment.amount_paid - oldAmount;

      if (
        adjustedPaid < 0 ||
        adjustedPaid > installment.amount_due
      ) {
        throw new Error("INVALID_OLD_ALLOCATION");
      }

      adjustedPaidMap.set(installmentId, adjustedPaid);
    }

    // Verify every new allocation belongs to this loan
    // and pays the entire remaining instalment balance.
    const newAllocationMap = new Map<string, number>();

    for (const allocation of normalizedAllocations) {
      const installment = installmentMap.get(
        allocation.installment_id
      );

      if (!installment) {
        throw new Error("INVALID_INSTALLMENTS");
      }

      const adjustedPaid =
        adjustedPaidMap.get(allocation.installment_id) || 0;

      const remainingPaise =
        installment.amount_due - adjustedPaid;

      if (
        remainingPaise <= 0 ||
        remainingPaise !== allocation.amount_paise
      ) {
        throw new Error("AMOUNT_MISMATCH");
      }

      newAllocationMap.set(
        allocation.installment_id,
        allocation.amount_paise
      );
    }

    // Remove old allocations.
    await client.query(
      `
        DELETE FROM payment_allocations
        WHERE payment_id = $1
      `,
      [id]
    );

    // Recalculate every instalment from the reversed
    // payment plus the new allocations.
    for (const [installmentId, installment] of installmentMap) {
      const adjustedPaid =
        adjustedPaidMap.get(installmentId) || 0;

      const newAmount =
        newAllocationMap.get(installmentId) || 0;

      const finalPaid = adjustedPaid + newAmount;

      if (
        finalPaid < 0 ||
        finalPaid > installment.amount_due
      ) {
        throw new Error("INVALID_INSTALLMENT_BALANCE");
      }

      const status =
        finalPaid >= installment.amount_due
          ? "PAID"
          : "PENDING";

      await client.query(
        `
          UPDATE installments
          SET
            amount_paid = $1::numeric,
            status = $2
          WHERE id = $3
        `,
        [
          (finalPaid / 100).toFixed(2),
          status,
          installmentId,
        ]
      );
    }

    // Insert the new allocations.
    for (const allocation of normalizedAllocations) {
      await client.query(
        `
          INSERT INTO payment_allocations (
            payment_id,
            installment_id,
            allocated_amount
          )
          VALUES ($1, $2, $3::numeric)
        `,
        [
          id,
          allocation.installment_id,
          allocation.amount,
        ]
      );
    }

    // Update payment details. Receipt number is unchanged.
    const updatedPaymentResult = await client.query(
      `
        UPDATE payments
        SET
          amount = $1::numeric,
          payment_method = $2,
          payment_date = $3::timestamptz,
          notes = $4
        WHERE id = $5
        RETURNING
          id,
          amount,
          payment_method,
          receipt_number,
          payment_date,
          notes
      `,
      [
        totalAmount,
        payment_method,
        payment_date,
        notes,
        id,
      ]
    );

    // Recalculate loan status.
    const outstandingResult = await client.query(
      `
        SELECT COUNT(*)::int AS remaining_count
        FROM installments
        WHERE loan_id = $1
          AND amount_paid < amount_due
      `,
      [loanId]
    );

    const remainingCount =
      outstandingResult.rows[0].remaining_count;

    await client.query(
      `
        UPDATE loans
        SET status = $1
        WHERE id = $2
      `,
      [
        remainingCount === 0 ? "COMPLETED" : "ACTIVE",
        loanId,
      ]
    );

    // Commit transaction.
    await client.query("COMMIT");
    transactionStarted = false;

    return NextResponse.json({
      success: true,
      message: "Payment updated successfully.",
      payment: updatedPaymentResult.rows[0],
      remaining_installments: remainingCount,
    });
  } catch (error) {
    // Roll back all changes if anything fails.
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error(
          "Payment edit rollback error:",
          rollbackError
        );
      }
    }

    console.error("Payment edit PUT error:", error);

    const errorMessage =
      error instanceof Error ? error.message : "";

    if (errorMessage === "PAYMENT_NOT_FOUND") {
      return errorResponse("Payment not found.", 404);
    }

    if (errorMessage === "LOAN_NOT_FOUND") {
      return errorResponse("Associated loan not found.", 404);
    }

    if (errorMessage === "INVALID_INSTALLMENTS") {
      return errorResponse(
        "One or more selected instalments do not belong to this loan."
      );
    }

    if (errorMessage === "AMOUNT_MISMATCH") {
      return errorResponse(
        "Each selected instalment must be paid in full."
      );
    }

    if (
      errorMessage === "INVALID_OLD_ALLOCATION" ||
      errorMessage === "INVALID_INSTALLMENT_BALANCE"
    ) {
      return errorResponse(
        "The existing instalment balances are inconsistent. No changes were saved.",
        409
      );
    }

    return errorResponse(
      "Unable to update payment. All changes were rolled back.",
      500
    );
  } finally {
    if (client) {
      client.release();
    }

    if (pool) {
      await pool.end();
    }
  }
}
