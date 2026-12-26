import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Authentication required." },
        { status: 401 }
      );
    }

    if (user.role !== "ADMIN") {
      return NextResponse.json(
        { success: false, message: "Admin access required." },
        { status: 403 }
      );
    }

    const notifications = await sql`
      SELECT
        n.id,
        n.borrower_id,

        COALESCE(
          n.borrower_name_snapshot,
          b.name
        ) AS borrower_name,

        COALESCE(
          n.borrower_phone_snapshot,
          b.phone
        ) AS borrower_phone,

        n.installment_id,

        COALESCE(
          n.installment_number_snapshot,
          i.installment_number
        ) AS installment_number,

        COALESCE(
          n.due_date_snapshot::text,
          i.due_date::date::text
        ) AS due_date,

        n.channel,
        n.reminder_type,
        n.message,
        n.status,
        n.scheduled_at,
        n.sent_at,
        n.attempt_count,
        n.error_message,
        n.created_at

      FROM notifications n

      INNER JOIN borrowers b
        ON b.id = n.borrower_id

      LEFT JOIN installments i
        ON i.id = n.installment_id

      ORDER BY
        n.scheduled_at DESC NULLS LAST,
        n.created_at DESC

      LIMIT 200
    `;

    const summary = await sql`
      SELECT
        COUNT(*)::int AS total,

        COUNT(*) FILTER (
          WHERE status = 'PENDING'
        )::int AS pending,

        COUNT(*) FILTER (
          WHERE status = 'SENT'
        )::int AS sent,

        COUNT(*) FILTER (
          WHERE status = 'FAILED'
        )::int AS failed,

        COUNT(*) FILTER (
          WHERE status = 'TEST_ONLY'
        )::int AS test_only,

        COUNT(*) FILTER (
          WHERE status = 'CANCELLED'
        )::int AS cancelled

      FROM notifications
    `;

    return NextResponse.json({
      success: true,
      notifications,
      summary: summary[0],
    });
  } catch (error) {
    console.error("Notification queue error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to load notifications.",
      },
      { status: 500 }
    );
  }
}