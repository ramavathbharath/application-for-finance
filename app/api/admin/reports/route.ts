
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    // Admin-only access
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Please login first." },
        { status: 401 }
      );
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Access denied." },
        { status: 403 }
      );
    }

    // Optional date filters
    const searchParams = request.nextUrl.searchParams;

    const fromDate = searchParams.get("from");
    const toDate = searchParams.get("to");

    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

    if (
      (fromDate && !dateRegex.test(fromDate)) ||
      (toDate && !dateRegex.test(toDate))
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid date format. Use YYYY-MM-DD." },
        { status: 400 }
      );
    }

    if (fromDate && toDate && fromDate > toDate) {
      return NextResponse.json(
        { success: false, message: "Start date cannot be after end date." },
        { status: 400 }
      );
    }

    // 1. Collection summary
    const collectionSummary = await sql`
      SELECT
        COUNT(*) AS total_payments,
        COALESCE(SUM(amount), 0) AS total_collected
      FROM payments
      WHERE
        (${fromDate}::date IS NULL OR payment_date::date >= ${fromDate}::date)
        AND
        (${toDate}::date IS NULL OR payment_date::date <= ${toDate}::date)
    `;

    // 2. Daily collections
    const dailyCollections = await sql`
      SELECT
        payment_date::date AS collection_date,
        COUNT(*) AS payment_count,
        COALESCE(SUM(amount), 0) AS total_amount
      FROM payments
      WHERE
        (${fromDate}::date IS NULL OR payment_date::date >= ${fromDate}::date)
        AND
        (${toDate}::date IS NULL OR payment_date::date <= ${toDate}::date)
      GROUP BY payment_date::date
      ORDER BY collection_date DESC
    `;

    // 3. Weekly collections
    const weeklyCollections = await sql`
      SELECT
        DATE_TRUNC('week', payment_date)::date AS week_start,
        COUNT(*) AS payment_count,
        COALESCE(SUM(amount), 0) AS total_amount
      FROM payments
      WHERE
        (${fromDate}::date IS NULL OR payment_date::date >= ${fromDate}::date)
        AND
        (${toDate}::date IS NULL OR payment_date::date <= ${toDate}::date)
      GROUP BY DATE_TRUNC('week', payment_date)
      ORDER BY week_start DESC
    `;

    // 4. Monthly collections
    const monthlyCollections = await sql`
      SELECT
        DATE_TRUNC('month', payment_date)::date AS month_start,
        COUNT(*) AS payment_count,
        COALESCE(SUM(amount), 0) AS total_amount
      FROM payments
      WHERE
        (${fromDate}::date IS NULL OR payment_date::date >= ${fromDate}::date)
        AND
        (${toDate}::date IS NULL OR payment_date::date <= ${toDate}::date)
      GROUP BY DATE_TRUNC('month', payment_date)
      ORDER BY month_start DESC
    `;

    // 5. Outstanding loan summary
    const outstandingSummary = await sql`
      SELECT
        COUNT(DISTINCT l.id) AS loans_with_outstanding,
        COUNT(i.id) AS pending_installments,
        COALESCE(
          SUM(i.amount_due - i.amount_paid),
          0
        ) AS total_outstanding
      FROM loans l
      JOIN installments i ON i.loan_id = l.id
      WHERE
        l.status = 'ACTIVE'
        AND i.amount_due > i.amount_paid
    `;

    // 6. Overdue installments
    const overdueInstallments = await sql`
      SELECT
        i.id AS installment_id,
        i.installment_number,
        i.due_date,
        i.amount_due,
        i.amount_paid,
        (i.amount_due - i.amount_paid) AS remaining_amount,
        b.id AS borrower_id,
        b.name AS borrower_name,
        b.phone AS borrower_phone,
        l.id AS loan_id
      FROM installments i
      JOIN loans l ON l.id = i.loan_id
      JOIN borrowers b ON b.id = l.borrower_id
      WHERE
        l.status = 'ACTIVE'
        AND i.due_date < (NOW() AT TIME ZONE 'Asia/Kolkata')::date
        AND i.amount_due > i.amount_paid
      ORDER BY i.due_date ASC
    `;

    // 7. Borrower-wise report
    const borrowerWise = await sql`
      SELECT
        b.id AS borrower_id,
        b.name AS borrower_name,
        b.phone AS borrower_phone,

        COUNT(DISTINCT l.id) AS total_loans,

        COALESCE(
          SUM(DISTINCT l.total_amount),
          0
        ) AS total_loan_amount,

        COALESCE(
          (
            SELECT SUM(p.amount)
            FROM payments p
            WHERE p.borrower_id = b.id
              AND (${fromDate}::date IS NULL OR p.payment_date::date >= ${fromDate}::date)
              AND (${toDate}::date IS NULL OR p.payment_date::date <= ${toDate}::date)
          ),
          0
        ) AS total_collected,

        COALESCE(
          (
            SELECT SUM(i.amount_due - i.amount_paid)
            FROM installments i
            JOIN loans loan2 ON loan2.id = i.loan_id
            WHERE loan2.borrower_id = b.id
              AND loan2.status = 'ACTIVE'
              AND i.amount_due > i.amount_paid
          ),
          0
        ) AS outstanding_amount

      FROM borrowers b
      LEFT JOIN loans l ON l.borrower_id = b.id
      GROUP BY b.id, b.name, b.phone
      ORDER BY b.name ASC
    `;

    // 8. Recent payments
    const recentPayments = await sql`
      SELECT
        p.id,
        p.receipt_number,
        p.amount,
        p.payment_method,
        p.payment_date,
        b.name AS borrower_name,
        b.phone AS borrower_phone
      FROM payments p
      JOIN borrowers b ON b.id = p.borrower_id
      WHERE
        (${fromDate}::date IS NULL OR p.payment_date::date >= ${fromDate}::date)
        AND
        (${toDate}::date IS NULL OR p.payment_date::date <= ${toDate}::date)
      ORDER BY p.payment_date DESC
      LIMIT 20
    `;

    return NextResponse.json({
      success: true,

      filters: {
        from: fromDate,
        to: toDate,
      },

      collection_summary: collectionSummary[0],

      daily_collections: dailyCollections,

      weekly_collections: weeklyCollections,

      monthly_collections: monthlyCollections,

      outstanding_summary: outstandingSummary[0],

      overdue_installments: overdueInstallments,

      borrower_wise: borrowerWise,

      recent_payments: recentPayments,
    });
  } catch (error) {
    console.error("Reports API error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to generate reports.",
      },
      { status: 500 }
    );
  }
}
