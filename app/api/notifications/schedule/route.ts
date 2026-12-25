
import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

async function authorizeAdmin() {
  const user = await getCurrentUser();

  if (!user) {
    return {
      authorized: false,
      status: 401,
      message: "Authentication required.",
    };
  }

  if (user.role !== "ADMIN") {
    return {
      authorized: false,
      status: 403,
      message: "Admin access required.",
    };
  }

  return {
    authorized: true,
    status: 200,
    message: "Authorized.",
  };
}

async function getEligibleReminders() {
  return await sql`
    WITH local_date AS (
      SELECT
        (NOW() AT TIME ZONE 'Asia/Kolkata')::date AS today,
        (NOW() AT TIME ZONE 'Asia/Kolkata')::time AS local_time
    )
    SELECT
      b.id AS borrower_id,
      b.name AS borrower_name,
      b.phone AS borrower_phone,
      b.sms_consent,
      b.whatsapp_consent,
      b.voice_call_consent,
      l.id AS loan_id,
      i.id AS installment_id,
      i.installment_number,
      i.due_date::date::text AS due_date,
      i.amount_due,
      i.amount_paid,
      d.today::text AS today_date,

      CASE
        WHEN i.due_date::date = d.today + 1
          THEN 'ONE_DAY_BEFORE'
        WHEN i.due_date::date = d.today
          THEN 'DUE_TODAY'
        WHEN i.due_date::date < d.today
          THEN 'OVERDUE'
      END AS reminder_type,

      CASE
        WHEN i.due_date::date = d.today + 1
          THEN ((d.today + 1)::timestamp + TIME '09:00')
               AT TIME ZONE 'Asia/Kolkata'
        WHEN d.local_time < TIME '09:00'
          THEN (d.today::timestamp + TIME '09:00')
               AT TIME ZONE 'Asia/Kolkata'
        WHEN d.local_time >= TIME '20:00'
          THEN ((d.today + 1)::timestamp + TIME '09:00')
               AT TIME ZONE 'Asia/Kolkata'
        ELSE NOW() + INTERVAL '1 minute'
      END AS scheduled_at

    FROM installments i
    INNER JOIN loans l ON l.id = i.loan_id
    INNER JOIN borrowers b ON b.id = l.borrower_id
    CROSS JOIN local_date d

    WHERE
      l.status = 'ACTIVE'
      AND i.amount_due > COALESCE(i.amount_paid, 0)
      AND (
        i.due_date::date = d.today + 1
        OR i.due_date::date = d.today
        OR i.due_date::date < d.today
      )

    ORDER BY i.due_date ASC, b.name ASC
  `;
}

function createMessage(row: any, remainingAmount: number) {
  const amount = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(remainingAmount);

  const dueDate = row.due_date;

  if (row.reminder_type === "ONE_DAY_BEFORE") {
    return `Hello ${row.borrower_name}, your loan instalment of ${amount} is due tomorrow (${dueDate}). Please arrange the payment. Thank you.`;
  }

  if (row.reminder_type === "DUE_TODAY") {
    return `Hello ${row.borrower_name}, your loan instalment of ${amount} is due today (${dueDate}). Please make the payment. Thank you.`;
  }

  return `Hello ${row.borrower_name}, your loan instalment of ${amount} was due on ${dueDate} and is still outstanding. Please arrange the payment. Thank you.`;
}

// GET: Preview only. Does not save or send reminders.
export async function GET() {
  try {
    const auth = await authorizeAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message },
        { status: auth.status }
      );
    }

    const rows = await getEligibleReminders();

    const reminders = rows.map((row: any) => {
      const remainingAmount =
        Number(row.amount_due) - Number(row.amount_paid);

      return {
        borrower_id: row.borrower_id,
        borrower_name: row.borrower_name,
        borrower_phone: row.borrower_phone,
        installment_id: row.installment_id,
        installment_number: row.installment_number,
        due_date: row.due_date,
        reminder_type: row.reminder_type,
        remaining_amount: remainingAmount,
        scheduled_at: row.scheduled_at,
        message: createMessage(row, remainingAmount),
        channel_sms: row.sms_consent === true,
        channel_whatsapp: row.whatsapp_consent === true,
        channel_voice: row.voice_call_consent === true,
      };
    });

    return NextResponse.json({
      success: true,
      mode: "DRY_RUN",
      message: "Preview generated. No reminders were saved or sent.",
      total_unpaid_installments: rows.length,
      reminders,
    });
  } catch (error) {
    console.error("Reminder preview error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to preview reminders.",
      },
      { status: 500 }
    );
  }
}

// POST: Save eligible reminders as PENDING.
// This endpoint never sends SMS, WhatsApp messages, or calls.
export async function POST() {
  try {
    const auth = await authorizeAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message },
        { status: auth.status }
      );
    }

    const rows = await getEligibleReminders();

    let created = 0;
    let skippedNoConsent = 0;
    let skippedDuplicatesOrChangedData = 0;

    for (const row of rows as any[]) {
      const remainingAmount =
        Number(row.amount_due) - Number(row.amount_paid);

      if (remainingAmount <= 0) continue;

      const message = createMessage(row, remainingAmount);

      const channels = [
        { name: "SMS", consent: row.sms_consent === true },
        { name: "WHATSAPP", consent: row.whatsapp_consent === true },
        { name: "VOICE_CALL", consent: row.voice_call_consent === true },
      ];

      const allowedChannels = channels.filter(
        (channel) => channel.consent
      );

      skippedNoConsent += channels.filter(
        (channel) => !channel.consent
      ).length;

      for (const channel of allowedChannels) {
        const reminderDate =
          row.reminder_type === "OVERDUE"
            ? row.today_date
            : row.due_date;

        const deduplicationKey =
          `${row.installment_id}:${channel.name}:${row.reminder_type}:${reminderDate}`;

        // Recheck current consent, loan status, and unpaid balance
        // inside the INSERT query before saving the notification.
        const result = await sql`
          INSERT INTO notifications (
            borrower_id,
            installment_id,
            channel,
            message,
            status,
            reminder_type,
            deduplication_key,
            scheduled_at,
            attempt_count,
            created_at,
            updated_at
          )
          SELECT
            b.id,
            i.id,
            ${channel.name},
            ${message},
            'PENDING',
            ${row.reminder_type},
            ${deduplicationKey},
            ${row.scheduled_at},
            0,
            NOW(),
            NOW()
          FROM borrowers b
          INNER JOIN loans l ON l.borrower_id = b.id
          INNER JOIN installments i ON i.loan_id = l.id
          WHERE
            b.id = ${row.borrower_id}
            AND l.id = ${row.loan_id}
            AND i.id = ${row.installment_id}
            AND l.status = 'ACTIVE'
            AND i.amount_due > COALESCE(i.amount_paid, 0)
            AND (
              (${channel.name} = 'SMS' AND b.sms_consent = TRUE)
              OR
              (${channel.name} = 'WHATSAPP' AND b.whatsapp_consent = TRUE)
              OR
              (${channel.name} = 'VOICE_CALL' AND b.voice_call_consent = TRUE)
            )
            AND (
              i.due_date::date =
                (NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1
              OR i.due_date::date =
                (NOW() AT TIME ZONE 'Asia/Kolkata')::date
              OR i.due_date::date <
                (NOW() AT TIME ZONE 'Asia/Kolkata')::date
            )
          ON CONFLICT (deduplication_key)
          WHERE deduplication_key IS NOT NULL
          DO NOTHING
          RETURNING id
        `;

        if (result.length > 0) {
          created++;
        } else {
          skippedDuplicatesOrChangedData++;
        }
      }
    }

    return NextResponse.json({
      success: true,
      mode: "SCHEDULE_ONLY",
      message:
        "Reminder records processed. No messages or calls were sent.",
      summary: {
        eligible_installments: rows.length,
        created_notifications: created,
        skipped_no_consent: skippedNoConsent,
        skipped_duplicates_or_changed_data:
          skippedDuplicatesOrChangedData,
      },
    });
  } catch (error) {
    console.error("Reminder scheduling error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to schedule reminders.",
      },
      { status: 500 }
    );
  }
}
