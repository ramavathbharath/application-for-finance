
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

const chargeSchema = z.object({
  borrower_id: z.string().uuid(),
  charge_type: z.enum(["FINE", "PAPER_CHARGE"]),
  amount: z.coerce.number().positive().finite(),
  description: z.string().trim().max(500).optional().default(""),
  charge_date: z.string().optional(),
});

async function requireAdmin() {
  const user = await getCurrentUser();

  if (!user) {
    return {
      response: NextResponse.json(
        { success: false, message: "Please log in." },
        { status: 401 }
      ),
    };
  }

  if (user.role !== "ADMIN") {
    return {
      response: NextResponse.json(
        { success: false, message: "Access denied." },
        { status: 403 }
      ),
    };
  }

  return { response: null };
}

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    const type = request.nextUrl.searchParams.get("type") || "ALL";
    const search = request.nextUrl.searchParams.get("search")?.trim() || "";

    if (!["ALL", "FINE", "PAPER_CHARGE"].includes(type)) {
      return NextResponse.json(
        { success: false, message: "Invalid charge type." },
        { status: 400 }
      );
    }

    const charges = await sql`
      SELECT
        c.id,
        c.borrower_id,
        b.name AS borrower_name,
        b.phone AS borrower_phone,
        c.charge_type,
        c.amount AS assigned_amount,
        c.description,
        c.charge_date,
        c.created_at,
        COALESCE(p.total_paid, 0) AS paid_amount,
        c.amount - COALESCE(p.total_paid, 0) AS outstanding_amount
      FROM borrower_charges c
      JOIN borrowers b ON b.id = c.borrower_id
      LEFT JOIN (
        SELECT charge_id, SUM(amount) AS total_paid
        FROM borrower_charge_payments
        GROUP BY charge_id
      ) p ON p.charge_id = c.id
      WHERE
        (${type} = 'ALL' OR c.charge_type = ${type})
        AND (
          b.name ILIKE ${"%" + search + "%"}
          OR b.phone ILIKE ${"%" + search + "%"}
        )
      ORDER BY c.created_at DESC
    `;

    const summary = await sql`
      SELECT
        c.charge_type,
        COALESCE(SUM(c.amount), 0) AS total_assigned,
        COALESCE(SUM(p.total_paid), 0) AS total_collected,
        COALESCE(
          SUM(c.amount - COALESCE(p.total_paid, 0)), 0
        ) AS total_outstanding
      FROM borrower_charges c
      LEFT JOIN (
        SELECT charge_id, SUM(amount) AS total_paid
        FROM borrower_charge_payments
        GROUP BY charge_id
      ) p ON p.charge_id = c.id
      GROUP BY c.charge_type
    `;

    return NextResponse.json({
      success: true,
      charges,
      summary,
    });
  } catch (error) {
    console.error("Charge GET error:", error);
    return NextResponse.json(
      { success: false, message: "Unable to fetch charges." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdmin();
    if (auth.response) return auth.response;

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid JSON request." },
        { status: 400 }
      );
    }

    const parsed = chargeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid charge details.",
          errors: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const {
      borrower_id,
      charge_type,
      amount,
      description,
      charge_date,
    } = parsed.data;

    const amountPaise = Math.round(amount * 100);

    if (
      !Number.isSafeInteger(amountPaise) ||
      amountPaise <= 0 ||
      Math.abs(amount * 100 - amountPaise) > 0.000001
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Enter a valid amount with at most two decimal places.",
        },
        { status: 400 }
      );
    }

    const borrower = await sql`
      SELECT id FROM borrowers
      WHERE id = ${borrower_id}
      LIMIT 1
    `;

    if (borrower.length === 0) {
      return NextResponse.json(
        { success: false, message: "Borrower not found." },
        { status: 404 }
      );
    }

    const result = await sql`
      INSERT INTO borrower_charges (
        borrower_id,
        charge_type,
        amount,
        description,
        charge_date
      )
      VALUES (
        ${borrower_id},
        ${charge_type},
        ${(amountPaise / 100).toFixed(2)}::numeric,
        ${description},
        COALESCE(${charge_date || null}::date, CURRENT_DATE)
      )
      RETURNING *
    `;

    return NextResponse.json(
      {
        success: true,
        message:
          charge_type === "FINE"
            ? "Fine added successfully."
            : "Paper charge added successfully.",
        charge: result[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Charge POST error:", error);
    return NextResponse.json(
      { success: false, message: "Unable to create charge." },
      { status: 500 }
    );
  }
}
