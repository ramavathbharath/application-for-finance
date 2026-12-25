
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  IndianRupee,
  RefreshCw,
  Printer,
  AlertTriangle,
  Users,
  Wallet,
  TrendingUp,
  Search,
} from "lucide-react";

const COMPANY_NAME = "SRI SIDHI VINAYAKA FINANCE";

type Amount = string | number;

interface ReportData {
  filters: {
    from: string | null;
    to: string | null;
  };

  collection_summary: {
    total_payments: Amount;
    total_collected: Amount;
  };

  daily_collections: {
    collection_date: string;
    payment_count: Amount;
    total_amount: Amount;
  }[];

  weekly_collections: {
    week_start: string;
    payment_count: Amount;
    total_amount: Amount;
  }[];

  monthly_collections: {
    month_start: string;
    payment_count: Amount;
    total_amount: Amount;
  }[];

  outstanding_summary: {
    loans_with_outstanding: Amount;
    pending_installments: Amount;
    total_outstanding: Amount;
  };

  overdue_installments: {
    installment_id: string;
    installment_number: number;
    due_date: string;
    amount_due: Amount;
    amount_paid: Amount;
    remaining_amount: Amount;
    borrower_id: string;
    borrower_name: string;
    borrower_phone: string;
    loan_id: string;
  }[];

  borrower_wise: {
    borrower_id: string;
    borrower_name: string;
    borrower_phone: string;
    total_loans: Amount;
    total_loan_amount: Amount;
    total_collected: Amount;
    outstanding_amount: Amount;
  }[];

  recent_payments: {
    id: string;
    receipt_number: string;
    amount: Amount;
    payment_method: string;
    payment_date: string;
    borrower_name: string;
    borrower_phone: string;
  }[];
}

function money(value: Amount | null | undefined) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function number(value: Amount | null | undefined) {
  return new Intl.NumberFormat("en-IN").format(Number(value || 0));
}

function formatDate(value: string | null | undefined) {
  if (!value) return "-";

  const datePart = value.slice(0, 10);
  const parts = datePart.split("-");

  if (parts.length === 3) {
    const date = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2])
    );

    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  }

  return value;
}

function SummaryCard({
  title,
  value,
  description,
  icon: Icon,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gray-500">{title}</p>
        <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
          <Icon size={20} />
        </div>
      </div>

      <h3 className="mt-4 text-2xl font-bold text-gray-900">{value}</h3>

      <p className="mt-1 text-xs text-gray-500">{description}</p>
    </div>
  );
}

export default function ReportsPage() {
  const [report, setReport] = useState<ReportData | null>(null);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchReports = useCallback(
    async (from = "", to = "") => {
      try {
        setLoading(true);
        setError("");

        const params = new URLSearchParams();

        if (from) params.set("from", from);
        if (to) params.set("to", to);

        const query = params.toString();

        const response = await fetch(
          `/api/admin/reports${query ? `?${query}` : ""}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to load reports.");
        }

        setReport(data);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchReports();
  }, [fetchReports]);

  function applyFilters() {
    if (fromDate && toDate && fromDate > toDate) {
      setError("Start date cannot be after end date.");
      return;
    }

    void fetchReports(fromDate, toDate);
  }

  function clearFilters() {
    setFromDate("");
    setToDate("");
    setSearch("");
    void fetchReports();
  }

  const filteredBorrowers =
    report?.borrower_wise.filter((borrower) => {
      const term = search.toLowerCase();

      return (
        borrower.borrower_name.toLowerCase().includes(term) ||
        borrower.borrower_phone.includes(term)
      );
    }) || [];

  if (loading && !report) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <RefreshCw
            className="mx-auto animate-spin text-blue-600"
            size={32}
          />
          <p className="mt-3 text-gray-600">Loading reports...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-7">

        {/* Company Branding and Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="mb-2 text-sm font-extrabold tracking-wider text-blue-800">
              {COMPANY_NAME}
            </p>

            <div className="flex items-center gap-2">
              <BarChart3 className="text-blue-600" size={28} />

              <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
                Reports & Analytics
              </h1>
            </div>

            <p className="mt-2 text-sm text-gray-500">
              Monitor collections, outstanding balances and borrower accounts.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => void fetchReports(fromDate, toDate)}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>

            <button
              onClick={() => window.print()}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Printer size={16} />
              Print
            </button>
          </div>
        </div>

        {/* Date Filters */}
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <CalendarDays className="text-blue-600" size={20} />
            <h2 className="font-semibold text-gray-800">
              Filter Reports by Date
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-600">
                From Date
              </label>

              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-600">
                To Date
              </label>

              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div className="flex items-end">
              <button
                onClick={applyFilters}
                disabled={loading}
                className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                Apply Filters
              </button>
            </div>

            <div className="flex items-end">
              <button
                onClick={clearFilters}
                disabled={loading}
                className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                Clear Filters
              </button>
            </div>
          </div>

          {report?.filters && (
            <p className="mt-3 text-xs text-gray-500">
              {report.filters.from || report.filters.to
                ? `Showing payment reports from ${
                    report.filters.from || "beginning"
                  } to ${report.filters.to || "today"}.`
                : "Showing all available payment records."}
            </p>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {report && (
          <>
            {/* Collection Summary */}
            <section>
              <h2 className="mb-4 text-lg font-bold text-gray-800">
                Collection Overview
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <SummaryCard
                  title="Total Collections"
                  value={money(report.collection_summary.total_collected)}
                  description="Payments received in selected period"
                  icon={IndianRupee}
                />

                <SummaryCard
                  title="Total Payments"
                  value={number(report.collection_summary.total_payments)}
                  description="Number of payment transactions"
                  icon={Wallet}
                />

                <SummaryCard
                  title="Loans with Outstanding"
                  value={number(
                    report.outstanding_summary.loans_with_outstanding
                  )}
                  description="Active loans with pending balances"
                  icon={TrendingUp}
                />

                <SummaryCard
                  title="Total Outstanding"
                  value={money(
                    report.outstanding_summary.total_outstanding
                  )}
                  description="Remaining amount to be collected"
                  icon={IndianRupee}
                />
              </div>
            </section>

            {/* Instalment Overview */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-orange-50 p-3 text-orange-600">
                    <CalendarDays size={22} />
                  </div>

                  <div>
                    <p className="text-sm text-gray-500">
                      Pending Instalments
                    </p>

                    <h3 className="text-2xl font-bold text-gray-900">
                      {number(
                        report.outstanding_summary.pending_installments
                      )}
                    </h3>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-red-50 p-3 text-red-600">
                    <AlertTriangle size={22} />
                  </div>

                  <div>
                    <p className="text-sm text-gray-500">
                      Overdue Instalments
                    </p>

                    <h3 className="text-2xl font-bold text-gray-900">
                      {number(report.overdue_installments.length)}
                    </h3>
                  </div>
                </div>
              </div>
            </section>

            {/* Daily Collections */}
            <section className="rounded-xl border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-200 p-5">
                <h2 className="font-bold text-gray-800">
                  Daily Collection Report
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Collection totals grouped by date.
                </p>
              </div>

              {report.daily_collections.length === 0 ? (
                <p className="p-6 text-center text-sm text-gray-500">
                  No collection records available.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="p-4">Date</th>
                        <th className="p-4">Payments</th>
                        <th className="p-4">Collected Amount</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.daily_collections.map((item) => (
                        <tr
                          key={item.collection_date}
                          className="border-t border-gray-100"
                        >
                          <td className="p-4">
                            {formatDate(item.collection_date)}
                          </td>

                          <td className="p-4">
                            {number(item.payment_count)}
                          </td>

                          <td className="p-4 font-semibold text-green-700">
                            {money(item.total_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Weekly and Monthly Collections */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                <div className="border-b border-gray-200 p-5">
                  <h2 className="font-bold text-gray-800">
                    Weekly Collections
                  </h2>
                </div>

                {report.weekly_collections.length === 0 ? (
                  <p className="p-6 text-center text-sm text-gray-500">
                    No weekly collection records available.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-gray-50 text-gray-600">
                        <tr>
                          <th className="p-3">Week Starting</th>
                          <th className="p-3">Payments</th>
                          <th className="p-3">Amount</th>
                        </tr>
                      </thead>

                      <tbody>
                        {report.weekly_collections.map((item) => (
                          <tr
                            key={item.week_start}
                            className="border-t border-gray-100"
                          >
                            <td className="p-3">
                              {formatDate(item.week_start)}
                            </td>

                            <td className="p-3">
                              {number(item.payment_count)}
                            </td>

                            <td className="p-3 font-semibold text-green-700">
                              {money(item.total_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                <div className="border-b border-gray-200 p-5">
                  <h2 className="font-bold text-gray-800">
                    Monthly Collections
                  </h2>
                </div>

                {report.monthly_collections.length === 0 ? (
                  <p className="p-6 text-center text-sm text-gray-500">
                    No monthly collection records available.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-gray-50 text-gray-600">
                        <tr>
                          <th className="p-3">Month Starting</th>
                          <th className="p-3">Payments</th>
                          <th className="p-3">Amount</th>
                        </tr>
                      </thead>

                      <tbody>
                        {report.monthly_collections.map((item) => (
                          <tr
                            key={item.month_start}
                            className="border-t border-gray-100"
                          >
                            <td className="p-3">
                              {formatDate(item.month_start)}
                            </td>

                            <td className="p-3">
                              {number(item.payment_count)}
                            </td>

                            <td className="p-3 font-semibold text-green-700">
                              {money(item.total_amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            {/* Overdue Instalments */}
            <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
              <div className="flex items-center gap-2 border-b border-gray-200 p-5">
                <AlertTriangle className="text-red-600" size={20} />

                <div>
                  <h2 className="font-bold text-gray-800">
                    Overdue Instalments
                  </h2>

                  <p className="text-sm text-gray-500">
                    Instalments past their due date with an unpaid balance.
                  </p>
                </div>
              </div>

              {report.overdue_installments.length === 0 ? (
                <p className="p-6 text-center text-sm text-gray-500">
                  No overdue instalments found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="p-4">Borrower</th>
                        <th className="p-4">Phone</th>
                        <th className="p-4">Instalment</th>
                        <th className="p-4">Due Date</th>
                        <th className="p-4">Remaining</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.overdue_installments.map((item) => (
                        <tr
                          key={item.installment_id}
                          className="border-t border-gray-100"
                        >
                          <td className="p-4 font-medium">
                            {item.borrower_name}
                          </td>

                          <td className="p-4">
                            {item.borrower_phone}
                          </td>

                          <td className="p-4">
                            #{item.installment_number}
                          </td>

                          <td className="p-4">
                            {formatDate(item.due_date)}
                          </td>

                          <td className="p-4 font-semibold text-red-600">
                            {money(item.remaining_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Borrower-wise Report */}
            <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-200 p-5">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex items-center gap-2">
                      <Users className="text-blue-600" size={20} />

                      <h2 className="font-bold text-gray-800">
                        Borrower-wise Report
                      </h2>
                    </div>

                    <p className="mt-1 text-sm text-gray-500">
                      Loan, collection and outstanding details for each borrower.
                    </p>
                  </div>

                  <div className="relative">
                    <Search
                      className="absolute left-3 top-2.5 text-gray-400"
                      size={17}
                    />

                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search borrower..."
                      className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 sm:w-64"
                    />
                  </div>
                </div>
              </div>

              {filteredBorrowers.length === 0 ? (
                <p className="p-6 text-center text-sm text-gray-500">
                  No borrowers found.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="p-4">Borrower</th>
                        <th className="p-4">Phone</th>
                        <th className="p-4">Loans</th>
                        <th className="p-4">Loan Amount</th>
                        <th className="p-4">Collected</th>
                        <th className="p-4">Outstanding</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredBorrowers.map((borrower) => (
                        <tr
                          key={borrower.borrower_id}
                          className="border-t border-gray-100 hover:bg-gray-50"
                        >
                          <td className="p-4 font-medium text-gray-900">
                            {borrower.borrower_name}
                          </td>

                          <td className="p-4">
                            {borrower.borrower_phone}
                          </td>

                          <td className="p-4">
                            {number(borrower.total_loans)}
                          </td>

                          <td className="p-4">
                            {money(borrower.total_loan_amount)}
                          </td>

                          <td className="p-4 font-medium text-green-700">
                            {money(borrower.total_collected)}
                          </td>

                          <td className="p-4 font-semibold text-red-600">
                            {money(borrower.outstanding_amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Recent Payments */}
            <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
              <div className="border-b border-gray-200 p-5">
                <h2 className="font-bold text-gray-800">
                  Recent Payment Records
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Latest 20 payments within the selected date range.
                </p>
              </div>

              {report.recent_payments.length === 0 ? (
                <p className="p-6 text-center text-sm text-gray-500">
                  No payment records available.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="p-4">Receipt</th>
                        <th className="p-4">Borrower</th>
                        <th className="p-4">Date</th>
                        <th className="p-4">Method</th>
                        <th className="p-4">Amount</th>
                      </tr>
                    </thead>

                    <tbody>
                      {report.recent_payments.map((payment) => (
                        <tr
                          key={payment.id}
                          className="border-t border-gray-100"
                        >
                          <td className="p-4 font-medium">
                            {payment.receipt_number}
                          </td>

                          <td className="p-4">
                            <div className="font-medium">
                              {payment.borrower_name}
                            </div>

                            <div className="text-xs text-gray-500">
                              {payment.borrower_phone}
                            </div>
                          </td>

                          <td className="p-4">
                            {formatDate(payment.payment_date)}
                          </td>

                          <td className="p-4">
                            {payment.payment_method}
                          </td>

                          <td className="p-4 font-semibold text-green-700">
                            {money(payment.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Print Styling */}
      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }

          body::before {
            content: "SRI SIDHI VINAYAKA FINANCE";
            display: block;
            text-align: center;
            font-size: 22px;
            font-weight: 800;
            letter-spacing: 1px;
            padding: 15px 0;
            color: #172554;
          }

          button,
          input {
            display: none !important;
          }

          .shadow-sm {
            box-shadow: none !important;
          }

          section,
          .rounded-xl {
            break-inside: avoid;
          }
        }
      `}</style>
    </div>
  );
}
