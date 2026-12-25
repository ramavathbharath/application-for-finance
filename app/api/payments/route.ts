
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { z } from "zod";
import { randomUUID } from "crypto";
import { Pool } from "@neondatabase/serverless";

// ==========================================
// TYPES
// ==========================================

interface InstallmentRow {
  id: string;
  loan_id: string;
  amount_due: string | number;
  amount_paid: string | number;
  remaining_amount: string | number;
}

interface LoanRow {
  id: string;
  borrower_id: string;
  status: string;
}

interface PaymentRow {
  id: string;
  borrower_id: string;
  loan_id: string;
  collected_by: string;
  amount: string | number;
  payment_method: string;
  receipt_number: string;
  payment_date: string;
  notes: string;
}

// ==========================================
// PAYMENT VALIDATION
// ==========================================

const paymentSchema = z.object({
  borrower_id: z.string().uuid(),
  loan_id: z.string().uuid(),

  payment_method: z.enum([
    "CASH",
    "UPI",
    "BANK_TRANSFER",
  ]),

  notes: z.string().max(500).optional().default(""),

  allocations: z.array(
    z.object({
      installment_id: z.string().uuid(),
      amount: z.coerce.number().positive().finite(),
    })
  ).min(1),
});

// ==========================================
// GET: FETCH ACTIVE LOANS AND INSTALMENTS
// ==========================================

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Access denied" },
        { status: 403 }
      );
    }

    const loans = await sql`
      SELECT
        l.id,
        l.borrower_id,
        b.name AS borrower_name,
        b.phone AS borrower_phone,
        l.principal_amount,
        l.interest_amount,
        l.total_amount,
        l.frequency,
        l.start_date,
        l.status,
        COALESCE(
          SUM(i.amount_due - i.amount_paid),
          0
        ) AS outstanding_amount
      FROM loans l
      JOIN borrowers b ON b.id = l.borrower_id
      LEFT JOIN installments i ON i.loan_id = l.id
      WHERE l.status = 'ACTIVE'
      GROUP BY
        l.id,
        b.id,
        b.name,
        b.phone
      HAVING COALESCE(
        SUM(i.amount_due - i.amount_paid),
        0
      ) > 0
      ORDER BY b.name ASC
    `;

    const installments = await sql`
      SELECT
        i.id,
        i.loan_id,
        i.installment_number,
        i.due_date,
        i.amount_due,
        i.amount_paid,
        (i.amount_due - i.amount_paid) AS remaining_amount,
        i.status
      FROM installments i
      JOIN loans l ON l.id = i.loan_id
      WHERE l.status = 'ACTIVE'
        AND i.amount_paid < i.amount_due
      ORDER BY i.due_date ASC, i.installment_number ASC
    `;

    return NextResponse.json({
      success: true,
      loans,
      installments,
    });

  } catch (error) {
    console.error("Payment API GET error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to load payment collection data.",
      },
      { status: 500 }
    );
  }
}

// ==========================================
// POST: RECORD PAYMENT SAFELY
// ==========================================

export async function POST(request: NextRequest) {
  let pool: Pool | null = null;

  // Neon Pool.connect has overloaded TypeScript signatures.
  // This variable holds the connected PoolClient.
  let client: any = null;

  let transactionStarted = false;

  try {
    // 1. Authenticate user.
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Access denied" },
        { status: 403 }
      );
    }

    // 2. Validate request.
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid JSON request.",
        },
        { status: 400 }
      );
    }

    const parsed = paymentSchema.safeParse(body);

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
      borrower_id,
      loan_id,
      payment_method,
      notes,
      allocations,
    } = parsed.data;

    // 3. Convert amounts into paise.
    const normalizedAllocations: Array<{
      installment_id: string;
      amount_paise: number;
      amount: string;
    }> = allocations.map(
      (item: typeof allocations[number]) => {
        const amountPaise = Math.round(item.amount * 100);

        return {
          installment_id: item.installment_id,
          amount_paise: amountPaise,
          amount: (amountPaise / 100).toFixed(2),
        };
      }
    );

    // Reject amounts with more than two decimal places.
    if (
      normalizedAllocations.some(
        (item, index) =>
          !Number.isSafeInteger(item.amount_paise) ||
          item.amount_paise <= 0 ||
          Math.abs(
            allocations[index].amount * 100 - item.amount_paise
          ) > 0.000001
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid payment amount. Use at most two decimal places.",
        },
        { status: 400 }
      );
    }

    // Reject duplicate instalments.
    const installmentIds = normalizedAllocations.map(
      (item) => item.installment_id
    );

    if (
      new Set(installmentIds).size !== installmentIds.length
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Duplicate instalments are not allowed.",
        },
        { status: 400 }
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
      return NextResponse.json(
        {
          success: false,
          message: "Invalid total payment amount.",
        },
        { status: 400 }
      );
    }

    const totalAmount = (totalPaise / 100).toFixed(2);

    // 4. Create database connection.
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 1,
    });

    client = await pool.connect();

    // 5. Start transaction.
    await client.query("BEGIN");
    transactionStarted = true;

    // 6. Lock loan row.
    const loanResult = await client.query(
      `
        SELECT id, borrower_id, status
        FROM loans
        WHERE id = $1
        FOR UPDATE
      `,
      [loan_id]
    );

    const loanRows = loanResult.rows as LoanRow[];

    if (loanRows.length === 0) {
      throw new Error("LOAN_NOT_FOUND");
    }

    const loan = loanRows[0];

    if (
      loan.borrower_id !== borrower_id ||
      loan.status !== "ACTIVE"
    ) {
      throw new Error("INVALID_LOAN");
    }

    // 7. Lock selected instalments.
    const installmentResult = await client.query(
      `
        SELECT
          id,
          loan_id,
          amount_due,
          amount_paid,
          (amount_due - amount_paid) AS remaining_amount
        FROM installments
        WHERE id = ANY($1::uuid[])
          AND loan_id = $2
        ORDER BY id
        FOR UPDATE
      `,
      [installmentIds, loan_id]
    );

    const installmentRows =
      installmentResult.rows as InstallmentRow[];

    if (
      installmentRows.length !== normalizedAllocations.length
    ) {
      throw new Error("INVALID_INSTALLMENTS");
    }

    // 8. Verify every instalment and its full remaining amount.
    const installmentMap = new Map<string, InstallmentRow>(
      installmentRows.map(
        (item: InstallmentRow) => [item.id, item]
      )
    );

    for (const allocation of normalizedAllocations) {
      const installment = installmentMap.get(
        allocation.installment_id
      );

      if (!installment) {
        throw new Error("INVALID_INSTALLMENTS");
      }

      const remainingPaise = Math.round(
        Number(installment.remaining_amount) * 100
      );

      if (
        remainingPaise <= 0 ||
        remainingPaise !== allocation.amount_paise
      ) {
        throw new Error("AMOUNT_MISMATCH");
      }
    }

    // 9. Generate unique receipt number.
    const receiptNumber = `RCP-${Date.now()}-${randomUUID()
      .slice(0, 8)
      .toUpperCase()}`;

    // 10. Insert payment record.
    const paymentResult = await client.query(
      `
        INSERT INTO payments (
          borrower_id,
          loan_id,
          collected_by,
          amount,
          payment_method,
          receipt_number,
          payment_date,
          notes
        )
        VALUES (
          $1,
          $2,
          $3,
          $4::numeric,
          $5,
          $6,
          NOW(),
          $7
        )
        RETURNING
          id,
          borrower_id,
          loan_id,
          collected_by,
          amount,
          payment_method,
          receipt_number,
          payment_date,
          notes
      `,
      [
        borrower_id,
        loan_id,
        user.id,
        totalAmount,
        payment_method,
        receiptNumber,
        notes,
      ]
    );

    const paymentRows =
      paymentResult.rows as PaymentRow[];

    const payment = paymentRows[0];

    if (!payment) {
      throw new Error("PAYMENT_INSERT_FAILED");
    }

    // 11. Insert allocations and update instalments.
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
          payment.id,
          allocation.installment_id,
          allocation.amount,
        ]
      );

      const updateResult = await client.query(
        `
          UPDATE installments
          SET
            amount_paid = amount_due,
            status = 'PAID'
          WHERE id = $1
            AND loan_id = $2
            AND amount_paid < amount_due
          RETURNING id
        `,
        [
          allocation.installment_id,
          loan_id,
        ]
      );

      if (updateResult.rows.length !== 1) {
        throw new Error("INSTALLMENT_UPDATE_FAILED");
      }
    }

    // 12. Check outstanding instalments.
    const outstandingResult = await client.query(
      `
        SELECT COUNT(*)::int AS remaining_count
        FROM installments
        WHERE loan_id = $1
          AND amount_paid < amount_due
      `,
      [loan_id]
    );

    const remainingCount: number = Number(
      outstandingResult.rows[0].remaining_count
    );

    // 13. Complete loan if everything is paid.
    if (remainingCount === 0) {
      await client.query(
        `
          UPDATE loans
          SET status = 'COMPLETED'
          WHERE id = $1
            AND status = 'ACTIVE'
        `,
        [loan_id]
      );
    }

    // 14. Commit transaction.
    await client.query("COMMIT");
    transactionStarted = false;

    return NextResponse.json({
      success: true,
      message: "Payment recorded successfully.",
      payment,
      remaining_installments: remainingCount,
    });

  } catch (error) {
    // Roll back all changes if anything fails.
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Payment rollback error:", rollbackError);
      }
    }

    console.error("Payment API POST error:", error);

    const errorMessage =
      error instanceof Error ? error.message : "";

    if (errorMessage === "LOAN_NOT_FOUND") {
      return NextResponse.json(
        {
          success: false,
          message: "Loan not found.",
        },
        { status: 404 }
      );
    }

    if (errorMessage === "INVALID_LOAN") {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid borrower or inactive loan.",
        },
        { status: 400 }
      );
    }

    if (errorMessage === "INVALID_INSTALLMENTS") {
      return NextResponse.json(
        {
          success: false,
          message: "One or more selected instalments are invalid.",
        },
        { status: 400 }
      );
    }

    if (errorMessage === "AMOUNT_MISMATCH") {
      return NextResponse.json(
        {
          success: false,
          message: "Payment must cover the exact remaining amount of each selected instalment.",
        },
        { status: 400 }
      );
    }

    if (errorMessage === "INSTALLMENT_UPDATE_FAILED") {
      return NextResponse.json(
        {
          success: false,
          message: "An instalment could not be updated. Payment was rolled back.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Failed to record payment. No partial database changes were saved.",
      },
      { status: 500 }
    );

  } finally {
    // Always release database resources.
    if (client) {
      client.release();
    }

    if (pool) {
      await pool.end();
    }
  }
}
