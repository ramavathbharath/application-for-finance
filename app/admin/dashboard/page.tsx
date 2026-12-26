
import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import { sql } from "@/lib/db";
import LogoutButton from "@/components/LogoutButton";
import Link from "next/link";
import Image from "next/image";

import {
  Users,
  Wallet,
  IndianRupee,
  TrendingUp,
  ClipboardList,
  AlertTriangle,
  CalendarCheck,
  Receipt,
  ArrowUpRight,
  CreditCard,
  FileText,
  FileSpreadsheet,
} from "lucide-react";

function formatAmount(value: string | number) {
  return Number(value || 0).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  });
}

function formatDate(value: string | Date) {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
}

async function AdminDashboardContent() {
  await connection();

  const user = await requireRole("ADMIN");

  const [
    borrowerStats,
    loanStats,
    paymentStats,
    installmentStats,
    todayStats,
    overdueStats,
    recentPayments,
  ] = await Promise.all([
    sql`
      SELECT COUNT(*) AS total_borrowers
      FROM borrowers
    `,

    sql`
      SELECT
        COUNT(*) FILTER (WHERE status = 'ACTIVE') AS active_loans,
        COALESCE(SUM(total_amount), 0) AS total_loan_amount
      FROM loans
    `,

    sql`
      SELECT
        COALESCE(SUM(amount), 0) AS total_collections,
        COUNT(*) AS total_payments
      FROM payments
    `,

    sql`
      SELECT
        COUNT(*) FILTER (
          WHERE i.amount_due > i.amount_paid
        ) AS pending_installments,

        COALESCE(
          SUM(i.amount_due - i.amount_paid)
          FILTER (WHERE i.amount_due > i.amount_paid),
          0
        ) AS total_outstanding

      FROM installments i
      INNER JOIN loans l ON l.id = i.loan_id
      WHERE l.status = 'ACTIVE'
    `,

    sql`
      SELECT
        COALESCE(SUM(amount), 0) AS today_collections,
        COUNT(*) AS today_payment_count
      FROM payments
      WHERE payment_date::date =
        (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date
    `,

    sql`
      SELECT
        COUNT(*) AS overdue_installments,
        COALESCE(
          SUM(i.amount_due - i.amount_paid),
          0
        ) AS overdue_amount

      FROM installments i
      INNER JOIN loans l ON l.id = i.loan_id

      WHERE
        l.status = 'ACTIVE'
        AND i.due_date <
          (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date
        AND i.amount_due > i.amount_paid
    `,

    sql`
      SELECT
        p.id,
        p.receipt_number,
        p.amount,
        p.payment_method,
        p.payment_date,
        b.name AS borrower_name,
        b.phone AS borrower_phone

      FROM payments p

      INNER JOIN borrowers b
        ON b.id = p.borrower_id

      ORDER BY p.payment_date DESC
      LIMIT 5
    `,
  ]);

  const stats = {
    totalBorrowers: Number(borrowerStats[0].total_borrowers),
    activeLoans: Number(loanStats[0].active_loans),
    totalLoanAmount: Number(loanStats[0].total_loan_amount),
    totalCollections: Number(paymentStats[0].total_collections),
    totalPayments: Number(paymentStats[0].total_payments),
    pendingInstallments: Number(installmentStats[0].pending_installments),
    totalOutstanding: Number(installmentStats[0].total_outstanding),
    todayCollections: Number(todayStats[0].today_collections),
    todayPaymentCount: Number(todayStats[0].today_payment_count),
    overdueInstallments: Number(overdueStats[0].overdue_installments),
    overdueAmount: Number(overdueStats[0].overdue_amount),
  };

  const statCards = [
    {
      title: "Total Borrowers",
      value: stats.totalBorrowers.toLocaleString("en-IN"),
      icon: Users,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      title: "Active Loans",
      value: stats.activeLoans.toLocaleString("en-IN"),
      icon: Wallet,
      color: "text-purple-600",
      bg: "bg-purple-50",
    },
    {
      title: "Total Loan Amount",
      value: formatAmount(stats.totalLoanAmount),
      icon: IndianRupee,
      color: "text-indigo-600",
      bg: "bg-indigo-50",
    },
    {
      title: "Total Collections",
      value: formatAmount(stats.totalCollections),
      icon: TrendingUp,
      color: "text-green-600",
      bg: "bg-green-50",
    },
    {
      title: "Outstanding Amount",
      value: formatAmount(stats.totalOutstanding),
      icon: CreditCard,
      color: "text-orange-600",
      bg: "bg-orange-50",
    },
    {
      title: "Pending Instalments",
      value: stats.pendingInstallments.toLocaleString("en-IN"),
      icon: ClipboardList,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      title: "Today's Collections",
      value: formatAmount(stats.todayCollections),
      icon: CalendarCheck,
      color: "text-teal-600",
      bg: "bg-teal-50",
    },
    {
      title: "Overdue Instalments",
      value: stats.overdueInstallments.toLocaleString("en-IN"),
      icon: AlertTriangle,
      color: "text-red-600",
      bg: "bg-red-50",
    },
  ];

  const managementItems = [
    {
      title: "Borrowers",
      description: "Register and manage borrowers",
      href: "/admin/borrowers",
      icon: Users,
    },
    {
      title: "Create Loan",
      description: "Register new loans",
      href: "/admin/loans",
      icon: Wallet,
    },
    {
      title: "Loan List",
      description: "View and search loans",
      href: "/admin/loans/list",
      icon: FileText,
    },
    {
      title: "Payment Collection",
      description: "Collect instalment payments",
      href: "/admin/payments",
      icon: IndianRupee,
    },
    {
      title: "Payment History",
      description: "View payment records and receipts",
      href: "/admin/payments/history",
      icon: Receipt,
    },
    {
      title: "Fine Management",
      description: "Assign fines and track collections and outstanding amounts",
      href: "/admin/charges?type=FINE",
      icon: AlertTriangle,
    },
    {
      title: "Paper Charge Management",
      description: "Manage paper charges and track payments",
      href: "/admin/charges?type=PAPER_CHARGE",
      icon: FileSpreadsheet,
    },
  ];

  return (
    <main className="min-h-screen bg-slate-100">

      {/* Company Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-100 bg-white px-5 py-4 shadow-sm md:px-8">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-amber-200 bg-white p-1 shadow-sm">
            <Image
              src="/logo-v2.png"
              alt="Sri Sidhi Vinayaka Finance Logo"
              width={64}
              height={64}
              priority
              className="h-full w-full object-contain"
            />
          </div>

          <div>
            <h1 className="text-lg font-extrabold tracking-wide text-slate-900 sm:text-2xl">
              SRI SIDHI VINAYAKA FINANCE
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Finance Management System | Admin Dashboard
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="font-semibold text-slate-800">
              {user.name}
            </p>

            <p className="text-sm text-slate-500">
              Administrator
            </p>
          </div>

          <LogoutButton />
        </div>
      </header>

      <section className="mx-auto max-w-7xl space-y-8 p-5 md:p-8">

        {/* Welcome */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              Welcome, {user.name}
            </h2>

            <p className="mt-1 text-slate-500">
              Welcome to SRI SIDHI VINAYAKA FINANCE. Here's your business overview.
            </p>
          </div>

          <Link
            href="/admin/dashboard"
            className="rounded-lg border bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Refresh Dashboard
          </Link>
        </div>

        {/* Statistics */}
        <div>
          <h3 className="mb-4 text-lg font-bold text-slate-800">
            Business Overview
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {statCards.map((stat) => {
              const Icon = stat.icon;

              return (
                <div
                  key={stat.title}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm font-medium text-slate-500">
                      {stat.title}
                    </p>

                    <div className={`rounded-lg p-2 ${stat.bg}`}>
                      <Icon className={`h-5 w-5 ${stat.color}`} />
                    </div>
                  </div>

                  <p className="mt-4 break-words text-2xl font-bold text-slate-900">
                    {stat.value}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Collection and overdue summary */}
        <div className="grid gap-5 md:grid-cols-2">

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-green-50 p-3">
                <IndianRupee className="h-6 w-6 text-green-600" />
              </div>

              <div>
                <h3 className="font-bold text-slate-800">
                  Collection Overview
                </h3>

                <p className="text-sm text-slate-500">
                  Recorded payment summary
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <div className="flex justify-between border-b pb-3">
                <span className="text-sm text-slate-500">
                  Total Payments
                </span>

                <span className="font-semibold">
                  {stats.totalPayments}
                </span>
              </div>

              <div className="flex justify-between border-b pb-3">
                <span className="text-sm text-slate-500">
                  Today's Payments
                </span>

                <span className="font-semibold">
                  {stats.todayPaymentCount}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-sm text-slate-500">
                  Today's Collection
                </span>

                <span className="font-bold text-green-700">
                  {formatAmount(stats.todayCollections)}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-red-50 p-3">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>

              <div>
                <h3 className="font-bold text-slate-800">
                  Overdue Summary
                </h3>

                <p className="text-sm text-slate-500">
                  Instalments past their due date
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-4">
              <div className="flex justify-between border-b pb-3">
                <span className="text-sm text-slate-500">
                  Overdue Instalments
                </span>

                <span className="font-semibold text-red-600">
                  {stats.overdueInstallments}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-sm text-slate-500">
                  Overdue Amount
                </span>

                <span className="font-bold text-red-600">
                  {formatAmount(stats.overdueAmount)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Payments */}
        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
            <div>
              <h3 className="font-bold text-slate-900">
                Recent Payments
              </h3>

              <p className="text-sm text-slate-500">
                Latest five recorded payments
              </p>
            </div>

            <Link
              href="/admin/payments/history"
              className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-800"
            >
              View All
              <ArrowUpRight size={16} />
            </Link>
          </div>

          {recentPayments.length === 0 ? (
            <div className="p-10 text-center">
              <Receipt className="mx-auto mb-3 h-10 w-10 text-slate-300" />

              <p className="font-medium text-slate-700">
                No payments recorded yet
              </p>

              <p className="mt-1 text-sm text-slate-500">
                Payment records will appear here after actual collections.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Borrower</th>
                    <th className="px-5 py-3">Receipt</th>
                    <th className="px-5 py-3">Method</th>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3 text-right">Amount</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {recentPayments.map((payment) => (
                    <tr key={payment.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-800">
                          {payment.borrower_name}
                        </p>

                        <p className="text-xs text-slate-500">
                          {payment.borrower_phone}
                        </p>
                      </td>

                      <td className="px-5 py-3">
                        {payment.receipt_number}
                      </td>

                      <td className="px-5 py-3">
                        {payment.payment_method}
                      </td>

                      <td className="whitespace-nowrap px-5 py-3">
                        {formatDate(payment.payment_date)}
                      </td>

                      <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-green-700">
                        {formatAmount(payment.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Management */}
        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900">
            Management
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Manage your finance business operations.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {managementItems.map((item) => {
              const Icon = item.icon;

              return (
                <Link
                  key={item.title}
                  href={item.href}
                  className="group rounded-xl border border-slate-200 p-5 transition hover:border-blue-400 hover:shadow-md"
                >
                  <div className="flex items-center justify-between">
                    <Icon className="h-7 w-7 text-blue-600" />

                    <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-blue-600" />
                  </div>

                  <p className="mt-4 font-semibold text-slate-800">
                    {item.title}
                  </p>

                  <p className="mt-1 text-sm text-slate-500">
                    {item.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>

      </section>
    </main>
  );
}

export default function AdminDashboard() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <p className="text-slate-500">
            Loading Admin Dashboard...
          </p>
        </div>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}
