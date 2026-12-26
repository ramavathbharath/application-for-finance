
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Pool } from "@neondatabase/serverless";
import { getCurrentUser } from "@/lib/auth";

const paymentSchema = z.object({
  amount: z.coerce.number().positive().finite(),
  payment_method: z.enum(["CASH", "UPI", "BANK_TRANSFER"]).default("CASH"),
  notes: z.string().trim().max(500).optional().default(""),
});

async function requireAdmin() {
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

  return null;
}

// GET: Payment history for a charge
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { id } = await params;

  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { success: false, message: "Invalid charge ID." },
      { status: 400 }
    );
  }

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    const result = await pool.query(
      `
      SELECT
        c.id AS charge_id,
        c.charge_type,
        c.amount AS assigned_amount,
        c.description,
        c.charge_date,
        b.id AS borrower_id,
        b.name AS borrower_name,
        b.phone AS borrower_phone,
        COALESCE(p.total_paid, 0) AS paid_amount,
        c.amount - COALESCE(p.total_paid, 0) AS outstanding_amount
      FROM borrower_charges c
      JOIN borrowers b ON b.id = c.borrower_id
      LEFT JOIN (
        SELECT charge_id, SUM(amount) AS total_paid
        FROM borrower_charge_payments
        WHERE charge_id = $1
        GROUP BY charge_id
      ) p ON p.charge_id = c.id
      WHERE c.id = $1
      `,
      [id]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "Charge not found." },
        { status: 404 }
      );
    }

    const payments = await pool.query(
      `
      SELECT id, amount, payment_method, payment_date, notes, created_at
      FROM borrower_charge_payments
      WHERE charge_id = $1
      ORDER BY payment_date DESC, created_at DESC
      `,
      [id]
    );

    return NextResponse.json({
      success: true,
      charge: result.rows[0],
      payments: payments.rows,
    });
  } catch (error) {
    console.error("Charge payment GET error:", error);
    return NextResponse.json(
      { success: false, message: "Unable to fetch payment history." },
      { status: 500 }
    );
  } finally {
    await pool.end();
  }
}

// POST: Record a partial or full payment
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = await requireAdmin();
  if (authError) return authError;

  const { id } = await params;

  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { success: false, message: "Invalid charge ID." },
      { status: 400 }
    );
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid JSON request." },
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

  const { amount, payment_method, notes } = parsed.data;
  const amountPaise = Math.round(amount * 100);

  if (
    !Number.isSafeInteger(amountPaise) ||
    amountPaise <= 0 ||
    Math.abs(amount * 100 - amountPaise) > 0.000001
  ) {
    return NextResponse.json(
      { success: false, message: "Enter an amount with at most two decimal places." },
      { status: 400 }
    );
  }

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const chargeResult = await client.query(
      `
      SELECT id, amount, charge_type
      FROM borrower_charges
      WHERE id = $1
      FOR UPDATE
      `,
      [id]
    );

    if (chargeResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { success: false, message: "Charge not found." },
        { status: 404 }
      );
    }

    const charge = chargeResult.rows[0];

    const paidResult = await client.query(
      `
      SELECT COALESCE(SUM(amount), 0) AS total_paid
      FROM borrower_charge_payments
      WHERE charge_id = $1
      `,
      [id]
    );

    const assignedPaise = Math.round(Number(charge.amount) * 100);
    const paidPaise = Math.round(Number(paidResult.rows[0].total_paid) * 100);
    const outstandingPaise = assignedPaise - paidPaise;

    if (outstandingPaise <= 0) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { success: false, message: "This charge is already fully paid." },
        { status: 400 }
      );
    }

    if (amountPaise > outstandingPaise) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        {
          success: false,
          message: `Payment exceeds outstanding balance of ₹${(outstandingPaise / 100).toFixed(2)}.`,
          outstanding_amount: (outstandingPaise / 100).toFixed(2),
        },
        { status: 400 }
      );
    }

    const paymentResult = await client.query(
      `
      INSERT INTO borrower_charge_payments (
        charge_id, amount, payment_method, notes
      )
      VALUES ($1, $2::numeric, $3, $4)
      RETURNING *
      `,
      [
        id,
        (amountPaise / 100).toFixed(2),
        payment_method,
        notes,
      ]
    );

    const newPaidPaise = paidPaise + amountPaise;
    const newOutstandingPaise = assignedPaise - newPaidPaise;

    await client.query("COMMIT");

    return NextResponse.json(
      {
        success: true,
        message: "Payment recorded successfully.",
        payment: paymentResult.rows[0],
        summary: {
          assigned_amount: (assignedPaise / 100).toFixed(2),
          paid_amount: (newPaidPaise / 100).toFixed(2),
          outstanding_amount: (newOutstandingPaise / 100).toFixed(2),
          status: newOutstandingPaise === 0 ? "PAID" : "PARTIALLY_PAID",
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Transaction may already be closed.
      }
    }

    console.error("Charge payment POST error:", error);
    return NextResponse.json(
      { success: false, message: "Unable to record payment." },
      { status: 500 }
    );
  } finally {
    if (client) client.release();
    await pool.end();
  }
}
