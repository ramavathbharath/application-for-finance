
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  RefreshCw,
  Search,
  Clock,
  CheckCircle,
  XCircle,
  MessageSquare,
  Phone,
  CalendarDays,
  AlertCircle,
  Ban,
} from "lucide-react";

interface Notification {
  id: string;
  borrower_id: string;
  borrower_name: string;
  borrower_phone: string;
  installment_id: string | null;
  installment_number: number | null;
  due_date: string | null;
  channel: string;
  reminder_type: string | null;
  message: string;
  status: string;
  scheduled_at: string | null;
  sent_at: string | null;
  attempt_count: number;
  error_message: string | null;
  created_at: string;
}

interface Summary {
  total: number;
  pending: number;
  sent: number;
  failed: number;
  test_only: number;
  cancelled: number;
}

const emptySummary: Summary = {
  total: 0,
  pending: 0,
  sent: 0,
  failed: 0,
  test_only: 0,
  cancelled: 0,
};

function formatDate(value: string | null) {
  if (!value) return "Not scheduled";

  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusStyle(status: string) {
  switch (status) {
    case "PENDING":
      return "bg-amber-100 text-amber-700";
    case "SENT":
      return "bg-green-100 text-green-700";
    case "FAILED":
      return "bg-red-100 text-red-700";
    case "TEST_ONLY":
      return "bg-gray-100 text-gray-700";
    case "CANCELLED":
      return "bg-slate-200 text-slate-700";
    default:
      return "bg-blue-100 text-blue-700";
  }
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [channelFilter, setChannelFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await fetch("/api/notifications", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load notifications."
        );
      }

      setNotifications(data.notifications || []);
      setSummary({
        ...emptySummary,
        ...(data.summary || {}),
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter((notification) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        (notification.borrower_name || "")
          .toLowerCase()
          .includes(searchText) ||
        (notification.borrower_phone || "").includes(searchText);

      const matchesStatus =
        statusFilter === "ALL" ||
        notification.status === statusFilter;

      const matchesChannel =
        channelFilter === "ALL" ||
        notification.channel === channelFilter;

      return (
        matchesSearch &&
        matchesStatus &&
        matchesChannel
      );
    });
  }, [notifications, search, statusFilter, channelFilter]);

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-100 p-3">
              <Bell className="h-7 w-7 text-blue-700" />
            </div>

            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Notification Queue
              </h1>
              <p className="text-sm text-slate-500">
                Monitor borrower payment reminders
              </p>
            </div>
          </div>

          <button
            onClick={fetchNotifications}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>

        {/* Information */}
        <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />

          <div>
            <p className="font-semibold text-blue-900">
              Reminder monitoring only
            </p>
            <p className="mt-1 text-sm text-blue-800">
              This page displays notification records. It does not
              send SMS, WhatsApp messages, or automated calls.
            </p>
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          <SummaryCard
            title="Total"
            value={summary.total}
            icon={<Bell className="h-5 w-5" />}
            color="blue"
          />

          <SummaryCard
            title="Pending"
            value={summary.pending}
            icon={<Clock className="h-5 w-5" />}
            color="amber"
          />

          <SummaryCard
            title="Sent"
            value={summary.sent}
            icon={<CheckCircle className="h-5 w-5" />}
            color="green"
          />

          <SummaryCard
            title="Failed"
            value={summary.failed}
            icon={<XCircle className="h-5 w-5" />}
            color="red"
          />

          <SummaryCard
            title="Test Only"
            value={summary.test_only}
            icon={<AlertCircle className="h-5 w-5" />}
            color="gray"
          />

          <SummaryCard
            title="Cancelled"
            value={summary.cancelled}
            icon={<Ban className="h-5 w-5" />}
            color="gray"
          />
        </div>

        {/* Filters */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Search borrower
              </label>

              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />

                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name or phone number"
                  className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Filter by status
              </label>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value="ALL">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="SENT">Sent</option>
                <option value="FAILED">Failed</option>
                <option value="TEST_ONLY">Test Only</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Filter by channel
              </label>

              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value="ALL">All channels</option>
                <option value="SMS">SMS</option>
                <option value="WHATSAPP">WhatsApp</option>
                <option value="VOICE_CALL">Voice Call</option>
              </select>
            </div>

          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Notification table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-5">
            <h2 className="font-bold text-slate-900">
              Notification Records
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Showing {filteredNotifications.length} of{" "}
              {notifications.length} records
            </p>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-500">
              Loading notifications...
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="p-12 text-center">
              <Bell className="mx-auto h-10 w-10 text-slate-300" />

              <p className="mt-3 font-semibold text-slate-700">
                No notifications found
              </p>

              <p className="mt-1 text-sm text-slate-500">
                Reminder records will appear here when they are queued.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Borrower</th>
                    <th className="px-5 py-4">Channel</th>
                    <th className="px-5 py-4">Reminder</th>
                    <th className="px-5 py-4">Scheduled</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Attempts</th>
                    <th className="px-5 py-4">Message</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredNotifications.map((notification) => (
                    <tr
                      key={notification.id}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-900">
                          {notification.borrower_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {notification.borrower_phone}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Instalment #{notification.installment_number ?? "-"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          {notification.channel === "SMS" ? (
                            <MessageSquare className="h-4 w-4 text-blue-600" />
                          ) : notification.channel === "VOICE_CALL" ? (
                            <Phone className="h-4 w-4 text-purple-600" />
                          ) : (
                            <MessageSquare className="h-4 w-4 text-green-600" />
                          )}

                          <span className="font-medium">
                            {notification.channel}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="text-xs font-medium text-slate-700">
                          {notification.reminder_type?.replaceAll("_", " ") ?? "-"}
                        </span>
                        <p className="mt-1 text-xs text-slate-500">
                          Due: {notification.due_date ?? "-"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 text-slate-600">
                          <CalendarDays className="h-4 w-4" />
                          <span className="whitespace-nowrap">
                            {formatDate(notification.scheduled_at)}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(notification.status)}`}
                        >
                          {notification.status}
                        </span>

                        {notification.error_message && (
                          <p className="mt-2 max-w-40 text-xs text-red-600">
                            {notification.error_message}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4 text-slate-700">
                        {notification.attempt_count}
                      </td>

                      <td className="min-w-64 max-w-80 px-5 py-4">
                        <p className="line-clamp-3 text-xs leading-5 text-slate-600">
                          {notification.message}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  icon,
  color,
}: {
  title: string;
  value: number;
  icon: React.ReactNode;
  color: string;
}) {
  const colors: Record<string, string> = {
    blue: "bg-blue-50 text-blue-700",
    amber: "bg-amber-50 text-amber-700",
    green: "bg-green-50 text-green-700",
    red: "bg-red-50 text-red-700",
    gray: "bg-gray-100 text-gray-700",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div
        className={`mb-3 flex h-10 w-10 items-center justify-center rounded-lg ${colors[color]}`}
      >
        {icon}
      </div>

      <p className="text-sm text-slate-500">{title}</p>

      <p className="mt-1 text-2xl font-bold text-slate-900">
        {value}
      </p>
    </div>
  );
}
