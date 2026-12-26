
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { LockKeyhole, Phone, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();

  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ phone, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.message || "Login failed.");
        return;
      }

      setError("");
      alert("Login successful! Your session has been created.");

      if (data.user.role === "ADMIN") {
        router.push("/admin/dashboard");
      } else {
        router.push("/employee/dashboard");
      }
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-700/70 bg-slate-900/95 p-8 shadow-2xl">

        {/* Company Logo and Branding */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-5 flex h-28 w-28 items-center justify-center overflow-hidden rounded-2xl border border-amber-500/30 bg-white p-2 shadow-lg shadow-amber-500/20">
            <Image
              src="/logo-v2.png"
              alt="Sri Sidhi Vinayaka Finance Logo"
              width={112}
              height={112}
              priority
              className="h-full w-full object-contain"
            />
          </div>

          <h1 className="text-2xl font-extrabold tracking-wide text-white sm:text-3xl">
            SRI SIDHI VINAYAKA
          </h1>

          <h2 className="mt-1 text-xl font-bold tracking-[0.2em] text-amber-400">
            FINANCE
          </h2>

          <div className="mx-auto mt-4 h-1 w-20 rounded-full bg-amber-500" />

          <p className="mt-4 text-sm text-slate-400">
            Finance Management System
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Sign in to manage your finance operations
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">
              Mobile Number
            </label>

            <div className="flex items-center rounded-xl border border-slate-700 bg-slate-800 px-3 transition focus-within:border-amber-500">
              <Phone className="h-5 w-5 text-slate-400" />

              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter mobile number"
                autoComplete="tel"
                required
                className="w-full bg-transparent px-3 py-3.5 text-white outline-none placeholder:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-200">
              Password
            </label>

            <div className="flex items-center rounded-xl border border-slate-700 bg-slate-800 px-3 transition focus-within:border-amber-500">
              <LockKeyhole className="h-5 w-5 text-slate-400" />

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
                className="w-full bg-transparent px-3 py-3.5 text-white outline-none placeholder:text-slate-500"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 py-3.5 font-bold text-slate-950 shadow-lg shadow-amber-600/10 transition hover:from-amber-400 hover:to-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        {/* Security Footer */}
        <div className="mt-8 flex items-center justify-center gap-2 border-t border-slate-800 pt-5 text-xs text-slate-500">
          <ShieldCheck className="h-4 w-4 text-emerald-500" />
          Secure access for authorized users only
        </div>

        <p className="mt-4 text-center text-xs text-slate-600">
          © 2026 SRI SIDHI VINAYAKA FINANCE
        </p>
      </div>
    </main>
  );
}
