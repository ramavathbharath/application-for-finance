
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";

// Common borrower validation
const borrowerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(10).max(15),
  address: z.string().trim().max(500).optional().default(""),
  identity_number: z.string().trim().max(50).optional().default(""),

  // Email details
  email: z.union([
    z.string().trim().email("Enter a valid email address.").max(254),
    z.literal(""),
  ]).optional(),

  // Notification consent
  email_consent: z.boolean().optional(),
  sms_consent: z.boolean().optional(),
  whatsapp_consent: z.boolean().optional(),
  voice_call_consent: z.boolean().optional(),
});

// Update validation
const updateBorrowerSchema = borrowerSchema.extend({
  id: z.string().uuid("Invalid borrower ID."),
});

// --------------------------------------------------
// GET: View and search borrowers
// --------------------------------------------------

export async function GET(request: NextRequest) {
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

    const search =
      request.nextUrl.searchParams.get("search")?.trim() || "";

    const borrowers = await sql`
      SELECT
        id,
        name,
        phone,
        email,
        address,
        identity_number,

        email_consent,
        email_consent_updated_at,

        sms_consent,
        whatsapp_consent,
        voice_call_consent,
        consent_updated_at,

        created_at
      FROM borrowers
      WHERE
        name ILIKE ${"%" + search + "%"}
        OR phone ILIKE ${"%" + search + "%"}
        OR COALESCE(email, '') ILIKE ${"%" + search + "%"}
      ORDER BY created_at DESC
    `;

    return NextResponse.json({
      success: true,
      borrowers,
    });
  } catch (error) {
    console.error("Fetch borrowers error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to fetch borrowers.",
      },
      { status: 500 }
    );
  }
}

// --------------------------------------------------
// POST: Register a new borrower
// --------------------------------------------------

export async function POST(request: NextRequest) {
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

    const body = await request.json();
    const validation = borrowerSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check the borrower details.",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const {
      name,
      phone,
      email,
      address,
      identity_number,
      email_consent,
      sms_consent,
      whatsapp_consent,
      voice_call_consent,
    } = validation.data;

    const consentProvided =
      sms_consent !== undefined ||
      whatsapp_consent !== undefined ||
      voice_call_consent !== undefined;

    const emailConsentProvided = email_consent !== undefined;

    const result = await sql`
      INSERT INTO borrowers (
        name,
        phone,
        email,
        address,
        identity_number,

        email_consent,
        email_consent_updated_at,

        sms_consent,
        whatsapp_consent,
        voice_call_consent,
        consent_updated_at
      )
      VALUES (
        ${name},
        ${phone},
        ${email?.trim() || null},
        ${address},
        ${identity_number},

        ${email_consent ?? false},
        CASE WHEN ${emailConsentProvided} THEN NOW() ELSE NULL END,

        ${sms_consent ?? false},
        ${whatsapp_consent ?? false},
        ${voice_call_consent ?? false},
        CASE WHEN ${consentProvided} THEN NOW() ELSE NULL END
      )
      RETURNING
        id,
        name,
        phone,
        email,
        address,
        identity_number,

        email_consent,
        email_consent_updated_at,

        sms_consent,
        whatsapp_consent,
        voice_call_consent,
        consent_updated_at,

        created_at
    `;

    return NextResponse.json(
      {
        success: true,
        message: "Borrower registered successfully.",
        borrower: result[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create borrower error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to register borrower.",
      },
      { status: 500 }
    );
  }
}

// --------------------------------------------------
// PUT: Update an existing borrower
// --------------------------------------------------

export async function PUT(request: NextRequest) {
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

    const body = await request.json();
    const validation = updateBorrowerSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid borrower information.",
          errors: validation.error.flatten(),
        },
        { status: 400 }
      );
    }

    const {
      id,
      name,
      phone,
      email,
      address,
      identity_number,
      email_consent,
      sms_consent,
      whatsapp_consent,
      voice_call_consent,
    } = validation.data;

    const consentProvided =
      sms_consent !== undefined ||
      whatsapp_consent !== undefined ||
      voice_call_consent !== undefined;

    const emailConsentProvided = email_consent !== undefined;

    const result = await sql`
      UPDATE borrowers
      SET
        name = ${name},
        phone = ${phone},
        address = ${address},
        identity_number = ${identity_number},

        email = CASE
          WHEN ${email !== undefined}
          THEN ${email?.trim() || null}
          ELSE email
        END,

        email_consent = COALESCE(
          ${email_consent ?? null},
          email_consent
        ),

        email_consent_updated_at = CASE
          WHEN ${emailConsentProvided} THEN NOW()
          ELSE email_consent_updated_at
        END,

        sms_consent = COALESCE(
          ${sms_consent ?? null},
          sms_consent
        ),

        whatsapp_consent = COALESCE(
          ${whatsapp_consent ?? null},
          whatsapp_consent
        ),

        voice_call_consent = COALESCE(
          ${voice_call_consent ?? null},
          voice_call_consent
        ),

        consent_updated_at = CASE
          WHEN ${consentProvided} THEN NOW()
          ELSE consent_updated_at
        END

      WHERE id = ${id}

      RETURNING
        id,
        name,
        phone,
        email,
        address,
        identity_number,

        email_consent,
        email_consent_updated_at,

        sms_consent,
        whatsapp_consent,
        voice_call_consent,
        consent_updated_at,

        created_at
    `;

    if (result.length === 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Borrower not found.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Borrower updated successfully.",
      borrower: result[0],
    });
  } catch (error) {
    console.error("Update borrower error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to update borrower.",
      },
      { status: 500 }
    );
  }
}
