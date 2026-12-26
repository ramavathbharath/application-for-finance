
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Plus,
  Search,
  RefreshCw,
  IndianRupee,
  Receipt,
  Wallet,
  AlertCircle,
  X,
  History,
  CheckCircle,
} from "lucide-react";

type ChargeType = "FINE" | "PAPER_CHARGE";

type Charge = {
  id: string;
  borrower_id: string;
  borrower_name: string;
  borrower_phone?: string;
  charge_type: ChargeType;
  amount: number;
  paid_amount: number;
  outstanding_amount: number;
  description?: string;
  charge_date: string;
  status?: string;
};

type Borrower = {
  id: string;
  name: string;
  phone?: string;
};

type Payment = {
  id: string;
  amount: number;
  payment_method: string;
  payment_date: string;
  notes?: string;
};

type Summary = {
  assigned: number;
  collected: number;
  outstanding: number;
};

const emptySummary: Summary = {
  assigned: 0,
  collected: 0,
  outstanding: 0,
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const dateText = (value: string) => {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN");
};

export default function ChargesPage() {
  const [type, setType] = useState<ChargeType>("FINE");
  const [charges, setCharges] = useState<Charge[]>([]);
  const [borrowers, setBorrowers] = useState<Borrower[]>([]);
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showAdd, setShowAdd] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [selectedCharge, setSelectedCharge] = useState<Charge | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [borrowerId, setBorrowerId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [chargeDate, setChargeDate] = useState("");

  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paymentNotes, setPaymentNotes] = useState("");

  const title =
    type === "FINE" ? "Fine Management" : "Paper Charge Management";
  const singular = type === "FINE" ? "Fine" : "Paper Charge";

  useEffect(() => {
    setChargeDate(new Date().toISOString().slice(0, 10));
  }, []);

  async function loadCharges() {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({ type, search });
      const response = await fetch(`/api/charges?${params.toString()}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load charges");
      }

      const rows = Array.isArray(data)
        ? data
        : data.charges || data.records || data.data || [];

      setCharges(rows);

      const summaryData =
        data.summary?.[type] ||
        data.summary ||
        data.totals ||
        {};

      setSummary({
        assigned: Number(
          summaryData.assigned ??
            summaryData.total_assigned ??
            summaryData.total_amount ??
            rows.reduce(
              (sum: number, row: Charge) => sum + Number(row.amount || 0),
              0
            )
        ),
        collected: Number(
          summaryData.collected ??
            summaryData.total_collected ??
            summaryData.paid_amount ??
            rows.reduce(
              (sum: number, row: Charge) =>
                sum + Number(row.paid_amount || 0),
              0
            )
        ),
        outstanding: Number(
          summaryData.outstanding ??
            summaryData.total_outstanding ??
            summaryData.balance ??
            rows.reduce(
              (sum: number, row: Charge) =>
                sum + Number(row.outstanding_amount || 0),
              0
            )
        ),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function loadBorrowers() {
    try {
      const response = await fetch("/api/borrowers");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load borrowers");
      }

      const rows = Array.isArray(data)
        ? data
        : data.borrowers || data.data || [];

      setBorrowers(rows);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load borrowers"
      );
    }
  }

  useEffect(() => {
    loadBorrowers();
  }, []);

  useEffect(() => {
    loadCharges();
  }, [type, search]);

  async function addCharge(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/charges", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          borrower_id: borrowerId,
          charge_type: type,
          amount: Number(amount),
          description,
          charge_date: chargeDate,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to add charge");
      }

      setShowAdd(false);
      setBorrowerId("");
      setAmount("");
      setDescription("");
      setSuccess(`${singular} added successfully.`);
      await loadCharges();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add charge");
    }
  }

  async function collectPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedCharge) return;

    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `/api/charges/${selectedCharge.id}/payments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: Number(paymentAmount),
            payment_method: paymentMethod,
            notes: paymentNotes,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to record payment");
      }

      setShowPayment(false);
      setPaymentAmount("");
      setPaymentNotes("");
      setSelectedCharge(null);
      setSuccess("Payment recorded successfully.");
      await loadCharges();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to record payment");
    }
  }

  async function openHistory(charge: Charge) {
    setSelectedCharge(charge);
    setError("");

    try {
      const response = await fetch(
        `/api/charges/${charge.id}/payments`
      );
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load payment history");
      }

      setPayments(data.payments || data.history || []);
      setShowHistory(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load history"
      );
    }
  }

  function openPayment(charge: Charge) {
    setSelectedCharge(charge);
    setPaymentAmount(String(charge.outstanding_amount || ""));
    setPaymentMethod("CASH");
    setPaymentNotes("");
    setShowPayment(true);
  }

  const filteredCharges = useMemo(() => charges, [charges]);

  return (
    <main className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/admin/dashboard"
              className="mb-3 inline-flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900"
            >
              <ArrowLeft size={16} />
              Back to Dashboard
            </Link>

            <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">
              Fine & Paper Charge Management
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage separate borrower fines and paper charges.
            </p>
          </div>

          <button
            onClick={() => {
              setError("");
              setSuccess("");
              setShowAdd(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-3 font-semibold text-white shadow-sm hover:bg-blue-800"
          >
            <Plus size={18} />
            Add {singular}
          </button>
        </div>

        <div className="flex gap-2 rounded-xl border border-slate-200 bg-white p-2">
          <button
            onClick={() => setType("FINE")}
            className={`flex-1 rounded-lg px-4 py-3 text-sm font-semibold ${
              type === "FINE"
                ? "bg-blue-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Fine Management
          </button>

          <button
            onClick={() => setType("PAPER_CHARGE")}
            className={`flex-1 rounded-lg px-4 py-3 text-sm font-semibold ${
              type === "PAPER_CHARGE"
                ? "bg-blue-700 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            Paper Charge
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            <CheckCircle size={18} />
            {success}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          <SummaryCard
            title="Total Assigned"
            amount={summary.assigned}
            icon={<Receipt size={21} />}
            color="blue"
          />
          <SummaryCard
            title="Total Collected"
            amount={summary.collected}
            icon={<Wallet size={21} />}
            color="green"
          />
          <SummaryCard
            title="Outstanding"
            amount={summary.outstanding}
            icon={<IndianRupee size={21} />}
            color="orange"
          />
        </div>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{title}</h2>
              <p className="text-sm text-slate-500">
                {filteredCharges.length} records
              </p>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1 md:w-72">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search borrower..."
                  className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-600"
                />
              </div>

              <button
                onClick={loadCharges}
                className="rounded-xl border border-slate-300 p-3 text-slate-600 hover:bg-slate-50"
                title="Refresh"
              >
                <RefreshCw size={17} />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4">Borrower</th>
                  <th className="px-5 py-4">Date</th>
                  <th className="px-5 py-4">Description</th>
                  <th className="px-5 py-4 text-right">Assigned</th>
                  <th className="px-5 py-4 text-right">Paid</th>
                  <th className="px-5 py-4 text-right">Outstanding</th>
                  <th className="px-5 py-4">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                      Loading records...
                    </td>
                  </tr>
                ) : filteredCharges.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-slate-500">
                      No {singular.toLowerCase()} records found.
                    </td>
                  </tr>
                ) : (
                  filteredCharges.map((charge) => (
                    <tr key={charge.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {charge.borrower_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {charge.borrower_phone || ""}
                        </p>
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {dateText(charge.charge_date)}
                      </td>
                      <td className="px-5 py-4 text-slate-600">
                        {charge.description || "—"}
                      </td>
                      <td className="px-5 py-4 text-right font-semibold">
                        {money(charge.amount)}
                      </td>
                      <td className="px-5 py-4 text-right font-semibold text-green-700">
                        {money(charge.paid_amount)}
                      </td>
                      <td className="px-5 py-4 text-right font-semibold text-orange-700">
                        {money(charge.outstanding_amount)}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          {Number(charge.outstanding_amount) > 0 && (
                            <button
                              onClick={() => openPayment(charge)}
                              className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              Collect
                            </button>
                          )}
                          <button
                            onClick={() => openHistory(charge)}
                            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
                            title="Payment history"
                          >
                            <History size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {showAdd && (
        <Modal title={`Add ${singular}`} onClose={() => setShowAdd(false)}>
          <form onSubmit={addCharge} className="space-y-4">
            <Field label="Select Borrower">
              <select
                required
                value={borrowerId}
                onChange={(event) => setBorrowerId(event.target.value)}
                className="form-input"
              >
                <option value="">Choose borrower</option>
                {borrowers.map((borrower) => (
                  <option key={borrower.id} value={borrower.id}>
                    {borrower.name} {borrower.phone ? `- ${borrower.phone}` : ""}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={`${singular} Amount (₹)`}>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="Enter amount"
                className="form-input"
              />
            </Field>

            <Field label="Date">
              <input
                type="date"
                required
                value={chargeDate}
                onChange={(event) => setChargeDate(event.target.value)}
                className="form-input"
              />
            </Field>

            <Field label="Description / Reason">
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                rows={3}
                placeholder="Enter reason or details"
                className="form-input"
              />
            </Field>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Save {singular}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showPayment && selectedCharge && (
        <Modal title="Collect Payment" onClose={() => setShowPayment(false)}>
          <form onSubmit={collectPayment} className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="font-semibold text-slate-900">
                {selectedCharge.borrower_name}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Total: {money(selectedCharge.amount)}
              </p>
              <p className="text-sm text-green-700">
                Already paid: {money(selectedCharge.paid_amount)}
              </p>
              <p className="text-sm font-bold text-orange-700">
                Balance: {money(selectedCharge.outstanding_amount)}
              </p>
            </div>

            <Field label="Payment Amount (₹)">
              <input
                type="number"
                min="0.01"
                max={selectedCharge.outstanding_amount}
                step="0.01"
                required
                value={paymentAmount}
                onChange={(event) => setPaymentAmount(event.target.value)}
                className="form-input"
              />
            </Field>

            <Field label="Payment Method">
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                className="form-input"
              >
                <option value="CASH">Cash</option>
                <option value="UPI">UPI</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
              </select>
            </Field>

            <Field label="Notes">
              <textarea
                value={paymentNotes}
                onChange={(event) => setPaymentNotes(event.target.value)}
                rows={2}
                className="form-input"
                placeholder="Optional notes"
              />
            </Field>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPayment(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-green-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800"
              >
                Record Payment
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showHistory && selectedCharge && (
        <Modal title="Payment History" onClose={() => setShowHistory(false)}>
          <div className="mb-4 rounded-xl bg-slate-50 p-4">
            <p className="font-semibold">{selectedCharge.borrower_name}</p>
            <p className="mt-1 text-sm text-slate-500">
              {singular} total: {money(selectedCharge.amount)}
            </p>
          </div>

          {payments.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No payments recorded yet.
            </p>
          ) : (
            <div className="max-h-80 space-y-3 overflow-y-auto">
              {payments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {money(payment.amount)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {dateText(payment.payment_date)} · {payment.payment_method}
                    </p>
                    {payment.notes && (
                      <p className="mt-1 text-xs text-slate-500">
                        {payment.notes}
                      </p>
                    )}
                  </div>
                  <CheckCircle size={18} className="text-green-600" />
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}
    </main>
  );
}

function SummaryCard({
  title,
  amount,
  icon,
  color,
}: {
  title: string;
  amount: number;
  icon: React.ReactNode;
  color: "blue" | "green" | "orange";
}) {
  const styles = {
    blue: "bg-blue-50 text-blue-700",
    green: "bg-green-50 text-green-700",
    orange: "bg-orange-50 text-orange-700",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>
        <div className={`rounded-xl p-3 ${styles[color]}`}>{icon}</div>
      </div>
      <p className="mt-4 text-2xl font-bold text-slate-900">{money(amount)}</p>
    </div>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
      <div className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-semibold text-slate-700">{label}</span>
      {children}
    </label>
  );
}
