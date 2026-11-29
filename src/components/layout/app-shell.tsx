import type { ReactNode } from "react";
import Link from "next/link";
import {
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  UtensilsCrossed,
} from "lucide-react";
import { LogoutButton } from "@/components/auth/logout-button";
import type { AuthenticatedUser } from "@/lib/auth/server";

interface AppShellProps {
  user: AuthenticatedUser;
  children: ReactNode;
}

const ROLE_LABELS: Record<AuthenticatedUser["role"], string> = {
  MANAGER: "Manager",
  WAITER: "Waiter",
};

export function AppShell({ user, children }: AppShellProps) {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-stone-50 dark:bg-stone-950">
      <header className="border-b border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 text-stone-900 dark:text-stone-50"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                <UtensilsCrossed className="h-5 w-5" />
              </span>
              <span className="text-base font-semibold tracking-tight">
                Restaurant Orders
              </span>
            </Link>

            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-1.5 sm:flex"
            >
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
              >
                <LayoutDashboard className="h-4 w-4" />
                <span>Dashboard</span>
              </Link>

              <span
                aria-disabled="true"
                className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-stone-400 dark:text-stone-500"
                title="Orders management is planned for a future phase"
              >
                <ClipboardList className="h-4 w-4" />
                <span>Orders</span>
                <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:bg-stone-800 dark:text-stone-400">
                  Soon
                </span>
              </span>

              <span
                aria-disabled="true"
                className="inline-flex cursor-not-allowed items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium text-stone-400 dark:text-stone-500"
                title="Menu management is planned for a future phase"
              >
                <BookOpen className="h-4 w-4" />
                <span>Menu</span>
                <span className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500 dark:bg-stone-800 dark:text-stone-400">
                  Soon
                </span>
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                {user.name}
              </p>
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
                {ROLE_LABELS[user.role]}
              </p>
            </div>
            <LogoutButton />
          </div>
        </div>

        <nav
          aria-label="Mobile navigation"
          className="flex items-center gap-2 border-t border-stone-200 px-4 py-2 sm:hidden dark:border-stone-800"
        >
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
          <span
            aria-disabled="true"
            className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-stone-400 dark:text-stone-500"
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>Orders (Soon)</span>
          </span>
          <span
            aria-disabled="true"
            className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-stone-400 dark:text-stone-500"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Menu (Soon)</span>
          </span>
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
