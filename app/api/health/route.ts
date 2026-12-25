
import { NextResponse } from "next/server";
import { connection } from "next/server";
import { sql } from "@/lib/db";

export async function GET() {
  // Prevent database access during static prerendering.
  await connection();

  try {
    const result = await sql`
      SELECT NOW() AS server_time
    `;

    return NextResponse.json({
      success: true,
      message: "Finance database connected successfully",
      time: result[0].server_time,
    });
  } catch (error) {
    console.error("Database connection error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Database connection failed",
      },
      { status: 500 }
    );
  }
}
