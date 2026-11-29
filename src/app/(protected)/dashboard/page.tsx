import { Suspense } from "react";
import { BookOpen, ClipboardList, ShieldCheck, UserCheck } from "lucide-react";
import { getServerAuthContext } from "@/lib/auth/server";

async function DashboardContent() {
  const authResult = await getServerAuthContext();

  if (authResult.status !== "authenticated") {
    return null;
  }

  const { user } = authResult;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Staff Portal
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
              Welcome, {user.name}
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400">
              Your session and staff profile have been verified on the server.
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Role: {user.role}</span>
          </span>
        </div>

        <dl className="mt-6 grid gap-4 border-t border-stone-200 pt-5 sm:grid-cols-3 dark:border-stone-800">
          <div className="rounded-xl bg-stone-50 p-4 dark:bg-stone-950">
            <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Staff Name
            </dt>
            <dd className="mt-1 text-sm font-semibold text-stone-900 dark:text-stone-100">
              {user.name}
            </dd>
          </div>

          <div className="rounded-xl bg-stone-50 p-4 dark:bg-stone-950">
            <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Email
            </dt>
            <dd className="mt-1 truncate text-sm font-semibold text-stone-900 dark:text-stone-100">
              {user.email}
            </dd>
          </div>

          <div className="rounded-xl bg-stone-50 p-4 dark:bg-stone-950">
            <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Verified Role
            </dt>
            <dd className="mt-1 text-sm font-semibold text-stone-900 dark:text-stone-100">
              {user.role}
            </dd>
          </div>
        </dl>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
          <div className="flex items-center gap-2.5 text-stone-900 dark:text-stone-100">
            <UserCheck className="h-5 w-5 text-amber-700 dark:text-amber-400" />
            <h2 className="text-base font-semibold">Dashboard</h2>
          </div>
          <p className="mt-2 text-sm text-stone-600 dark:text-stone-400">
            Authentication and protected routing are active. Shift summaries and
            operational metrics will be added in later phases.
          </p>
        </div>

        <div className="rounded-2xl border border-dashed border-stone-300 bg-white/70 p-5 dark:border-stone-800 dark:bg-stone-900/50">
          <div className="flex items-center gap-2.5 text-stone-700 dark:text-stone-300">
            <ClipboardList className="h-5 w-5 text-stone-400" />
            <h2 className="text-base font-semibold">Orders</h2>
          </div>
          <p className="mt-2 text-sm text-stone-500 dark:text-stone-400">
            Placeholder module. Table order creation, collaboration, and line
            tracking will be built in upcoming phases.
          </p>
        </div>

        <div className="rounded-2xl border border-dashed border-stone-300 bg-white/70 p-5 dark:border-stone-800 dark:bg-stone-900/50">
          <div className="flex items-center gap-2.5 text-stone-700 dark:text-stone-300">
            <BookOpen className="h-5 w-5 text-stone-400" />
            <h2 className="text-base font-semibold">Menu</h2>
          </div>
          <p className="mt-2 text-sm text-stone-500 dark:text-stone-400">
            Placeholder module. Menu item management and availability controls
            will be built in upcoming phases.
          </p>
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
          Loading dashboard...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
