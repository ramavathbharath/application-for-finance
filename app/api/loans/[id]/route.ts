import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { Pool } from "@neondatabase/serverless";

// ==========================================
// VALIDATION
// ==========================================

const updateLoanSchema = z.object({
  principal_amount: z.coerce.number().positive().finite(),
  interest_amount: z.coerce.number().min(0).finite(),
  frequency: z.enum(["DAILY", "WEEKLY"]),
  installment_count: z.coerce.number().int().min(1).max(1000),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),

  borrower: z
    .object({
      name: z.string().trim().min(2).max(100),
      phone: z.string().trim().min(10).max(15),
      address: z.string().trim().max(1000).optional().default(""),
      identity_number: z.string().trim().max(100).optional().default(""),
    })
    .optional(),
});

function toPaise(amount: number | string): number {
  return Math.round(Number(amount) * 100);
}

function toRupees(paise: number): string {
  return (paise / 100).toFixed(2);
}

function addDays(dateString: string, days: number): string {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dueDateFor(
  startDate: string,
  frequency: "DAILY" | "WEEKLY",
  installmentNumber: number
): string {
  return addDays(
    startDate,
    installmentNumber * (frequency === "DAILY" ? 1 : 7)
  );
}

// ==========================================
// GET: FETCH ONE LOAN
// ==========================================

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let pool: Pool | null = null;

  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Please log in." },
        { status: 401 }
      );
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Access denied." },
        { status: 403 }
      );
    }

    const { id } = await context.params;

    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 1,
    });

    const client = await pool.connect();

    try {
      const result = await client.query(
        `
          SELECT
            l.id,
            l.borrower_id,
            b.name AS borrower_name,
            b.phone AS borrower_phone,
            b.address AS borrower_address,
            b.identity_number AS borrower_identity_number,
            l.principal_amount,
            l.interest_amount,
            l.total_amount,
            l.frequency,
            l.start_date,
            l.end_date,
            l.status,

            (
              SELECT COUNT(*)::int
              FROM installments i
              WHERE i.loan_id = l.id
            ) AS installment_count,

            (
              SELECT COUNT(*)::int
              FROM payments p
              WHERE p.loan_id = l.id
            ) AS payment_count,

            (
              SELECT COALESCE(SUM(p.amount), 0)::numeric
              FROM payments p
              WHERE p.loan_id = l.id
            ) AS total_paid

          FROM loans l
          INNER JOIN borrowers b
            ON b.id = l.borrower_id
          WHERE l.id = $1
        `,
        [id]
      );

      if (result.rows.length === 0) {
        return NextResponse.json(
          { success: false, message: "Loan not found." },
          { status: 404 }
        );
      }

      const loan = result.rows[0];

      return NextResponse.json({
        success: true,
        loan,
        editable: loan.status === "ACTIVE",
        can_edit_financials: loan.status === "ACTIVE",
        can_edit_borrower: true,
      });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Fetch individual loan error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to fetch loan details." },
      { status: 500 }
    );
  } finally {
    if (pool) {
      await pool.end();
    }
  }
}

// ==========================================
// PUT: UPDATE LOAN AND BORROWER
// ==========================================

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  let pool: Pool | null = null;
  let client: any = null;
  let transactionStarted = false;

  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Please log in." },
        { status: 401 }
      );
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Access denied." },
        { status: 403 }
      );
    }

    const { id } = await context.params;

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid request body." },
        { status: 400 }
      );
    }

    const validation = updateLoanSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check the loan details.",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const {
      principal_amount,
      interest_amount,
      frequency,
      installment_count,
      start_date,
      borrower,
    } = validation.data;

    // Validate the calendar date.
    const parsedDate = new Date(`${start_date}T00:00:00.000Z`);

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== start_date
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid loan start date." },
        { status: 400 }
      );
    }

    // Calculate financial values in paise.
    const principalPaise = toPaise(principal_amount);
    const interestPaise = toPaise(interest_amount);
    const totalPaise = principalPaise + interestPaise;

    if (
      !Number.isSafeInteger(principalPaise) ||
      !Number.isSafeInteger(interestPaise) ||
      !Number.isSafeInteger(totalPaise) ||
      principalPaise <= 0 ||
      interestPaise < 0
    ) {
      return NextResponse.json(
        { success: false, message: "Loan amount is invalid or too large." },
        { status: 400 }
      );
    }

    if (Math.floor(totalPaise / installment_count) < 1) {
      return NextResponse.json(
        {
          success: false,
          message: "Loan amount is too small for this number of instalments.",
        },
        { status: 400 }
      );
    }

    const principalAmount = toRupees(principalPaise);
    const interestAmount = toRupees(interestPaise);
    const totalAmount = toRupees(totalPaise);

    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 1,
    });

    client = await pool.connect();

    await client.query("BEGIN");
    transactionStarted = true;

    // 1. Lock the loan first. Payment APIs also lock this row.
    const loanResult = await client.query(
      `
        SELECT
          id,
          borrower_id,
          principal_amount,
          interest_amount,
          total_amount,
          frequency,
          start_date,
          status
        FROM loans
        WHERE id = $1
        FOR UPDATE
      `,
      [id]
    );

    if (loanResult.rows.length === 0) {
      throw new Error("LOAN_NOT_FOUND");
    }

    const existingLoan = loanResult.rows[0];

    if (existingLoan.status !== "ACTIVE") {
      throw new Error("LOAN_NOT_EDITABLE");
    }

    // 2. Lock the borrower profile.
    const borrowerResult = await client.query(
      `
        SELECT id
        FROM borrowers
        WHERE id = $1
        FOR UPDATE
      `,
      [existingLoan.borrower_id]
    );

    if (borrowerResult.rows.length === 0) {
      throw new Error("BORROWER_NOT_FOUND");
    }

    // 3. Lock all instalments and identify rows that must be preserved.
    const installmentResult = await client.query(
      `
        SELECT
          i.id,
          i.installment_number,
          i.due_date,
          i.amount_due,
          i.amount_paid,
          i.status,

          EXISTS (
            SELECT 1
            FROM payment_allocations pa
            WHERE pa.installment_id = i.id
          ) AS has_payment_allocation,

          EXISTS (
            SELECT 1
            FROM notifications n
            WHERE n.installment_id = i.id
          ) AS has_notification,

          EXISTS (
            SELECT 1
            FROM call_logs cl
            WHERE cl.installment_id = i.id
          ) AS has_call_log

        FROM installments i
        WHERE i.loan_id = $1
        ORDER BY i.installment_number
        FOR UPDATE
      `,
      [id]
    );

    const installments = installmentResult.rows;

    const protectedInstallments = installments.filter(
      (item: any) =>
        Number(item.amount_paid) > 0 ||
        item.has_payment_allocation ||
        item.has_notification ||
        item.has_call_log
    );

    const fullyPaidInstallments = installments.filter(
      (item: any) =>
        Number(item.amount_paid) >= Number(item.amount_due) &&
        Number(item.amount_paid) > 0
    );

    // A protected instalment cannot be removed by reducing the count.
    const highestProtectedNumber = protectedInstallments.reduce(
      (highest: number, item: any) =>
        Math.max(highest, Number(item.installment_number)),
      0
    );

    if (installment_count < highestProtectedNumber) {
      throw new Error("INSTALLMENT_COUNT_TOO_LOW");
    }

    // 4. Check payment totals and allocation consistency.
    const paymentTotalsResult = await client.query(
      `
        SELECT
          COALESCE(
            (SELECT SUM(p.amount) FROM payments p WHERE p.loan_id = $1),
            0
          )::numeric AS payment_total,

          COALESCE(
            (SELECT SUM(i.amount_paid) FROM installments i WHERE i.loan_id = $1),
            0
          )::numeric AS installment_paid_total,

          COALESCE(
            (
              SELECT SUM(pa.allocated_amount)
              FROM payment_allocations pa
              INNER JOIN installments i
                ON i.id = pa.installment_id
              WHERE i.loan_id = $1
            ),
            0
          )::numeric AS allocation_total
      `,
      [id]
    );

    const totals = paymentTotalsResult.rows[0];

    const paymentTotalPaise = toPaise(totals.payment_total);
    const installmentPaidPaise = toPaise(totals.installment_paid_total);
    const allocationTotalPaise = toPaise(totals.allocation_total);

    if (
      paymentTotalPaise !== allocationTotalPaise ||
      paymentTotalPaise !== installmentPaidPaise
    ) {
      throw new Error("PAYMENT_TOTALS_INCONSISTENT");
    }

    if (totalPaise < paymentTotalPaise) {
      throw new Error("NEW_TOTAL_BELOW_PAID");
    }

    // 5. Determine whether the borrower profile has changed.
    if (borrower) {
      await client.query(
        `
          UPDATE borrowers
          SET
            name = $2,
            phone = $3,
            address = $4,
            identity_number = $5
          WHERE id = $1
        `,
        [
          existingLoan.borrower_id,
          borrower.name,
          borrower.phone,
          borrower.address,
          borrower.identity_number,
        ]
      );

      // Saved pending messages contain the old borrower name/phone context.
      await client.query(
        `
          UPDATE notifications
          SET
            status = 'CANCELLED',
            error_message = 'Cancelled because the borrower profile was updated.',
            updated_at = NOW()
          WHERE borrower_id = $1
            AND status = 'PENDING'
        `,
        [existingLoan.borrower_id]
      );
    }

    // 6. Calculate how much remains after existing payments.
    const remainingPaise = totalPaise - paymentTotalPaise;

    const fullyPaidCount = fullyPaidInstallments.length;
    const openInstallmentCount = installment_count - fullyPaidCount;

    if (openInstallmentCount < 0) {
      throw new Error("INSTALLMENT_COUNT_TOO_LOW");
    }

    if (openInstallmentCount === 0 && remainingPaise > 0) {
      throw new Error("NO_INSTALLMENTS_FOR_REMAINING_BALANCE");
    }

    const regularRemainingPaise =
      openInstallmentCount > 0
        ? Math.floor(remainingPaise / openInstallmentCount)
        : 0;

    const finalRemainingPaise =
      openInstallmentCount > 0
        ? remainingPaise -
          regularRemainingPaise * (openInstallmentCount - 1)
        : 0;

    // 7. Cancel pending reminders for this loan before changing its schedule.
    const scheduleChanged =
      Number(existingLoan.principal_amount) !== principal_amount ||
      Number(existingLoan.interest_amount) !== interest_amount ||
      existingLoan.frequency !== frequency ||
      String(existingLoan.start_date).slice(0, 10) !== start_date ||
      installments.length !== installment_count;

    if (scheduleChanged) {
      await client.query(
        `
          UPDATE notifications
          SET
            status = 'CANCELLED',
            error_message = 'Cancelled because the loan instalment schedule was updated.',
            updated_at = NOW()
          WHERE installment_id IN (
            SELECT id
            FROM installments
            WHERE loan_id = $1
          )
          AND status = 'PENDING'
        `,
        [id]
      );
    }

    // 8. Reject any protected instalment outside the new schedule.
    const protectedOutsideSchedule = protectedInstallments.some(
      (item: any) => Number(item.installment_number) > installment_count
    );

    if (protectedOutsideSchedule) {
      throw new Error("INSTALLMENT_COUNT_TOO_LOW");
    }

    // 9. Delete only unreferenced instalments beyond the new count.
    await client.query(
      `
        DELETE FROM installments i
        WHERE i.loan_id = $1
          AND i.installment_number > $2
          AND COALESCE(i.amount_paid, 0) = 0

          AND NOT EXISTS (
            SELECT 1
            FROM payment_allocations pa
            WHERE pa.installment_id = i.id
          )

          AND NOT EXISTS (
            SELECT 1
            FROM notifications n
            WHERE n.installment_id = i.id
          )

          AND NOT EXISTS (
            SELECT 1
            FROM call_logs cl
            WHERE cl.installment_id = i.id
          )
      `,
      [id, installment_count]
    );

    // 10. Update the loan's financial terms.
    const endDate = dueDateFor(start_date, frequency, installment_count);

    await client.query(
      `
        UPDATE loans
        SET
          principal_amount = $2::numeric,
          interest_amount = $3::numeric,
          total_amount = $4::numeric,
          frequency = $5,
          start_date = $6::date,
          end_date = $7::date
        WHERE id = $1
      `,
      [
        id,
        principalAmount,
        interestAmount,
        totalAmount,
        frequency,
        start_date,
        endDate,
      ]
    );

    // 11. Reuse existing rows or insert missing rows.
    const installmentByNumber = new Map<number, any>();

    for (const item of installments) {
      installmentByNumber.set(Number(item.installment_number), item);
    }

    let openIndex = 0;

    for (let number = 1; number <= installment_count; number++) {
      const existing = installmentByNumber.get(number);

      const dueDate = dueDateFor(start_date, frequency, number);

      if (
        existing &&
        Number(existing.amount_paid) >= Number(existing.amount_due) &&
        Number(existing.amount_paid) > 0
      ) {
        // Fully paid instalments are historical records.
        // Keep their original amount and due date unchanged.
        continue;
      }

      const paidPaise = existing
        ? toPaise(existing.amount_paid)
        : 0;

      openIndex++;

      const remainingForThisInstallment =
        openIndex === openInstallmentCount
          ? finalRemainingPaise
          : regularRemainingPaise;

      const newAmountDuePaise =
        paidPaise + remainingForThisInstallment;

      if (newAmountDuePaise <= 0) {
        throw new Error("INVALID_INSTALLMENT_AMOUNT");
      }

      const newAmountDue = toRupees(newAmountDuePaise);

      const newStatus =
        paidPaise > 0
          ? "PARTIAL"
          : "PENDING";

      if (existing) {
        await client.query(
          `
            UPDATE installments
            SET
              due_date = $2::date,
              amount_due = $3::numeric,
              status = $4
            WHERE id = $1
          `,
          [
            existing.id,
            dueDate,
            newAmountDue,
            newStatus,
          ]
        );
      } else {
        await client.query(
          `
            INSERT INTO installments (
              loan_id,
              installment_number,
              due_date,
              amount_due,
              amount_paid,
              status
            )
            VALUES ($1, $2, $3::date, $4::numeric, 0, 'PENDING')
          `,
          [
            id,
            number,
            dueDate,
            newAmountDue,
          ]
        );
      }
    }

    // 12. Commit all changes together.
    await client.query("COMMIT");
    transactionStarted = false;

    return NextResponse.json({
      success: true,
      message: "Loan and borrower details updated successfully.",
      loan_id: id,
      installment_count,
      total_amount: totalAmount,
      total_paid: toRupees(paymentTotalPaise),
      remaining_amount: toRupees(remainingPaise),
      preserved_installments: protectedInstallments.length,
      cancelled_pending_notifications: true,
    });
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("Loan update rollback error:", rollbackError);
      }
    }

    console.error("Update loan error:", error);

    const message =
      error instanceof Error ? error.message : "";

    const errors: Record<
      string,
      { message: string; status: number }
    > = {
      LOAN_NOT_FOUND: {
        message: "Loan not found.",
        status: 404,
      },
      LOAN_NOT_EDITABLE: {
        message: "Completed or inactive loans cannot have their financial terms edited.",
        status: 409,
      },
      BORROWER_NOT_FOUND: {
        message: "Borrower record not found.",
        status: 404,
      },
      INSTALLMENT_COUNT_TOO_LOW: {
        message: "The new instalment count is too low. It must include every instalment that has payment, notification or call history.",
        status: 409,
      },
      NEW_TOTAL_BELOW_PAID: {
        message: "The new loan total cannot be less than the amount already paid.",
        status: 409,
      },
      PAYMENT_TOTALS_INCONSISTENT: {
        message: "Payment records and instalment allocations do not match. No changes were saved. Please review the payment history first.",
        status: 409,
      },
      NO_INSTALLMENTS_FOR_REMAINING_BALANCE: {
        message: "The new instalment count cannot accommodate the remaining balance.",
        status: 409,
      },
      INVALID_INSTALLMENT_AMOUNT: {
        message: "The new schedule would create an invalid instalment amount.",
        status: 400,
      },
    };

    if (errors[message]) {
      return NextResponse.json(
        {
          success: false,
          message: errors[message].message,
        },
        { status: errors[message].status }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update loan. No partial changes were saved.",
      },
      { status: 500 }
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