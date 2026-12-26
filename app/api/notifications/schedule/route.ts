
import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { Pool } from "@neondatabase/serverless";
import { getCurrentUser } from "@/lib/auth";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is missing");
}

const sql = neon(process.env.DATABASE_URL);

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
        Number(row.amount_due) - Number(row.amount_paid ?? 0);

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
  let pool: Pool | null = null;
  let client: any = null;

  try {
    const auth = await authorizeAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        { success: false, message: auth.message },
        { status: auth.status }
      );
    }

    // Fetch candidate IDs only.
    // All reminder details are re-read after acquiring transaction locks.
    const candidates = await sql`
      WITH local_date AS (
        SELECT
          (NOW() AT TIME ZONE 'Asia/Kolkata')::date AS today
      )
      SELECT
        l.id AS loan_id,
        i.id AS installment_id
      FROM installments i
      INNER JOIN loans l ON l.id = i.loan_id
      CROSS JOIN local_date d
      WHERE
        l.status = 'ACTIVE'
        AND i.amount_due > COALESCE(i.amount_paid, 0)
        AND (
          i.due_date::date = d.today + 1
          OR i.due_date::date = d.today
          OR i.due_date::date < d.today
        )
      ORDER BY i.due_date ASC, i.id ASC
    `;

    let created = 0;
    let skippedNoConsent = 0;
    let skippedDuplicatesOrChangedData = 0;

    if (candidates.length === 0) {
      return NextResponse.json({
        success: true,
        mode: "SCHEDULE_ONLY",
        message: "No eligible instalments were found.",
        summary: {
          eligible_installments: 0,
          created_notifications: 0,
          skipped_no_consent: 0,
          skipped_duplicates_or_changed_data: 0,
        },
      });
    }

    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 1,
    });

    client = await pool.connect();

    for (const candidate of candidates as any[]) {
      await client.query("BEGIN");

      let transactionStarted = true;

      try {
        // 1. Lock the loan first.
        // This is the same first lock used by loan edits and payment edits.
        const loanResult = await client.query(
          `
            SELECT id, borrower_id, status
            FROM loans
            WHERE id = $1
            FOR UPDATE
          `,
          [candidate.loan_id]
        );

        const loan = loanResult.rows[0];

        if (!loan || loan.status !== "ACTIVE") {
          await client.query("COMMIT");
          transactionStarted = false;
          skippedDuplicatesOrChangedData++;
          continue;
        }

        // 2. Lock the borrower before the instalment.
        // This prevents borrower details and consent from changing
        // while the notification is being created.
        const borrowerResult = await client.query(
          `
            SELECT id
            FROM borrowers
            WHERE id = $1
            FOR SHARE
          `,
          [loan.borrower_id]
        );

        if (borrowerResult.rows.length === 0) {
          await client.query("COMMIT");
          transactionStarted = false;
          skippedDuplicatesOrChangedData++;
          continue;
        }

        // 3. Lock the specific instalment.
        const installmentResult = await client.query(
          `
            SELECT
              id,
              loan_id,
              installment_number,
              due_date::date::text AS due_date,
              amount_due,
              amount_paid
            FROM installments
            WHERE id = $1
              AND loan_id = $2
            FOR UPDATE
          `,
          [candidate.installment_id, candidate.loan_id]
        );

        const installment = installmentResult.rows[0];

        if (!installment) {
          await client.query("COMMIT");
          transactionStarted = false;
          skippedDuplicatesOrChangedData++;
          continue;
        }

        // 4. Re-read the latest borrower details, consent,
        // due-date eligibility and scheduling time.
        const freshResult = await client.query(
          `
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
              l.status AS loan_status,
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

            FROM borrowers b
            INNER JOIN loans l ON l.borrower_id = b.id
            INNER JOIN installments i ON i.loan_id = l.id
            CROSS JOIN local_date d

            WHERE
              b.id = $1
              AND l.id = $2
              AND i.id = $3
              AND l.status = 'ACTIVE'
              AND i.amount_due > COALESCE(i.amount_paid, 0)
              AND (
                i.due_date::date = d.today + 1
                OR i.due_date::date = d.today
                OR i.due_date::date < d.today
              )
          `,
          [loan.borrower_id, candidate.loan_id, candidate.installment_id]
        );

        const row = freshResult.rows[0];

        if (!row) {
          await client.query("COMMIT");
          transactionStarted = false;
          skippedDuplicatesOrChangedData++;
          continue;
        }

        const remainingAmount =
          Number(row.amount_due) - Number(row.amount_paid ?? 0);

        if (!Number.isFinite(remainingAmount) || remainingAmount <= 0) {
          await client.query("COMMIT");
          transactionStarted = false;
          skippedDuplicatesOrChangedData++;
          continue;
        }

        // The message and snapshots are both created from this
        // freshly locked and re-read data.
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

          const insertResult = await client.query(
            `
              INSERT INTO notifications (
                borrower_id,
                installment_id,
                borrower_name_snapshot,
                borrower_phone_snapshot,
                installment_number_snapshot,
                due_date_snapshot,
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
              VALUES (
                $1,
                $2,
                $3,
                $4,
                $5,
                $6,
                $7,
                $8,
                'PENDING',
                $9,
                $10,
                $11,
                0,
                NOW(),
                NOW()
              )
              ON CONFLICT (deduplication_key)
              WHERE deduplication_key IS NOT NULL
              DO NOTHING
              RETURNING id
            `,
            [
              row.borrower_id,
              row.installment_id,
              row.borrower_name,
              row.borrower_phone,
              row.installment_number,
              row.due_date,
              channel.name,
              message,
              row.reminder_type,
              deduplicationKey,
              row.scheduled_at,
            ]
          );

          if (insertResult.rows.length > 0) {
            created++;
          } else {
            skippedDuplicatesOrChangedData++;
          }
        }

        await client.query("COMMIT");
        transactionStarted = false;
      } catch (error) {
        if (transactionStarted) {
          try {
            await client.query("ROLLBACK");
          } catch (rollbackError) {
            console.error(
              "Reminder transaction rollback error:",
              rollbackError
            );
          }
        }

        throw error;
      }
    }

    return NextResponse.json({
      success: true,
      mode: "SCHEDULE_ONLY",
      message:
        "Reminder records processed. No messages or calls were sent.",
      summary: {
        eligible_installments: candidates.length,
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
  } finally {
    if (client) {
      client.release();
    }

    if (pool) {
      await pool.end();
    }
  }
}
