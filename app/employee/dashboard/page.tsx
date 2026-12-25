
import { Suspense } from "react";
import { connection } from "next/server";
import { requireRole } from "@/lib/auth";
import LogoutButton from "@/components/LogoutButton";

import {
  Wallet,
  CalendarCheck,
  IndianRupee,
  Users,
  ClipboardList,
} from "lucide-react";

async function EmployeeDashboardContent() {
  await connection();

  const user = await requireRole("EMPLOYEE");

  const stats = [
    {
      title: "Today's Collections",
      value: "₹0",
      icon: IndianRupee,
    },
    {
      title: "Assigned Borrowers",
      value: "0",
      icon: Users,
    },
    {
      title: "Pending Collections",
      value: "0",
      icon: Wallet,
    },
    {
      title: "Completed Collections",
      value: "0",
      icon: CalendarCheck,
    },
  ];

  const collectionItems = [
    {
      title: "My Borrowers",
      description: "View your assigned borrowers.",
    },
    {
      title: "Collect Payment",
      description: "Record daily or weekly loan payments.",
    },
    {
      title: "Collection History",
      description: "View your previous collections.",
    },
  ];

  return (
    <main className="min-h-screen bg-slate-100">

      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 bg-white px-6 py-5 shadow-sm">

        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Finance Management
          </h1>

          <p className="text-sm text-slate-500">
            Employee Dashboard
          </p>
        </div>

        {/* Employee Profile and Logout */}
        <div className="flex items-center gap-4">

          <div className="text-right">
            <p className="font-semibold text-slate-800">
              {user.name}
            </p>

            <p className="text-sm text-slate-500">
              Employee
            </p>
          </div>

          <LogoutButton />

        </div>
      </header>

      {/* Dashboard Content */}
      <section className="p-6">

        <h2 className="text-xl font-bold text-slate-900">
          Welcome, {user.name}
        </h2>

        <p className="mt-1 text-slate-500">
          Manage your daily borrower collections.
        </p>

        {/* Statistics */}
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">

          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <div
                key={stat.title}
                className="rounded-xl bg-white p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">

                  <p className="text-sm text-slate-500">
                    {stat.title}
                  </p>

                  <Icon className="h-6 w-6 text-blue-600" />

                </div>

                <p className="mt-4 text-3xl font-bold text-slate-900">
                  {stat.value}
                </p>
              </div>
            );
          })}

        </div>

        {/* Collection Management */}
        <div className="mt-8 rounded-xl bg-white p-6 shadow-sm">

          <h3 className="text-lg font-bold text-slate-900">
            Collection Management
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Manage your assigned borrowers and daily collections.
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

            {collectionItems.map((item) => (
              <div
                key={item.title}
                className="rounded-lg border border-slate-200 bg-white p-5 transition hover:border-blue-400 hover:shadow-sm"
              >

                <ClipboardList className="mb-3 h-6 w-6 text-blue-600" />

                <p className="font-semibold text-slate-800">
                  {item.title}
                </p>

                <p className="mt-2 text-sm text-slate-500">
                  {item.description}
                </p>

              </div>
            ))}

          </div>
        </div>

      </section>
    </main>
  );
}

export default function EmployeeDashboard() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <p className="text-slate-500">
            Loading Employee Dashboard...
          </p>
        </div>
      }
    >
      <EmployeeDashboardContent />
    </Suspense>
  );
}
