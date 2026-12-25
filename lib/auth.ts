
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify } from "jose";
import { sql } from "@/lib/db";

export type UserRole = "ADMIN" | "EMPLOYEE";

export interface AuthUser {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
}

const secret = process.env.JWT_SECRET;

if (!secret || secret.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters.");
}

const jwtSecret = new TextEncoder().encode(secret);

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("finance_session")?.value;

    if (!token) {
      return null;
    }

    const { payload } = await jwtVerify(token, jwtSecret, {
      algorithms: ["HS256"],
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.name !== "string" ||
      typeof payload.phone !== "string" ||
      (payload.role !== "ADMIN" && payload.role !== "EMPLOYEE")
    ) {
      return null;
    }

    // Verify the user's latest status and role in the database.
    const rows = await sql`
      SELECT id, name, phone, role, is_active
      FROM users
      WHERE id = ${payload.sub}
      LIMIT 1
    `;

    const user = rows[0];

    if (!user || user.is_active !== true) {
      return null;
    }

    if (user.role !== "ADMIN" && user.role !== "EMPLOYEE") {
      return null;
    }

    return {
      id: String(user.id),
      name: String(user.name),
      phone: String(user.phone),
      role: user.role as UserRole,
    };
  } catch {
    return null;
  }
}

export async function requireRole(role: UserRole): Promise<AuthUser> {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== role) {
    redirect(
      user.role === "ADMIN"
        ? "/admin/dashboard"
        : "/employee/dashboard"
    );
  }

  return user;
}
