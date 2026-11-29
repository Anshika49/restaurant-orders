"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  Menu,
  UtensilsCrossed,
  X,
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

const NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
  },
  {
    href: "/orders",
    label: "Orders",
    icon: ClipboardList,
  },
  {
    href: "/menu",
    label: "Menu",
    icon: BookOpen,
  },
] as const;

function isRouteActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

interface SidebarNavListProps {
  pathname: string;
  onNavigate?: () => void;
}

function SidebarNavList({ pathname, onNavigate }: SidebarNavListProps) {
  return (
    <ul className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = isRouteActive(pathname, item.href);

        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-900/60"
                  : "text-stone-600 hover:bg-stone-100 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-stone-800/80 dark:hover:text-stone-100"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  active
                    ? "text-amber-700 dark:text-amber-300"
                    : "text-stone-400 dark:text-stone-500"
                }`}
              />
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const roleLabel = ROLE_LABELS[user.role];

  return (
    <div className="flex min-h-screen flex-1 bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
      {/* Desktop Sidebar */}
      <aside className="hidden md:fixed md:inset-y-0 md:left-0 md:z-30 md:flex md:w-64 md:flex-col md:border-r md:border-stone-200 md:bg-white dark:md:border-stone-800 dark:md:bg-stone-900">
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-stone-200 px-5 dark:border-stone-800">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            <UtensilsCrossed className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-stone-900 dark:text-stone-50">
              Restaurant Orders
            </p>
            <p className="truncate text-xs text-stone-500 dark:text-stone-400">
              Operations Portal
            </p>
          </div>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 overflow-y-auto px-3 py-4"
        >
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
            {roleLabel} Workspace
          </p>
          <SidebarNavList pathname={pathname} />
        </nav>
      </aside>

   
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div
            className="fixed inset-0 bg-stone-950/40"
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            aria-label="Mobile navigation drawer"
            className="relative z-50 flex h-full w-72 max-w-[85vw] flex-col border-r border-stone-200 bg-white shadow-lg dark:border-stone-800 dark:bg-stone-900"
          >
            <div className="flex h-16 items-center justify-between border-b border-stone-200 px-4 dark:border-stone-800">
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  <UtensilsCrossed className="h-4 w-4" />
                </span>
                <span className="text-sm font-semibold text-stone-900 dark:text-stone-50">
                  Restaurant Orders
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav
              aria-label="Mobile navigation"
              className="flex-1 overflow-y-auto px-3 py-4"
            >
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                {roleLabel} Workspace
              </p>
              <SidebarNavList
                pathname={pathname}
                onNavigate={() => setMobileMenuOpen(false)}
              />
            </nav>

            <div className="border-t border-stone-200 p-4 dark:border-stone-800">
              <p className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">
                {user.name}
              </p>
              <p className="mt-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                {roleLabel}
              </p>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col md:pl-64">
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 sm:px-6 dark:border-stone-800 dark:bg-stone-900">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 focus:ring-2 focus:ring-amber-600/30 focus:outline-none md:hidden dark:border-stone-700 dark:text-stone-200 dark:hover:bg-stone-800"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-800 md:hidden dark:bg-amber-950 dark:text-amber-300">
                <UtensilsCrossed className="h-4 w-4" />
              </span>
              <span className="truncate text-sm font-semibold tracking-tight text-stone-900 sm:text-base dark:text-stone-50">
                Restaurant Orders
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <div className="flex min-w-0 items-center gap-2 text-right">
              <span className="hidden max-w-[160px] truncate text-sm font-medium text-stone-800 sm:inline dark:text-stone-100">
                {user.name}
              </span>
              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-200">
                {roleLabel}
              </span>
            </div>
            <LogoutButton />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
