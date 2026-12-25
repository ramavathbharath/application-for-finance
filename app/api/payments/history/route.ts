
import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET(request: NextRequest) {
  try {
    // Only Admin can access payment history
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

    // Read search and filter parameters
    const { searchParams } = new URL(request.url);

    const search = searchParams.get("search")?.trim() || "";
    const method = searchParams.get("method") || "ALL";

    const validMethods = ["ALL", "CASH", "UPI", "BANK_TRANSFER"];

    if (!validMethods.includes(method)) {
      return NextResponse.json(
        { success: false, message: "Invalid payment method." },
        { status: 400 }
      );
    }

    // Fetch payment history
    const payments = await sql`
      SELECT
        p.id,
        p.receipt_number,
        p.amount,
        p.payment_method,
        p.payment_date,
        p.notes,

        b.id AS borrower_id,
        b.name AS borrower_name,
        b.phone AS borrower_phone,

        l.id AS loan_id,

        u.name AS collected_by_name,

        COALESCE(
          json_agg(
            json_build_object(
              'installment_id', i.id,
              'installment_number', i.installment_number,
              'due_date', i.due_date,
              'allocated_amount', pa.allocated_amount
            )
            ORDER BY i.installment_number
          ) FILTER (WHERE pa.id IS NOT NULL),
          '[]'::json
        ) AS allocations

      FROM payments p

      INNER JOIN borrowers b
        ON b.id = p.borrower_id

      INNER JOIN loans l
        ON l.id = p.loan_id

      LEFT JOIN users u
        ON u.id = p.collected_by

      LEFT JOIN payment_allocations pa
        ON pa.payment_id = p.id

      LEFT JOIN installments i
        ON i.id = pa.installment_id

      WHERE
        (
          ${search} = ''
          OR b.name ILIKE ${"%" + search + "%"}
          OR b.phone ILIKE ${"%" + search + "%"}
          OR p.receipt_number ILIKE ${"%" + search + "%"}
        )

        AND (
          ${method} = 'ALL'
          OR p.payment_method = ${method}
        )

      GROUP BY
        p.id,
        b.id,
        b.name,
        b.phone,
        l.id,
        u.name

      ORDER BY p.payment_date DESC

      LIMIT 200
    `;

    return NextResponse.json({
      success: true,
      count: payments.length,
      payments,
    });

  } catch (error) {
    console.error("Payment history error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch payment history.",
      },
      { status: 500 }
    );
  }
}
