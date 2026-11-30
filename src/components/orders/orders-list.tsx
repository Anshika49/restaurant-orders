"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardList, RefreshCw, Plus } from "lucide-react";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { formatPaiseToInr } from "@/lib/currency";
import type { OrderSummaryDto } from "@/lib/orders/service";
import type { Role } from "@/generated/prisma/enums";

const IST_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

function formatIST(iso: string): string {
  return IST_FORMATTER.format(new Date(iso));
}

interface OrdersListProps {
  role: Role;
  initialOrders: OrderSummaryDto[];
}

export function OrdersList({ role, initialOrders }: OrdersListProps) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderSummaryDto[]>(initialOrders);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/orders");
      if (!res.ok) throw new Error("Failed to load orders.");
      const data = (await res.json()) as { orders: OrderSummaryDto[] };
      setOrders(data.orders);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              <ClipboardList className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                {role === "MANAGER" ? "All Orders" : "My Orders"}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
                Orders
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={refresh}
              disabled={loading}
              aria-label="Refresh orders"
              className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs transition-colors hover:bg-stone-100 hover:text-stone-900 disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
            <Link
              href="/orders/new"
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-amber-700 focus:ring-2 focus:ring-amber-600/30 focus:outline-none"
            >
              <Plus className="h-4 w-4" />
              <span>New Order</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Table */}
      <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
        {orders.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <ClipboardList className="h-10 w-10 text-stone-300 dark:text-stone-600" />
            <p className="text-sm font-medium text-stone-500 dark:text-stone-400">
              No orders yet.
            </p>
            <Link
              href="/orders/new"
              className="mt-1 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
            >
              <Plus className="h-4 w-4" />
              Create your first order
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800">
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Table
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Order #
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Status
                  </th>
                  {role === "MANAGER" && (
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Waiter
                    </th>
                  )}
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Items
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Total
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Placed
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => router.push(`/orders/${order.id}`)}
                    className="cursor-pointer transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/60"
                  >
                    <td className="px-4 py-3">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-sm font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                        {order.tableNumber}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs text-stone-600 dark:text-stone-400">
                        {order.orderNumber}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    {role === "MANAGER" && (
                      <td className="px-4 py-3 text-stone-700 dark:text-stone-300">
                        {order.primaryWaiterName}
                      </td>
                    )}
                    <td className="px-4 py-3 text-stone-600 dark:text-stone-400">
                      {order.lineCount}{" "}
                      {order.lineCount === 1 ? "item" : "items"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-stone-900 dark:text-stone-100">
                      {formatPaiseToInr(order.totalPaise)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-500 dark:text-stone-400">
                      {formatIST(order.placedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
