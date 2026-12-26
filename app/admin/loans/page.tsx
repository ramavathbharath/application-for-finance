
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FileText,
  List,
  LayoutDashboard,
  IndianRupee,
  PlusCircle,
} from "lucide-react";

type Borrower = {
  id: string;
  name: string;
  phone: string;
};

const getLocalDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export default function LoansPage() {
  const router = useRouter();

  const [borrowers, setBorrowers] = useState<Borrower[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [form, setForm] = useState({
    borrower_id: "",
    principal_amount: "",
    interest_amount: "",
    frequency: "DAILY",
    installment_count: "30",
    start_date: "",
  });

  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      start_date: getLocalDate(),
    }));
  }, []);

  useEffect(() => {
    async function loadBorrowers() {
      try {
        const response = await fetch("/api/borrowers");
        const text = await response.text();

        if (!text) {
          throw new Error("Empty response from borrower API.");
        }

        const data = JSON.parse(text);

        if (!response.ok) {
          throw new Error(
            data.message || "Unable to load borrowers."
          );
        }

        setBorrowers(data.borrowers || []);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load borrowers."
        );
      } finally {
        setLoading(false);
      }
    }

    loadBorrowers();
  }, []);

  const principal = Number(form.principal_amount) || 0;
  const interest = Number(form.interest_amount) || 0;
  const count = Number(form.installment_count) || 0;

  const total = principal + interest;
  const installmentAmount =
    count > 0 ? total / count : 0;

  function handleChange(
    event: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement
    >
  ) {
    const { name, value } = event.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setMessage("");
    setError("");

    if (!form.borrower_id) {
      setError("Please select a borrower.");
      return;
    }

    if (!form.start_date) {
      setError("Please select a loan start date.");
      return;
    }

    if (
      principal <= 0 ||
      interest < 0 ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 1000
    ) {
      setError("Please enter valid loan details.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/loans", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          principal_amount: principal,
          interest_amount: interest,
          installment_count: count,
        }),
      });

      const text = await response.text();

      if (!text) {
        throw new Error(
          `Server returned an empty response. HTTP ${response.status}`
        );
      }

      let data;

      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(
          `Invalid server response. HTTP ${response.status}. Check the terminal.`
        );
      }

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to create loan."
        );
      }

      setMessage(
        `Loan created successfully! ${data.loan.installments_created} instalments generated.`
      );

      setForm({
        borrower_id: "",
        principal_amount: "",
        interest_amount: "",
        frequency: "DAILY",
        installment_count: "30",
        start_date: getLocalDate(),
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-4xl">

        {/* HEADER */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">
              Loan Management
            </h1>

            <p className="mt-1 text-slate-600">
              Register a new loan and manage existing loans.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => router.push("/admin/dashboard")}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <LayoutDashboard size={16} />
              Dashboard
            </button>

            <button
              type="button"
              onClick={() => router.push("/admin/loans/list")}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              <List size={16} />
              View All Loans
            </button>
          </div>
        </div>

        {/* LOAN FORM */}
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-2xl bg-white p-6 shadow-sm md:p-8"
        >
          <div>
            <div className="flex items-center gap-2">
              <FileText className="text-blue-700" size={21} />
              <h2 className="text-xl font-semibold text-slate-900">
                Borrower Details
              </h2>
            </div>

            <label className="mt-4 block text-sm font-medium text-slate-700">
              Select Borrower
            </label>

            <select
              name="borrower_id"
              value={form.borrower_id}
              onChange={handleChange}
              required
              disabled={loading}
              className="mt-2 w-full rounded-lg border border-slate-300 p-3 text-slate-900"
            >
              <option value="">
                {loading
                  ? "Loading borrowers..."
                  : "Select a borrower"}
              </option>

              {borrowers.map((borrower) => (
                <option
                  key={borrower.id}
                  value={borrower.id}
                >
                  {borrower.name} - {borrower.phone}
                </option>
              ))}
            </select>

            {!loading && borrowers.length === 0 && (
              <p className="mt-2 text-sm text-amber-700">
                No borrowers found. Register a borrower first.
              </p>
            )}
          </div>

          <hr className="border-slate-200" />

          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Loan Amount
            </h2>

            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Principal Amount (₹)
                </label>

                <input
                  type="number"
                  name="principal_amount"
                  value={form.principal_amount}
                  onChange={handleChange}
                  min="0.01"
                  step="0.01"
                  required
                  placeholder="Enter principal amount"
                  className="mt-2 w-full rounded-lg border border-slate-300 p-3"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Interest Amount (₹)
                </label>

                <input
                  type="number"
                  name="interest_amount"
                  value={form.interest_amount}
                  onChange={handleChange}
                  min="0"
                  step="0.01"
                  required
                  placeholder="Enter interest amount"
                  className="mt-2 w-full rounded-lg border border-slate-300 p-3"
                />
              </div>
            </div>
          </div>

          <hr className="border-slate-200" />

          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Repayment Schedule
            </h2>

            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Payment Frequency
                </label>

                <select
                  name="frequency"
                  value={form.frequency}
                  onChange={handleChange}
                  className="mt-2 w-full rounded-lg border border-slate-300 p-3"
                >
                  <option value="DAILY">Daily</option>
                  <option value="WEEKLY">Weekly</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Number of Instalments
                </label>

                <input
                  type="number"
                  name="installment_count"
                  value={form.installment_count}
                  onChange={handleChange}
                  min="1"
                  max="1000"
                  step="1"
                  required
                  className="mt-2 w-full rounded-lg border border-slate-300 p-3"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Loan Start Date
                </label>

                <input
                  type="date"
                  name="start_date"
                  value={form.start_date}
                  onChange={handleChange}
                  required
                  className="mt-2 w-full rounded-lg border border-slate-300 p-3"
                />
              </div>
            </div>
          </div>

          {/* LOAN CALCULATION */}
          <div className="rounded-xl bg-slate-50 p-5">
            <div className="flex items-center gap-2">
              <IndianRupee size={19} className="text-blue-700" />
              <h3 className="font-semibold text-slate-900">
                Loan Calculation
              </h3>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">
                  Principal
                </span>
                <span>₹{principal.toFixed(2)}</span>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">
                  Interest
                </span>
                <span>₹{interest.toFixed(2)}</span>
              </div>

              <div className="flex justify-between border-t border-slate-200 pt-3 font-semibold">
                <span>Total Loan Amount</span>

                <span className="text-lg text-blue-700">
                  ₹{total.toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">
                  Approx. Instalment Amount
                </span>

                <span className="font-semibold">
                  ₹{installmentAmount.toFixed(2)}
                </span>
              </div>

              <p className="text-xs text-slate-500">
                The final instalment may differ slightly because
                of rounding. The first instalment is due one day
                or seven days after the start date, depending
                on the frequency.
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={
              saving ||
              loading ||
              borrowers.length === 0 ||
              !form.start_date
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusCircle size={18} />
            {saving ? "Creating Loan..." : "Create Loan"}
          </button>
        </form>
      </div>
    </main>
  );
}
