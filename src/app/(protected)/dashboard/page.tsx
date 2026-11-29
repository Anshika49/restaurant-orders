import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { Role } from "@/generated/prisma/enums";
import { getServerAuthContext } from "@/lib/auth/server";

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  MANAGER:
    "You are signed in as a Manager.",
  WAITER:
    "You are signed in as a Waiter.",
};


async function DashboardContent() {
  const authResult = await getServerAuthContext();

  if (authResult.status !== "authenticated") {
    return null;
  }

  const { user } = authResult;
  const roleLabel = user.role === Role.MANAGER ? "Manager" : "Waiter";

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Dashboard
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
              Welcome, {user.name}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-stone-600 dark:text-stone-400">
              {ROLE_DESCRIPTIONS[user.role]}
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{roleLabel}</span>
          </span>
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
          Loading dashboard...
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
