
"use client";

import { useEffect, useState, FormEvent, Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Save,
  RefreshCw,
  IndianRupee,
  AlertCircle,
  CheckCircle,
  User,
  Wallet,
} from "lucide-react";

type Loan = {
  id: string;
  borrower_id: string;
  borrower_name: string;
  borrower_phone: string;
  borrower_address: string | null;
  borrower_identity_number: string | null;
  principal_amount: string | number;
  interest_amount: string | number;
  total_amount: string | number;
  frequency: "DAILY" | "WEEKLY";
  installment_count: number;
  start_date: string;
  status: string;
  payment_count: number;
  total_paid: string | number;
};

function EditLoanContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const loanId = params.id;

  const [loan, setLoan] = useState<Loan | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Borrower profile
  const [borrowerName, setBorrowerName] = useState("");
  const [borrowerPhone, setBorrowerPhone] = useState("");
  const [borrowerAddress, setBorrowerAddress] = useState("");
  const [identityNumber, setIdentityNumber] = useState("");

  // Loan details
  const [principal, setPrincipal] = useState("");
  const [interest, setInterest] = useState("");
  const [frequency, setFrequency] = useState<"DAILY" | "WEEKLY">("DAILY");
  const [installmentCount, setInstallmentCount] = useState("30");
  const [startDate, setStartDate] = useState("");

  useEffect(() => {
    async function loadLoan() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(`/api/loans/${loanId}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load loan.");
        }

        const currentLoan = data.loan as Loan;

        setLoan(currentLoan);

        setBorrowerName(currentLoan.borrower_name || "");
        setBorrowerPhone(currentLoan.borrower_phone || "");
        setBorrowerAddress(currentLoan.borrower_address || "");
        setIdentityNumber(currentLoan.borrower_identity_number || "");

        setPrincipal(String(currentLoan.principal_amount));
        setInterest(String(currentLoan.interest_amount));
        setFrequency(currentLoan.frequency);
        setInstallmentCount(String(currentLoan.installment_count));
        setStartDate(String(currentLoan.start_date).slice(0, 10));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to load loan."
        );
      } finally {
        setLoading(false);
      }
    }

    if (loanId) {
      loadLoan();
    }
  }, [loanId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!loan) return;

    const principalValue = Number(principal);
    const interestValue = Number(interest);
    const countValue = Number(installmentCount);

    if (borrowerName.trim().length < 2) {
      setError("Borrower name must contain at least 2 characters.");
      return;
    }

    if (!/^\d{10,15}$/.test(borrowerPhone.trim())) {
      setError("Enter a valid phone number containing 10 to 15 digits.");
      return;
    }

    if (!Number.isFinite(principalValue) || principalValue <= 0) {
      setError("Enter a valid principal amount.");
      return;
    }

    if (!Number.isFinite(interestValue) || interestValue < 0) {
      setError("Interest amount cannot be negative.");
      return;
    }

    if (
      !Number.isInteger(countValue) ||
      countValue < 1 ||
      countValue > 1000
    ) {
      setError("Instalment count must be between 1 and 1000.");
      return;
    }

    if (!startDate) {
      setError("Please select a start date.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`/api/loans/${loanId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          principal_amount: principalValue,
          interest_amount: interestValue,
          frequency,
          installment_count: countValue,
          start_date: startDate,

          borrower: {
            name: borrowerName.trim(),
            phone: borrowerPhone.trim(),
            address: borrowerAddress.trim(),
            identity_number: identityNumber.trim(),
          },
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to update loan.");
      }

      setSuccess(
        "Borrower and loan details updated successfully."
      );

      setTimeout(() => {
        router.push("/admin/loans/list");
        router.refresh();
      }, 1200);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update loan."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-slate-600">
          <RefreshCw className="animate-spin" size={20} />
          Loading loan details...
        </div>
      </main>
    );
  }

  if (!loan) {
    return (
      <main className="min-h-screen bg-slate-100 p-6">
        <div className="mx-auto max-w-3xl rounded-xl bg-white p-6 shadow-sm">
          <p className="text-red-600">{error || "Loan not found."}</p>

          <Link
            href="/admin/loans/list"
            className="mt-5 inline-flex items-center gap-2 text-blue-700"
          >
            <ArrowLeft size={17} />
            Back to Loans
          </Link>
        </div>
      </main>
    );
  }

  const editable = loan.status === "ACTIVE";

  const totalAmount = Number(principal || 0) + Number(interest || 0);
  const totalPaid = Number(loan.total_paid || 0);

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-4xl">

        <Link
          href="/admin/loans/list"
          className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-700"
        >
          <ArrowLeft size={17} />
          Back to Loan List
        </Link>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">

          {/* Header */}
          <div className="border-b border-slate-200 p-6">
            <h1 className="text-2xl font-bold text-slate-900">
              Edit Loan
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Update borrower information and loan financial details.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                {loan.frequency}
              </span>

              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                {loan.status}
              </span>

              <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-purple-700">
                {loan.payment_count} recorded payments
              </span>
            </div>
          </div>

          <div className="p-6">

            {/* Payment summary */}
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Current loan total</p>
                <p className="mt-1 text-xl font-bold text-slate-900">
                  ₹{Number(loan.total_amount).toLocaleString("en-IN")}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Amount already paid</p>
                <p className="mt-1 text-xl font-bold text-green-700">
                  ₹{totalPaid.toLocaleString("en-IN")}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs text-slate-500">Current outstanding</p>
                <p className="mt-1 text-xl font-bold text-orange-700">
                  ₹{Math.max(0, Number(loan.total_amount) - totalPaid).toLocaleString("en-IN")}
                </p>
              </div>

            </div>

            {!editable && (
              <div className="mb-6 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-800">
                <AlertCircle className="mt-0.5 shrink-0" size={20} />

                <div>
                  <p className="font-semibold">
                    Financial editing is unavailable
                  </p>

                  <p className="mt-1 text-sm">
                    This loan is {loan.status.toLowerCase()}.
                    Completed or inactive loans cannot have their financial
                    terms changed or be automatically reopened.
                  </p>
                </div>
              </div>
            )}

            {error && (
              <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {success && (
              <div className="mb-5 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                <CheckCircle size={18} />
                {success}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-8">

              {/* Borrower information */}
              <section>
                <div className="mb-4 flex items-center gap-2 border-b border-slate-200 pb-3">
                  <User className="text-blue-700" size={21} />

                  <div>
                    <h2 className="font-bold text-slate-900">
                      Borrower Information
                    </h2>

                    <p className="text-xs text-slate-500">
                      These are profile-level details shared across this borrower's loans.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Borrower Name
                    </label>

                    <input
                      type="text"
                      required
                      maxLength={100}
                      disabled={!editable || saving}
                      value={borrowerName}
                      onChange={(e) => setBorrowerName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Phone Number
                    </label>

                    <input
                      type="tel"
                      required
                      maxLength={15}
                      disabled={!editable || saving}
                      value={borrowerPhone}
                      onChange={(e) => setBorrowerPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Identity Number
                    </label>

                    <input
                      type="text"
                      maxLength={100}
                      disabled={!editable || saving}
                      value={identityNumber}
                      onChange={(e) => setIdentityNumber(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Address
                    </label>

                    <textarea
                      rows={3}
                      maxLength={1000}
                      disabled={!editable || saving}
                      value={borrowerAddress}
                      onChange={(e) => setBorrowerAddress(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
                    />
                  </div>

                </div>
              </section>

              {/* Loan financial details */}
              <section>
                <div className="mb-4 flex items-center gap-2 border-b border-slate-200 pb-3">
                  <Wallet className="text-blue-700" size={21} />

                  <div>
                    <h2 className="font-bold text-slate-900">
                      Loan Financial Details
                    </h2>

                    <p className="text-xs text-slate-500">
                      Update the principal, interest and repayment schedule.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Principal Amount (₹)
                    </label>

                    <div className="relative">
                      <IndianRupee
                        size={17}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />

                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        disabled={!editable || saving}
                        value={principal}
                        onChange={(e) => setPrincipal(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 py-3 pl-10 pr-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Interest Amount (₹)
                    </label>

                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      disabled={!editable || saving}
                      value={interest}
                      onChange={(e) => setInterest(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Payment Frequency
                    </label>

                    <select
                      disabled={!editable || saving}
                      value={frequency}
                      onChange={(e) =>
                        setFrequency(e.target.value as "DAILY" | "WEEKLY")
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
                    >
                      <option value="DAILY">Daily</option>
                      <option value="WEEKLY">Weekly</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Number of Instalments
                    </label>

                    <input
                      type="number"
                      min="1"
                      max="1000"
                      step="1"
                      required
                      disabled={!editable || saving}
                      value={installmentCount}
                      onChange={(e) => setInstallmentCount(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Loan Start Date
                    </label>

                    <input
                      type="date"
                      required
                      disabled={!editable || saving}
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-3 outline-none focus:border-blue-500 disabled:bg-slate-100"
                    />
                  </div>

                </div>

                <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <p className="text-sm font-semibold text-blue-900">
                    Updated loan total
                  </p>

                  <p className="mt-1 text-2xl font-bold text-blue-800">
                    ₹{totalAmount.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                </div>
              </section>

              {/* Important information */}
              {editable && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  <div className="flex gap-2">
                    <AlertCircle className="mt-0.5 shrink-0" size={19} />

                    <div>
                      <p className="font-semibold">
                        Important before saving
                      </p>

                      <ul className="mt-2 list-disc space-y-1 pl-5">
                        <li>
                          Existing payment records and receipt numbers will be preserved.
                        </li>
                        <li>
                          Paid instalments and historical references will be preserved.
                        </li>
                        <li>
                          The new loan total cannot be lower than the amount already paid.
                        </li>
                        <li>
                          Reducing instalments may be rejected if protected instalments would be affected.
                        </li>
                        <li>
                          Pending reminders will be cancelled when borrower or schedule information changes.
                        </li>
                        <li>
                          Borrower profile changes affect all loans belonging to this borrower.
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Buttons */}
              <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                <button
                  type="submit"
                  disabled={!editable || saving}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <RefreshCw size={18} className="animate-spin" />
                  ) : (
                    <Save size={18} />
                  )}

                  {saving ? "Saving Changes..." : "Save Changes"}
                </button>

                <Link
                  href="/admin/loans/list"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 px-5 py-3 font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </Link>
              </div>

            </form>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function EditLoanPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center bg-slate-100">
          <p className="text-slate-600">Loading loan editor...</p>
        </main>
      }
    >
      <EditLoanContent />
    </Suspense>
  );
}
