
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  Receipt,
  RefreshCw,
  Printer,
  IndianRupee,
} from "lucide-react";

type Allocation = {
  installment_id: string;
  installment_number: number;
  due_date: string;
  allocated_amount: string | number;
};

type Payment = {
  id: string;
  receipt_number: string;
  amount: string | number;
  payment_method: string;
  payment_date: string;
  notes: string | null;
  borrower_id: string;
  borrower_name: string;
  borrower_phone: string;
  loan_id: string;
  collected_by_name: string | null;
  allocations: Allocation[];
};

const COMPANY_NAME = "SRI SIDHI VINAYAKA FINANCE";

export default function PaymentHistoryPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function fetchPayments() {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();

      if (search.trim()) params.set("search", search.trim());
      if (method !== "ALL") params.set("method", method);

      const response = await fetch(
        `/api/payments/history?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load payment history.");
      }

      setPayments(data.payments || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPayments();
  }, [search, method]);

  function formatAmount(amount: string | number) {
    return Number(amount).toLocaleString("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    });
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    });
  }

  function escapeHtml(value: string | number | null | undefined) {
    return String(value ?? "-").replace(
      /[&<>"']/g,
      (character) => {
        const entities: Record<string, string> = {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        };

        return entities[character];
      }
    );
  }

  function printReceipt(payment: Payment) {
    const receiptWindow = window.open("", "_blank");

    if (!receiptWindow) {
      alert("Please allow pop-ups to print the receipt.");
      return;
    }

    const allocations = (payment.allocations || [])
      .map(
        (item) => `
          <tr>
            <td>Instalment ${escapeHtml(item.installment_number)}</td>
            <td>${escapeHtml(
              new Date(item.due_date).toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
              })
            )}</td>
            <td>${escapeHtml(formatAmount(item.allocated_amount))}</td>
          </tr>
        `
      )
      .join("");

    const logoUrl = `${window.location.origin}/logo-v2.png`;

    receiptWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />

        <title>${escapeHtml(COMPANY_NAME)} - Receipt ${escapeHtml(
          payment.receipt_number
        )}</title>

        <style>
          * {
            box-sizing: border-box;
          }

          body {
            font-family: Arial, sans-serif;
            padding: 30px;
            color: #222;
            background: #fff;
          }

          .receipt {
            max-width: 700px;
            margin: auto;
            border: 1px solid #d1d5db;
            padding: 32px;
          }

          .company-header {
            text-align: center;
            margin-bottom: 18px;
          }

          .company-logo {
            display: block;
            width: 115px;
            height: 115px;
            object-fit: contain;
            margin: 0 auto 12px;
          }

          .company-name {
            text-align: center;
            font-size: 25px;
            font-weight: 800;
            letter-spacing: 1px;
            color: #172554;
            margin-bottom: 6px;
          }

          .company-subtitle {
            text-align: center;
            color: #64748b;
            font-size: 12px;
            margin-bottom: 22px;
          }

          .receipt-title {
            text-align: center;
            font-size: 20px;
            margin: 0 0 8px;
            color: #1e293b;
          }

          .line {
            display: flex;
            justify-content: space-between;
            gap: 15px;
            padding: 10px 0;
            border-bottom: 1px solid #eee;
            font-size: 14px;
          }

          .line span {
            text-align: right;
            overflow-wrap: anywhere;
          }

          h3 {
            margin-top: 25px;
            font-size: 16px;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 15px;
          }

          th, td {
            border: 1px solid #ddd;
            padding: 10px;
            text-align: left;
            font-size: 13px;
          }

          th {
            background: #f1f5f9;
          }

          .total {
            font-size: 23px;
            font-weight: bold;
            margin-top: 24px;
            color: #166534;
          }

          .footer {
            margin-top: 28px;
            text-align: center;
            color: #64748b;
            font-size: 12px;
          }

          @media print {
            body {
              padding: 0;
            }

            .receipt {
              border: none;
              padding: 20px;
            }

            @page {
              margin: 12mm;
            }
          }
        </style>
      </head>

      <body>
        <div class="receipt">

          <div class="company-header">
            <img
              src="${escapeHtml(logoUrl)}"
              alt="${escapeHtml(COMPANY_NAME)} Logo"
              class="company-logo"
            />

            <div class="company-name">
              ${escapeHtml(COMPANY_NAME)}
            </div>

            <p class="company-subtitle">
              Finance Management System
            </p>
          </div>

          <hr />

          <h1 class="receipt-title">PAYMENT RECEIPT</h1>

          <div class="line">
            <strong>Receipt Number</strong>
            <span>${escapeHtml(payment.receipt_number)}</span>
          </div>

          <div class="line">
            <strong>Payment Date</strong>
            <span>${escapeHtml(formatDate(payment.payment_date))}</span>
          </div>

          <div class="line">
            <strong>Borrower Name</strong>
            <span>${escapeHtml(payment.borrower_name)}</span>
          </div>

          <div class="line">
            <strong>Phone Number</strong>
            <span>${escapeHtml(payment.borrower_phone)}</span>
          </div>

          <div class="line">
            <strong>Payment Method</strong>
            <span>${escapeHtml(payment.payment_method)}</span>
          </div>

          <h3>Instalments Covered</h3>

          <table>
            <thead>
              <tr>
                <th>Instalment</th>
                <th>Due Date</th>
                <th>Amount</th>
              </tr>
            </thead>

            <tbody>
              ${allocations}
            </tbody>
          </table>

          <p class="total">
            Total Paid: ${escapeHtml(formatAmount(payment.amount))}
          </p>

          <p>
            <strong>Collected By:</strong>
            ${escapeHtml(payment.collected_by_name || "Admin")}
          </p>

          <p>
            <strong>Notes:</strong>
            ${escapeHtml(payment.notes || "-")}
          </p>

          <hr />

          <div class="footer">
            <p>Thank you for your payment.</p>
            <strong>${escapeHtml(COMPANY_NAME)}</strong>
          </div>

        </div>

        <script>
          window.onload = function() {
            window.print();
          };
        </script>
      </body>
      </html>
    `);

    receiptWindow.document.close();
  }

  const totalCollected = payments.reduce(
    (sum, payment) => sum + Number(payment.amount),
    0
  );

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="mb-2 text-sm font-bold tracking-wider text-blue-800">
              {COMPANY_NAME}
            </p>

            <Link
              href="/admin/payments"
              className="mb-3 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-blue-600"
            >
              <ArrowLeft size={16} />
              Back to Payment Collection
            </Link>

            <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">
              Payment History
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              View recorded payments and print company receipts.
            </p>
          </div>

          <button
            onClick={fetchPayments}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Receipt size={18} />
              Recorded Payments
            </div>

            <p className="mt-3 text-2xl font-bold text-slate-900">
              {payments.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <IndianRupee size={18} />
              Total in Current Results
            </div>

            <p className="mt-3 text-2xl font-bold text-green-700">
              {formatAmount(totalCollected)}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border bg-white p-4 shadow-sm md:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search borrower, phone or receipt number"
              className="w-full rounded-lg border py-2.5 pl-10 pr-3 outline-none focus:border-blue-500"
            />
          </div>

          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="rounded-lg border bg-white px-4 py-2.5 outline-none focus:border-blue-500"
          >
            <option value="ALL">All Payment Methods</option>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
          </select>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="border-b p-4">
            <h2 className="font-semibold text-slate-900">
              Payment Records
            </h2>
          </div>

          {loading ? (
            <div className="p-10 text-center text-slate-500">
              Loading payment history...
            </div>
          ) : payments.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt
                className="mx-auto mb-3 text-slate-300"
                size={42}
              />

              <h3 className="font-semibold text-slate-700">
                No payments found
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Recorded payments will appear here.
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {payments.map((payment) => (
                <div
                  key={payment.id}
                  className="space-y-4 p-4 md:p-5"
                >
                  <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {payment.borrower_name}
                      </p>

                      <p className="text-sm text-slate-500">
                        {payment.borrower_phone}
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        Receipt: {payment.receipt_number}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 md:justify-end">
                      <div className="text-left md:text-right">
                        <p className="text-lg font-bold text-green-700">
                          {formatAmount(payment.amount)}
                        </p>

                        <p className="text-xs text-slate-500">
                          {formatDate(payment.payment_date)}
                        </p>
                      </div>

                      <button
                        onClick={() => printReceipt(payment)}
                        className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-slate-100"
                      >
                        <Printer size={16} />
                        Print
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full bg-blue-50 px-3 py-1 font-medium text-blue-700">
                      {payment.payment_method}
                    </span>

                    <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-600">
                      {payment.allocations?.length || 0} instalments
                    </span>
                  </div>

                  {payment.allocations?.length > 0 && (
                    <div className="overflow-x-auto rounded-lg border">
                      <table className="w-full text-left text-sm">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="px-3 py-2">Instalment</th>
                            <th className="px-3 py-2">Due Date</th>
                            <th className="px-3 py-2">Paid Amount</th>
                          </tr>
                        </thead>

                        <tbody className="divide-y">
                          {payment.allocations.map((item) => (
                            <tr key={item.installment_id}>
                              <td className="px-3 py-2">
                                #{item.installment_number}
                              </td>

                              <td className="px-3 py-2">
                                {new Date(item.due_date).toLocaleDateString(
                                  "en-IN",
                                  { timeZone: "Asia/Kolkata" }
                                )}
                              </td>

                              <td className="px-3 py-2 font-medium">
                                {formatAmount(item.allocated_amount)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {payment.notes && (
                    <p className="text-sm text-slate-500">
                      Notes: {payment.notes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
