
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// --------------------------------------------------
// VALIDATION
// --------------------------------------------------

const loanSchema = z.object({
  borrower_id: z.string().uuid("Please select a valid borrower."),

  principal_amount: z.coerce.number().positive().finite(),

  interest_amount: z.coerce.number().min(0).finite(),

  frequency: z.enum(["DAILY", "WEEKLY"]),

  installment_count: z.coerce
    .number()
    .int()
    .min(1)
    .max(1000),

  start_date: z.string().regex(
    /^\d{4}-\d{2}-\d{2}$/,
    "Invalid loan start date."
  ),
});

// Convert rupees into paise
function toPaise(amount: number): number {
  return Math.round(amount * 100);
}

// Convert paise into decimal string
function toRupees(paise: number): string {
  return (paise / 100).toFixed(2);
}

// --------------------------------------------------
// GET: FETCH ALL LOANS (ADMIN ONLY)
// --------------------------------------------------

export async function GET(request: NextRequest) {
  try {
    // 1. Authentication
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Please log in.",
        },
        { status: 401 }
      );
    }

    // 2. Admin authorization
    if (user.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          message: "Access denied. Admin permission required.",
        },
        { status: 403 }
      );
    }

    // 3. Search and status filters
    const searchParams = request.nextUrl.searchParams;

    const search = searchParams.get("search")?.trim() || "";
    const status = searchParams.get("status") || "";

    const allowedStatuses = [
      "",
      "ACTIVE",
      "COMPLETED",
      "CANCELLED",
    ];

    if (!allowedStatuses.includes(status)) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid loan status filter.",
        },
        { status: 400 }
      );
    }

    // 4. Fetch loans and borrower information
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
        l.end_date,
        l.status,
        l.created_at,

        COUNT(i.id)::int AS installment_count,

        COALESCE(
          SUM(i.amount_due),
          0
        ) AS scheduled_amount,

        COALESCE(
          SUM(i.amount_paid),
          0
        ) AS amount_paid,

        GREATEST(
          l.total_amount -
          COALESCE(SUM(i.amount_paid), 0),
          0
        ) AS outstanding_amount

      FROM loans l

      INNER JOIN borrowers b
        ON b.id = l.borrower_id

      LEFT JOIN installments i
        ON i.loan_id = l.id

      WHERE
        (
          ${search} = ''
          OR b.name ILIKE ${"%" + search + "%"}
          OR b.phone ILIKE ${"%" + search + "%"}
        )
        AND
        (
          ${status} = ''
          OR l.status = ${status}
        )

      GROUP BY
        l.id,
        b.id

      ORDER BY l.created_at DESC
    `;

    // 5. Return loans
    return NextResponse.json(
      {
        success: true,
        count: loans.length,
        loans,
      },
      { status: 200 }
    );

  } catch (error) {
    console.error("Fetch loans error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch loans.",
      },
      { status: 500 }
    );
  }
}

// --------------------------------------------------
// POST: CREATE LOAN AND GENERATE INSTALMENTS
// --------------------------------------------------

export async function POST(request: NextRequest) {
  try {
    // 1. Authentication
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          message: "Please log in.",
        },
        { status: 401 }
      );
    }

    // 2. Admin authorization
    if (user.role !== "ADMIN") {
      return NextResponse.json(
        {
          success: false,
          message: "Access denied. Admin permission required.",
        },
        { status: 403 }
      );
    }

    // 3. Read request body
    let body;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid request body.",
        },
        { status: 400 }
      );
    }

    // 4. Validate input
    const validation = loanSchema.safeParse(body);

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
      borrower_id,
      principal_amount,
      interest_amount,
      frequency,
      installment_count,
      start_date,
    } = validation.data;

    // 5. Validate calendar date
    const parsedDate = new Date(`${start_date}T00:00:00.000Z`);

    if (
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== start_date
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Please enter a valid loan start date.",
        },
        { status: 400 }
      );
    }

    // 6. Calculate amounts in paise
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
        {
          success: false,
          message: "Loan amount is too large or invalid.",
        },
        { status: 400 }
      );
    }

    // 7. Calculate instalment amounts
    const regularPaise = Math.floor(
      totalPaise / installment_count
    );

    const finalPaise =
      totalPaise -
      regularPaise * (installment_count - 1);

    if (regularPaise < 1) {
      return NextResponse.json(
        {
          success: false,
          message:
            "The loan amount is too small for this number of instalments.",
        },
        { status: 400 }
      );
    }

    const totalAmount = toRupees(totalPaise);
    const principalAmount = toRupees(principalPaise);
    const interestAmount = toRupees(interestPaise);

    const regularAmount = toRupees(regularPaise);
    const finalAmount = toRupees(finalPaise);

    // 8. Create loan and instalments
    const result = await sql`
      WITH new_loan AS (
        INSERT INTO loans (
          borrower_id,
          principal_amount,
          interest_amount,
          total_amount,
          frequency,
          start_date,
          end_date,
          status
        )
        SELECT
          b.id,
          CAST(${principalAmount} AS NUMERIC),
          CAST(${interestAmount} AS NUMERIC),
          CAST(${totalAmount} AS NUMERIC),
          ${frequency},
          CAST(${start_date} AS DATE),
          (
            CAST(${start_date} AS DATE) +
            CASE
              WHEN ${frequency} = 'DAILY'
                THEN ${installment_count}
              ELSE ${installment_count} * 7
            END
          ),
          'ACTIVE'

        FROM borrowers b

        WHERE b.id = CAST(${borrower_id} AS UUID)

        RETURNING
          id,
          borrower_id,
          principal_amount,
          interest_amount,
          total_amount,
          frequency,
          start_date,
          end_date,
          status
      ),

      generated AS (
        SELECT
          nl.id AS loan_id,
          gs.n AS installment_number,

          (
            nl.start_date +
            CASE
              WHEN nl.frequency = 'DAILY'
                THEN gs.n
              ELSE gs.n * 7
            END
          )::date AS due_date

        FROM new_loan nl

        CROSS JOIN generate_series(
          1,
          ${installment_count}
        ) AS gs(n)
      ),

      inserted_installments AS (
        INSERT INTO installments (
          loan_id,
          installment_number,
          due_date,
          amount_due,
          amount_paid,
          status
        )

        SELECT
          g.loan_id,
          g.installment_number,
          g.due_date,

          CAST(
            CASE
              WHEN g.installment_number = ${installment_count}
                THEN ${finalAmount}
              ELSE ${regularAmount}
            END AS NUMERIC
          ),

          CAST(0 AS NUMERIC),
          'PENDING'

        FROM generated g

        RETURNING id
      )

      SELECT
        nl.*,

        (
          SELECT COUNT(*)
          FROM inserted_installments
        )::int AS installments_created

      FROM new_loan nl
    `;

    // 9. Check borrower existence
    if (result.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Borrower not found. Please select an existing borrower.",
        },
        { status: 404 }
      );
    }

    // 10. Success response
    return NextResponse.json(
      {
        success: true,
        message: "Loan created successfully.",
        loan: result[0],
      },
      { status: 201 }
    );

  } catch (error) {
    console.error("Create loan error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to create loan. Please try again.",
      },
      { status: 500 }
    );
  }
}
