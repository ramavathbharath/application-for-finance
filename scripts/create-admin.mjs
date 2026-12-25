import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";

const sql = neon(process.env.DATABASE_URL);

async function createAdmin() {
  const name = process.env.ADMIN_NAME?.trim();
  const phone = process.env.ADMIN_PHONE?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !phone || !password) {
    throw new Error("Admin name, phone and password are required.");
  }

  if (password.length < 12) {
    throw new Error("Admin password must be at least 12 characters.");
  }

  const existing = await sql`
    SELECT id FROM users WHERE phone = ${phone}
  `;

  if (existing.length > 0) {
    throw new Error("This phone number already has an account.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await sql`
    INSERT INTO users (name, phone, password_hash, role)
    VALUES (${name}, ${phone}, ${passwordHash}, 'ADMIN')
  `;

  console.log("Admin account created successfully!");
  console.log("Phone:", phone);
  console.log("Role: ADMIN");
}

createAdmin().catch((error) => {
  console.error("Admin creation failed:", error.message);
  process.exitCode = 1;
});
