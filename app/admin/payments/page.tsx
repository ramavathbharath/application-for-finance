
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  Search,
  User,
  Phone,
  CalendarDays,
  CheckCircle2,
  Circle,
  CreditCard,
  Banknote,
  Building2,
  RefreshCw,
  AlertCircle,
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
  status: string;
  outstanding_amount: string;
};

type Installment = {
  id: string;
  loan_id: string;
  installment_number: number;
  due_date: string;
  amount_due: string;
  amount_paid: string;
  remaining_amount: string;
  status: string;
};

type PaymentData = {
  success: boolean;
  loans: Loan[];
  installments: Installment[];
  message?: string;
};

type PaymentResponse = {
  success: boolean;
  receipt_number?: string;
  message?: string;
};

const money = (amount: number | string) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);

const dateFormat = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });

export default function PaymentCollectionPage() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [installments, setInstallments] = useState<Installment[]>([]);

  const [selectedLoanId, setSelectedLoanId] = useState("");
  const [selectedInstallments, setSelectedInstallments] = useState<string[]>(
    []
  );

  const [paymentMethod, setPaymentMethod] = useState<
    "CASH" | "UPI" | "BANK_TRANSFER"
  >("CASH");

  const [notes, setNotes] = useState("");
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadData(showLoader = true) {
    try {
      if (showLoader) {
        setLoading(true);
      }

      setError("");

      const response = await fetch("/api/payments", {
        cache: "no-store",
      });

      const data: PaymentData = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load payment data.");
      }

      setLoans(data.loans || []);
      setInstallments(data.installments || []);

      if (
        selectedLoanId &&
        !data.loans.some((loan) => loan.id === selectedLoanId)
      ) {
        setSelectedLoanId("");
        setSelectedInstallments([]);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    loadData();
    // Initial data load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredLoans = useMemo(() => {
    const term = search.toLowerCase().trim();

    return loans.filter(
      (loan) =>
        loan.borrower_name.toLowerCase().includes(term) ||
        loan.borrower_phone.includes(term)
    );
  }, [loans, search]);

  const selectedLoan = loans.find(
    (loan) => loan.id === selectedLoanId
  );

  const loanInstallments = installments.filter(
    (item) => item.loan_id === selectedLoanId
  );

  const totalSelected = loanInstallments
    .filter((item) => selectedInstallments.includes(item.id))
    .reduce(
      (sum, item) => sum + Number(item.remaining_amount),
      0
    );

  function chooseLoan(loanId: string) {
    setSelectedLoanId(loanId);
    setSelectedInstallments([]);
    setMessage("");
    setError("");
  }

  function toggleInstallment(id: string) {
    setSelectedInstallments((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );

    setMessage("");
    setError("");
  }

  function selectAllInstallments() {
    if (selectedInstallments.length === loanInstallments.length) {
      setSelectedInstallments([]);
    } else {
      setSelectedInstallments(
        loanInstallments.map((item) => item.id)
      );
    }

    setMessage("");
    setError("");
  }

  async function handlePayment() {
    if (!selectedLoan) {
      setError("Please select a borrower.");
      return;
    }

    if (selectedInstallments.length === 0) {
      setError("Please select at least one instalment.");
      return;
    }

    if (totalSelected <= 0) {
      setError("The selected instalments have no remaining amount.");
      return;
    }

    const confirmed = window.confirm(
      `Confirm payment of ${money(totalSelected)} for ${selectedLoan.borrower_name}?`
    );

    if (!confirmed) {
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setMessage("");

      const allocations = loanInstallments
        .filter((item) => selectedInstallments.includes(item.id))
        .map((item) => ({
          installment_id: item.id,
          amount: Number(item.remaining_amount),
        }));

      const response = await fetch("/api/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          borrower_id: selectedLoan.borrower_id,
          loan_id: selectedLoan.id,
          payment_method: paymentMethod,
          notes: notes.trim(),
          allocations,
        }),
      });

      const data: PaymentResponse = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to record payment."
        );
      }

      setMessage(
        `Payment recorded successfully! Receipt: ${
          data.receipt_number || "Generated"
        }`
      );

      setSelectedInstallments([]);
      setNotes("");

      await loadData(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while recording payment."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <RefreshCw className="mx-auto mb-3 h-8 w-8 animate-spin text-blue-600" />
          <p className="text-gray-600">
            Loading payment collection...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* Header */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-blue-100 p-3">
                <Wallet className="h-7 w-7 text-blue-700" />
              </div>

              <div>
                <h1 className="text-2xl font-bold text-gray-900 md:text-3xl">
                  Payment Collection
                </h1>

                <p className="mt-1 text-sm text-gray-500">
                  Collect and manage borrower instalments
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={() => loadData()}
            disabled={loading || submitting}
            className="flex items-center justify-center gap-2 rounded-lg border bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        </div>

        {/* Summary */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Active Loans
            </p>

            <p className="mt-2 text-2xl font-bold text-gray-900">
              {loans.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Outstanding Instalments
            </p>

            <p className="mt-2 text-2xl font-bold text-gray-900">
              {installments.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-gray-500">
              Total Outstanding
            </p>

            <p className="mt-2 text-2xl font-bold text-blue-700">
              {money(
                loans.reduce(
                  (sum, loan) =>
                    sum + Number(loan.outstanding_amount),
                  0
                )
              )}
            </p>
          </div>
        </div>

        {/* Messages */}
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {message}
          </div>
        )}

        {/* Main Layout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">

          {/* Loan Selection */}
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold text-gray-900">
              Select Borrower
            </h2>

            <div className="relative mt-4">
              <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or phone..."
                className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="mt-4 space-y-3">
              {filteredLoans.length === 0 ? (
                <p className="rounded-lg bg-gray-50 p-4 text-center text-sm text-gray-500">
                  No active loans found.
                </p>
              ) : (
                filteredLoans.map((loan) => (
                  <button
                    key={loan.id}
                    onClick={() => chooseLoan(loan.id)}
                    disabled={submitting}
                    className={`w-full rounded-lg border p-4 text-left transition ${
                      selectedLoanId === loan.id
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-100"
                        : "border-gray-200 hover:border-blue-300 hover:bg-gray-50"
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <User className="h-5 w-5 text-gray-500" />

                        <span className="font-semibold text-gray-900">
                          {loan.borrower_name}
                        </span>
                      </div>

                      {selectedLoanId === loan.id && (
                        <CheckCircle2 className="h-5 w-5 text-blue-600" />
                      )}
                    </div>

                    <div className="mt-2 flex items-center gap-2 text-sm text-gray-500">
                      <Phone className="h-3.5 w-3.5" />
                      {loan.borrower_phone}
                    </div>

                    <div className="mt-3 flex justify-between text-sm">
                      <span className="text-gray-500">
                        Outstanding
                      </span>

                      <span className="font-bold text-blue-700">
                        {money(loan.outstanding_amount)}
                      </span>
                    </div>

                    <div className="mt-2 text-xs text-gray-500">
                      {loan.frequency} collection
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Instalment Selection */}
          <div className="rounded-xl border bg-white p-5 shadow-sm lg:col-span-2">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">
                  Select Instalments
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Select one or more full instalments
                </p>
              </div>

              {selectedLoan && loanInstallments.length > 0 && (
                <button
                  onClick={selectAllInstallments}
                  disabled={submitting}
                  className="text-sm font-semibold text-blue-600 hover:text-blue-800 disabled:opacity-50"
                >
                  {selectedInstallments.length ===
                  loanInstallments.length
                    ? "Deselect All"
                    : "Select All"}
                </button>
              )}
            </div>

            {!selectedLoan ? (
              <div className="mt-8 rounded-lg border-2 border-dashed border-gray-200 p-10 text-center">
                <Wallet className="mx-auto h-10 w-10 text-gray-300" />

                <p className="mt-3 font-medium text-gray-600">
                  Select a borrower to view instalments
                </p>
              </div>
            ) : (
              <>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                      <tr>
                        <th className="px-3 py-3">Select</th>
                        <th className="px-3 py-3">Instalment</th>
                        <th className="px-3 py-3">Due Date</th>
                        <th className="px-3 py-3">Amount Due</th>
                        <th className="px-3 py-3">Remaining</th>
                        <th className="px-3 py-3">Status</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {loanInstallments.map((item) => {
                        const selected =
                          selectedInstallments.includes(item.id);

                        return (
                          <tr
                            key={item.id}
                            onClick={() =>
                              !submitting &&
                              Number(item.remaining_amount) > 0 &&
                              toggleInstallment(item.id)
                            }
                            className={`${
                              Number(item.remaining_amount) > 0
                                ? "cursor-pointer"
                                : "cursor-not-allowed opacity-50"
                            } ${
                              selected
                                ? "bg-blue-50"
                                : "hover:bg-gray-50"
                            }`}
                          >
                            <td className="px-3 py-4">
                              {selected ? (
                                <CheckCircle2 className="h-5 w-5 text-blue-600" />
                              ) : (
                                <Circle className="h-5 w-5 text-gray-300" />
                              )}
                            </td>

                            <td className="px-3 py-4 font-medium text-gray-900">
                              #{item.installment_number}
                            </td>

                            <td className="px-3 py-4 text-gray-600">
                              <span className="flex items-center gap-1.5">
                                <CalendarDays className="h-4 w-4 text-gray-400" />
                                {dateFormat(item.due_date)}
                              </span>
                            </td>

                            <td className="px-3 py-4 text-gray-700">
                              {money(item.amount_due)}
                            </td>

                            <td className="px-3 py-4 font-semibold text-gray-900">
                              {money(item.remaining_amount)}
                            </td>

                            <td className="px-3 py-4">
                              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-700">
                                {item.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {loanInstallments.length === 0 && (
                    <p className="py-8 text-center text-sm text-gray-500">
                      No outstanding instalments.
                    </p>
                  )}
                </div>

                {/* Selected Total */}
                <div className="mt-5 rounded-xl bg-blue-50 p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-blue-800">
                      Selected Instalments
                    </span>

                    <span className="font-bold text-blue-900">
                      {selectedInstallments.length}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-blue-200 pt-3">
                    <span className="font-semibold text-blue-900">
                      Total Payment
                    </span>

                    <span className="text-2xl font-bold text-blue-800">
                      {money(totalSelected)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Payment Details */}
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900">
            Payment Details
          </h2>

          <div className="mt-5">
            <p className="mb-3 text-sm font-medium text-gray-700">
              Payment Method
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                onClick={() => setPaymentMethod("CASH")}
                disabled={submitting}
                className={`flex items-center justify-center gap-2 rounded-lg border p-4 font-medium ${
                  paymentMethod === "CASH"
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                <Banknote className="h-5 w-5" />
                Cash
              </button>

              <button
                onClick={() => setPaymentMethod("UPI")}
                disabled={submitting}
                className={`flex items-center justify-center gap-2 rounded-lg border p-4 font-medium ${
                  paymentMethod === "UPI"
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                <CreditCard className="h-5 w-5" />
                UPI
              </button>

              <button
                onClick={() => setPaymentMethod("BANK_TRANSFER")}
                disabled={submitting}
                className={`flex items-center justify-center gap-2 rounded-lg border p-4 font-medium ${
                  paymentMethod === "BANK_TRANSFER"
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 text-gray-600 hover:bg-gray-50"
                }`}
              >
                <Building2 className="h-5 w-5" />
                Bank Transfer
              </button>
            </div>
          </div>

          <div className="mt-5">
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Notes (Optional)
            </label>

            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
              rows={3}
              disabled={submitting}
              placeholder="Enter additional payment information..."
              className="w-full rounded-lg border p-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
            />
          </div>

          {/* Payment Button */}
          <div className="mt-6 flex flex-col justify-between gap-4 border-t pt-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm text-gray-500">
                Total to collect
              </p>

              <p className="text-2xl font-bold text-gray-900">
                {money(totalSelected)}
              </p>
            </div>

            <button
              onClick={handlePayment}
              disabled={
                !selectedLoan ||
                selectedInstallments.length === 0 ||
                totalSelected <= 0 ||
                submitting
              }
              className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-7 py-3 font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
            >
              {submitting ? (
                <>
                  <RefreshCw className="h-5 w-5 animate-spin" />
                  Recording Payment...
                </>
              ) : (
                <>
                  <Wallet className="h-5 w-5" />
                  Record Payment
                </>
              )}
            </button>
          </div>

          <p className="mt-3 text-xs text-gray-500">
            Verify the borrower, selected instalments and total before recording.
          </p>
        </div>

      </div>
    </div>
  );
}
