
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  ArrowLeft,
  IndianRupee,
  Users,
  Wallet,
  FileText,
  Pencil,
} from "lucide-react";

type Loan = {
  id: string;
  borrower_id: string;
  borrower_name: string;
  borrower_phone: string;
  principal_amount: string;
  interest_amount: string;
  total_amount: string;
  frequency: "DAILY" | "WEEKLY";
  start_date: string;
  end_date: string;
  status: "ACTIVE" | "COMPLETED" | "CANCELLED";
  created_at: string;
  installment_count: number;
  scheduled_amount: string;
  amount_paid: string;
  outstanding_amount: string;
};

function formatCurrency(amount: string | number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
}

export default function LoanListPage() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  async function loadLoans() {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();

      if (search.trim()) {
        params.set("search", search.trim());
      }

      if (status) {
        params.set("status", status);
      }

      const response = await fetch(
        `/api/loans?${params.toString()}`
      );

      const text = await response.text();

      if (!text) {
        throw new Error(
          `Empty server response. HTTP ${response.status}`
        );
      }

      let data;

      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(
          "Invalid server response. Check the terminal."
        );
      }

      if (!response.ok) {
        throw new Error(
          data.message || "Unable to fetch loans."
        );
      }

      setLoans(data.loans || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load loans."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLoans();
  }, [search, status]);

  const totalLoans = loans.length;

  const totalPrincipal = loans.reduce(
    (sum, loan) => sum + Number(loan.principal_amount),
    0
  );

  const totalCollected = loans.reduce(
    (sum, loan) => sum + Number(loan.amount_paid),
    0
  );

  const totalOutstanding = loans.reduce(
    (sum, loan) => sum + Number(loan.outstanding_amount),
    0
  );

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-7xl">

        {/* HEADER */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm text-slate-500">
              <Link
                href="/admin/dashboard"
                className="hover:text-blue-700"
              >
                Dashboard
              </Link>
              <span>/</span>
              <span>Loans</span>
            </div>

            <h1 className="text-3xl font-bold text-slate-900">
              Loan Management
            </h1>

            <p className="mt-1 text-slate-600">
              View and manage all registered loans.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={loadLoans}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={17} />
              Refresh
            </button>

            <Link
              href="/admin/loans"
              className="flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 font-medium text-white hover:bg-blue-800"
            >
              <IndianRupee size={17} />
              Create Loan
            </Link>
          </div>
        </div>

        {/* SUMMARY CARDS */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Total Loans</p>
              <FileText className="text-blue-600" size={22} />
            </div>

            <p className="mt-3 text-2xl font-bold text-slate-900">
              {totalLoans}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Total Principal</p>
              <Wallet className="text-purple-600" size={22} />
            </div>

            <p className="mt-3 text-2xl font-bold text-slate-900">
              {formatCurrency(totalPrincipal)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Total Collected</p>
              <IndianRupee className="text-green-600" size={22} />
            </div>

            <p className="mt-3 text-2xl font-bold text-green-700">
              {formatCurrency(totalCollected)}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Outstanding</p>
              <Users className="text-orange-600" size={22} />
            </div>

            <p className="mt-3 text-2xl font-bold text-orange-700">
              {formatCurrency(totalOutstanding)}
            </p>
          </div>
        </div>

        {/* SEARCH AND FILTER */}
        <div className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="relative md:col-span-2">
              <Search
                size={19}
                className="absolute left-3 top-3 text-slate-400"
              />

              <input
                type="text"
                placeholder="Search borrower name or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-4 text-slate-900 outline-none focus:border-blue-500"
              />
            </div>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2.5 text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
        </div>

        {/* ERROR */}
        {error && (
          <div className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* LOAN TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 p-5">
            <h2 className="text-lg font-semibold text-slate-900">
              Registered Loans
            </h2>

            <span className="text-sm text-slate-500">
              {loans.length} records
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-500">
              Loading loans...
            </div>
          ) : loans.length === 0 ? (
            <div className="p-12 text-center">
              <FileText
                size={40}
                className="mx-auto mb-3 text-slate-300"
              />

              <p className="font-medium text-slate-700">
                No loans found
              </p>

              <p className="mt-1 text-sm text-slate-500">
                Register a loan or change your search filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1350px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Borrower</th>
                    <th className="px-5 py-4">Principal</th>
                    <th className="px-5 py-4">Interest</th>
                    <th className="px-5 py-4">Total Loan</th>
                    <th className="px-5 py-4">Frequency</th>
                    <th className="px-5 py-4">Instalments</th>
                    <th className="px-5 py-4">Collected</th>
                    <th className="px-5 py-4">Outstanding</th>
                    <th className="px-5 py-4">Start Date</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {loans.map((loan) => (
                    <tr
                      key={loan.id}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {loan.borrower_name}
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          {loan.borrower_phone}
                        </p>
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        {formatCurrency(loan.principal_amount)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        {formatCurrency(loan.interest_amount)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-semibold">
                        {formatCurrency(loan.total_amount)}
                      </td>

                      <td className="px-5 py-4">
                        {loan.frequency}
                      </td>

                      <td className="px-5 py-4">
                        {loan.installment_count}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 text-green-700">
                        {formatCurrency(loan.amount_paid)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-orange-700">
                        {formatCurrency(loan.outstanding_amount)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        {formatDate(loan.start_date)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            loan.status === "ACTIVE"
                              ? "bg-green-100 text-green-700"
                              : loan.status === "COMPLETED"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {loan.status}
                        </span>
                      </td>

                      {/* EDIT ACTION */}
                      <td className="px-5 py-4">
                        {loan.status === "ACTIVE" ? (
                          <Link
                            href={`/admin/loans/edit/${loan.id}`}
                            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
                          >
                            <Pencil size={15} />
                            Edit
                          </Link>
                        ) : (
                          <span className="text-sm text-slate-400">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="mt-6">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-700"
          >
            <ArrowLeft size={17} />
            Back to Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
