
"use client";

import { useEffect, useState } from "react";
import {
  UserPlus,
  Search,
  Users,
  RefreshCw,
  Pencil,
  X,
  Save,
  MessageSquare,
  Mail,
} from "lucide-react";

interface Borrower {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  identity_number: string | null;
  email_consent: boolean;
  email_consent_updated_at: string | null;
  sms_consent: boolean;
  whatsapp_consent: boolean;
  voice_call_consent: boolean;
  consent_updated_at: string | null;
  created_at: string;
}

const emptyForm = {
  name: "",
  phone: "",
  email: "",
  address: "",
  identity_number: "",
  email_consent: false,
  sms_consent: false,
  whatsapp_consent: false,
  voice_call_consent: false,
};

async function readApiResponse(response: Response) {
  const responseText = await response.text();

  if (!responseText) {
    throw new Error(
      `Server returned an empty response. HTTP status: ${response.status}`
    );
  }

  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error(
      `Server returned invalid JSON. HTTP status: ${response.status}. Check the VS Code terminal.`
    );
  }
}

function ConsentStatus({ enabled }: { enabled: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
        enabled
          ? "bg-green-100 text-green-700"
          : "bg-slate-100 text-slate-500"
      }`}
    >
      {enabled ? "Consented" : "Not consented"}
    </span>
  );
}

export default function BorrowersPage() {
  const [borrowers, setBorrowers] = useState<Borrower[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  async function fetchBorrowers(searchText = "") {
    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `/api/borrowers?search=${encodeURIComponent(searchText)}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(data.message || "Unable to load borrowers.");
      }

      setBorrowers(data.borrowers || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load borrowers."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchBorrowers();
  }, []);

  function handleEdit(borrower: Borrower) {
    setEditingId(borrower.id);

    setForm({
      name: borrower.name,
      phone: borrower.phone,
      email: borrower.email || "",
      address: borrower.address || "",
      identity_number: borrower.identity_number || "",
      email_consent: borrower.email_consent ?? false,
      sms_consent: borrower.sms_consent ?? false,
      whatsapp_consent: borrower.whatsapp_consent ?? false,
      voice_call_consent: borrower.voice_call_consent ?? false,
    });

    setMessage("");
    setError("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  function handleCancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setError("");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (saving) return;

    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/borrowers", {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...form,
          email: form.email.trim(),
          ...(editingId ? { id: editingId } : {}),
        }),
      });

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(data.message || "Unable to save borrower.");
      }

      setMessage(
        editingId
          ? "Borrower updated successfully!"
          : "Borrower registered successfully!"
      );

      setEditingId(null);
      setForm(emptyForm);

      await fetchBorrowers(search);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSearch(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await fetchBorrowers(search);
  }

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-8">

        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">
              Borrower Management
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Register and manage your borrowers.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-white px-4 py-3 shadow-sm">
            <Users className="text-blue-600" size={22} />
            <div>
              <p className="text-xs text-slate-500">Total Borrowers</p>
              <p className="text-xl font-bold text-slate-900">
                {borrowers.length}
              </p>
            </div>
          </div>
        </div>

        {/* Messages */}
        {message && (
          <div className="rounded-lg bg-green-100 p-3 text-green-800">
            {message}
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-red-100 p-3 text-red-700">
            {error}
          </div>
        )}

        {/* Registration and Edit Form */}
        <section className="rounded-2xl bg-white p-5 shadow-sm md:p-7">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-blue-100 p-3">
              {editingId ? (
                <Pencil className="text-blue-700" />
              ) : (
                <UserPlus className="text-blue-700" />
              )}
            </div>

            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                {editingId
                  ? "Edit Borrower Details"
                  : "Register New Borrower"}
              </h2>
              <p className="text-sm text-slate-500">
                {editingId
                  ? "Update the selected borrower's information."
                  : "Enter the borrower's details below."}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">

            {/* Basic Details */}
            <div className="grid gap-5 md:grid-cols-2">

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Full Name *
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={100}
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                  placeholder="Enter full name"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Mobile Number *
                </label>
                <input
                  required
                  minLength={10}
                  maxLength={15}
                  value={form.phone}
                  onChange={(e) =>
                    setForm({ ...form, phone: e.target.value })
                  }
                  placeholder="Enter mobile number"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
                />
              </div>

              {/* Email Address */}
              <div>
                <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
                  <Mail size={16} />
                  Email Address
                </label>
                <input
                  type="email"
                  maxLength={254}
                  value={form.email}
                  onChange={(e) =>
                    setForm({ ...form, email: e.target.value })
                  }
                  placeholder="example@gmail.com"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Identity Number
                </label>
                <input
                  maxLength={50}
                  value={form.identity_number}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      identity_number: e.target.value,
                    })
                  }
                  placeholder="Optional identity reference"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Address
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={form.address}
                  onChange={(e) =>
                    setForm({ ...form, address: e.target.value })
                  }
                  placeholder="Enter residential address"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {/* Notification Consent */}
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
              <div className="mb-2 flex items-center gap-2">
                <MessageSquare className="text-blue-700" size={20} />
                <h3 className="font-semibold text-slate-900">
                  Reminder Preferences
                </h3>
              </div>

              <p className="mb-4 text-sm text-slate-600">
                Select a channel only after the borrower has explicitly
                agreed to receive payment reminders through it.
              </p>

              <div className="grid gap-4 md:grid-cols-2">

                {/* Email Consent */}
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-blue-200 bg-white p-4">
                  <input
                    type="checkbox"
                    checked={form.email_consent}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        email_consent: e.target.checked,
                      })
                    }
                    className="mt-1 h-4 w-4 accent-blue-600"
                  />
                  <span>
                    <span className="flex items-center gap-2 font-medium text-slate-800">
                      <Mail size={16} />
                      Email Reminders
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      Receive automatic payment reminders by email.
                    </span>
                  </span>
                </label>

                {/* SMS Consent */}
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-4">
                  <input
                    type="checkbox"
                    checked={form.sms_consent}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        sms_consent: e.target.checked,
                      })
                    }
                    className="mt-1 h-4 w-4 accent-blue-600"
                  />
                  <span>
                    <span className="block font-medium text-slate-800">
                      SMS Reminders
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      Receive payment reminders through SMS.
                    </span>
                  </span>
                </label>

                {/* WhatsApp Consent */}
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-4">
                  <input
                    type="checkbox"
                    checked={form.whatsapp_consent}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        whatsapp_consent: e.target.checked,
                      })
                    }
                    className="mt-1 h-4 w-4 accent-blue-600"
                  />
                  <span>
                    <span className="block font-medium text-slate-800">
                      WhatsApp Reminders
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      Receive payment reminders through WhatsApp.
                    </span>
                  </span>
                </label>

                {/* Voice Call Consent */}
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-4">
                  <input
                    type="checkbox"
                    checked={form.voice_call_consent}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        voice_call_consent: e.target.checked,
                      })
                    }
                    className="mt-1 h-4 w-4 accent-blue-600"
                  />
                  <span>
                    <span className="block font-medium text-slate-800">
                      Voice Call Reminders
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      Receive automated payment reminder calls.
                    </span>
                  </span>
                </label>
              </div>

              <p className="mt-4 text-xs text-slate-500">
                Important: Do not enable a channel without the borrower's
                permission. Keep a record of consent and its source.
              </p>
            </div>

            {/* Form Buttons */}
            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {editingId ? <Save size={18} /> : <UserPlus size={18} />}
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Borrower"
                    : "Register Borrower"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  disabled={saving}
                  className="flex items-center gap-2 rounded-lg border border-slate-300 px-6 py-3 font-medium text-slate-700 hover:bg-slate-100"
                >
                  <X size={18} />
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Borrower List */}
        <section className="rounded-2xl bg-white p-5 shadow-sm md:p-7">
          <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">
                Registered Borrowers
              </h2>
              <p className="text-sm text-slate-500">
                View borrower details and reminder preferences.
              </p>
            </div>

            <button
              type="button"
              onClick={() => fetchBorrowers(search)}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} />
              Refresh
            </button>
          </div>

          {/* Search */}
          <form
            onSubmit={handleSearch}
            className="mb-6 flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search
                className="absolute left-3 top-3.5 text-slate-400"
                size={18}
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, mobile or email"
                className="w-full rounded-lg border border-slate-300 py-3 pl-10 pr-4 outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-6 py-3 text-white hover:bg-slate-800"
            >
              Search
            </button>
          </form>

          {/* Table */}
          {loading ? (
            <p className="py-8 text-center text-slate-500">
              Loading borrowers...
            </p>
          ) : borrowers.length === 0 ? (
            <div className="py-12 text-center">
              <Users className="mx-auto mb-3 text-slate-300" size={40} />
              <p className="font-medium text-slate-700">
                No borrowers found.
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Register your first borrower above.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1250px] text-left">
                <thead>
                  <tr className="border-b bg-slate-50 text-sm text-slate-600">
                    <th className="p-3">Name</th>
                    <th className="p-3">Mobile Number</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">Address</th>
                    <th className="p-3">Email</th>
                    <th className="p-3">SMS</th>
                    <th className="p-3">WhatsApp</th>
                    <th className="p-3">Voice Calls</th>
                    <th className="p-3">Registered On</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {borrowers.map((borrower) => (
                    <tr
                      key={borrower.id}
                      className="border-b text-sm hover:bg-slate-50"
                    >
                      <td className="p-3 font-medium text-slate-900">
                        {borrower.name}
                      </td>
                      <td className="p-3 text-slate-700">
                        {borrower.phone}
                      </td>
                      <td className="p-3 text-slate-700">
                        {borrower.email || "—"}
                      </td>
                      <td className="p-3 text-slate-600">
                        {borrower.address || "—"}
                      </td>
                      <td className="p-3">
                        <ConsentStatus enabled={borrower.email_consent} />
                      </td>
                      <td className="p-3">
                        <ConsentStatus enabled={borrower.sms_consent} />
                      </td>
                      <td className="p-3">
                        <ConsentStatus enabled={borrower.whatsapp_consent} />
                      </td>
                      <td className="p-3">
                        <ConsentStatus enabled={borrower.voice_call_consent} />
                      </td>
                      <td className="p-3 text-slate-600">
                        {new Date(
                          borrower.created_at
                        ).toLocaleDateString("en-IN")}
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => handleEdit(borrower)}
                          className="inline-flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 font-medium text-blue-700 hover:bg-blue-100"
                        >
                          <Pencil size={15} />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
