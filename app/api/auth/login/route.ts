
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import { sql } from "@/lib/db";
import { z } from "zod";

const loginSchema = z.object({
  phone: z.string().trim().min(10).max(15),
  password: z.string().min(12).max(128),
});

const secret = process.env.JWT_SECRET;

if (!secret || secret.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters.");
}

const jwtSecret = new TextEncoder().encode(secret);

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, message: "Invalid phone number or password." },
        { status: 400 }
      );
    }

    const { phone, password } = parsed.data;

    const users = await sql`
      SELECT id, name, phone, password_hash, role, is_active
      FROM users
      WHERE phone = ${phone}
      LIMIT 1
    `;

    const user = users[0];

    if (!user || !user.is_active) {
      return NextResponse.json(
        { success: false, message: "Invalid phone number or password." },
        { status: 401 }
      );
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return NextResponse.json(
        { success: false, message: "Invalid phone number or password." },
        { status: 401 }
      );
    }

    const token = await new SignJWT({
      role: user.role,
      name: user.name,
      phone: user.phone,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime("8h")
      .sign(jwtSecret);

    const response = NextResponse.json({
      success: true,
      message: "Login successful.",
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
      },
    });

    response.cookies.set("finance_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 8,
    });

    return response;
  } catch (error) {
    console.error("Login API error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to process login." },
      { status: 500 }
    );
  }
}
