import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { DashboardAnalytics } from "@/components/dashboard/dashboard-analytics";
import { SlowOrderAlerts } from "@/components/dashboard/slow-order-alerts";
import { Role } from "@/generated/prisma/enums";
import { getServerAuthContext } from "@/lib/auth/server";
import {
  getDashboardAnalytics,
  listSlowOrderAlerts,
} from "@/lib/dashboard/service";
import { listOrders } from "@/lib/orders/service";

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  MANAGER:
    "Restaurant-wide analytics, waiter performance, and live slow-order alerts.",
  WAITER:
    "Your personal order metrics, served trends, and slow-order alerts.",
};

const formatCurrency = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100);

async function DashboardContent() {
  const authResult = await getServerAuthContext();

  if (authResult.status !== "authenticated") {
    return null;
  }

  const { user } = authResult;
  const roleLabel = user.role === Role.MANAGER ? "Manager" : "Waiter";

  const [analytics, initialAlerts, orders] = await Promise.all([
    getDashboardAnalytics(user.id, user.role),
    listSlowOrderAlerts(user.id, user.role),
    listOrders(user.id, user.role),
  ]);

  const recentOrders = orders.slice(0, 5);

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

      <SlowOrderAlerts initialAlerts={initialAlerts} />

      <DashboardAnalytics analytics={analytics} role={user.role} />

      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-50">
              Recent Orders
            </h2>
            <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
              Latest active orders you can access
            </p>
          </div>

          <Link
            href="/orders"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:text-amber-800 dark:text-amber-400"
          >
            View all orders
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <div className="rounded-lg border border-dashed border-stone-300 px-4 py-10 text-center dark:border-stone-700">
            <p className="text-sm font-medium text-stone-700 dark:text-stone-300">
              No orders yet
            </p>
            <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
              Orders you create will appear here.
            </p>
            <Link
              href="/orders"
              className="mt-4 inline-flex text-sm font-semibold text-amber-700 hover:underline dark:text-amber-400"
            >
              Go to Orders
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {recentOrders.map((order) => (
              <Link
                key={order.id}
                href={`/orders/${order.id}`}
                className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0 hover:bg-stone-50 dark:hover:bg-stone-800/50"
              >
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-stone-900 dark:text-stone-100">
                    Order #{order.orderNumber}
                  </p>
                  <p className="text-sm text-stone-500 dark:text-stone-400">
                    Table {order.tableNumber} · {order.primaryWaiterName}
                  </p>
                  <p className="text-xs text-stone-400">
                    {new Date(order.placedAt).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  <p className="font-semibold text-stone-900 dark:text-stone-100">
                    {formatCurrency(order.totalPaise)}
                  </p>
                  <p className="mt-1 text-xs font-medium text-stone-500 dark:text-stone-400">
                    {order.status.replaceAll("_", " ")}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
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
