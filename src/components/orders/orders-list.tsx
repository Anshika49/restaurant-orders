"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ClipboardList,
  Plus,
  RefreshCw,
  RotateCcw,
  UserPlus,
} from "lucide-react";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { formatPaiseToInr } from "@/lib/currency";
import type {
  JoinableOrderSummaryDto,
  OrderSummaryDto,
} from "@/lib/orders/service";
import { Role } from "@/generated/prisma/enums";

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
  initialArchivedOrders?: OrderSummaryDto[];
  initialJoinableOrders?: JoinableOrderSummaryDto[];
}

type ActiveTab = "active" | "archived" | "joinable";

export function OrdersList({
  role,
  initialOrders,
  initialArchivedOrders = [],
  initialJoinableOrders = [],
}: OrdersListProps) {
  const router = useRouter();
  const isManager = role === Role.MANAGER;

  const [tab, setTab] = useState<ActiveTab>("active");
  const [orders, setOrders] = useState<OrderSummaryDto[]>(initialOrders);
  const [archivedOrders, setArchivedOrders] = useState<OrderSummaryDto[]>(
    initialArchivedOrders
  );
  const [joinableOrders, setJoinableOrders] = useState<
    JoinableOrderSummaryDto[]
  >(initialJoinableOrders);

  const [loading, setLoading] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const activeReq = fetch("/api/orders");
      const secondaryReq = isManager
        ? fetch("/api/orders?scope=archived")
        : fetch("/api/orders?scope=joinable");

      const [activeRes, secondaryRes] = await Promise.all([
        activeReq,
        secondaryReq,
      ]);

      if (!activeRes.ok) throw new Error("Failed to load orders.");
      const activeData = (await activeRes.json()) as {
        orders: OrderSummaryDto[];
      };
      setOrders(activeData.orders);

      if (secondaryRes.ok) {
        if (isManager) {
          const archivedData = (await secondaryRes.json()) as {
            orders: OrderSummaryDto[];
          };
          setArchivedOrders(archivedData.orders);
        } else {
          const joinableData = (await secondaryRes.json()) as {
            orders: JoinableOrderSummaryDto[];
          };
          setJoinableOrders(joinableData.orders);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }

  async function handleJoinOrder(orderId: string, tableNumber: number) {
    setBusyOrderId(orderId);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/collaborators`, {
        method: "POST",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to join order.");
        return;
      }
      setSuccessMessage(`Joined order for Table ${tableNumber}.`);
      await refresh();
      router.push(`/orders/${orderId}`);
    } catch {
      setError("Network error while joining order.");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleRestoreOrder(orderId: string, tableNumber: number) {
    setBusyOrderId(orderId);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/restore`, {
        method: "POST",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to restore order.");
        return;
      }
      setSuccessMessage(`Restored order for Table ${tableNumber}.`);
      await refresh();
    } catch {
      setError("Network error while restoring order.");
    } finally {
      setBusyOrderId(null);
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
                {isManager ? "All Orders" : "Waiter Orders"}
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

        {/* Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-stone-100 pt-4 dark:border-stone-800">
          <button
            type="button"
            onClick={() => setTab("active")}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === "active"
                ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-900/60"
                : "text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
            }`}
          >
            <span>{isManager ? "Active Orders" : "My Orders"}</span>
            <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
              {orders.length}
            </span>
          </button>

          {isManager ? (
            <button
              type="button"
              onClick={() => setTab("archived")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === "archived"
                  ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-900/60"
                  : "text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
              }`}
            >
              <Archive className="h-4 w-4" />
              <span>Archived</span>
              <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                {archivedOrders.length}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setTab("joinable")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === "joinable"
                  ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-900/60"
                  : "text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
              }`}
            >
              <UserPlus className="h-4 w-4" />
              <span>Joinable Orders</span>
              <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                {joinableOrders.length}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-900/60 dark:bg-green-950/40 dark:text-green-300"
        >
          {successMessage}
        </div>
      )}

      {/* Active Orders Tab */}
      {tab === "active" && (
        <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
          {orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
              <ClipboardList className="h-10 w-10 text-stone-300 dark:text-stone-600" />
              <p className="text-sm font-medium text-stone-500 dark:text-stone-400">
                No active orders yet.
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
                    {isManager && (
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
                      {isManager && (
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
      )}

      {/* Archived Orders Tab (Manager only) */}
      {isManager && tab === "archived" && (
        <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
          {archivedOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
              <Archive className="h-10 w-10 text-stone-300 dark:text-stone-600" />
              <p className="text-sm font-medium text-stone-500 dark:text-stone-400">
                No archived orders.
              </p>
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
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Waiter
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Total
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Archived
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {archivedOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="bg-stone-50/60 transition-colors hover:bg-stone-100/70 dark:bg-stone-950/30 dark:hover:bg-stone-800/40"
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/orders/${order.id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-stone-200 text-sm font-bold text-stone-700 dark:bg-stone-800 dark:text-stone-300"
                        >
                          {order.tableNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-mono text-xs text-stone-600 underline-offset-2 hover:underline dark:text-stone-400"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-stone-700 dark:text-stone-300">
                        {order.primaryWaiterName}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-stone-900 dark:text-stone-100">
                        {formatPaiseToInr(order.totalPaise)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-500 dark:text-stone-400">
                        {order.archivedAt ? formatIST(order.archivedAt) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleRestoreOrder(order.id, order.tableNumber)
                          }
                          disabled={busyOrderId === order.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {busyOrderId === order.id ? "Restoring…" : "Restore"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Joinable Orders Tab (Waiter only) */}
      {!isManager && tab === "joinable" && (
        <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
          {joinableOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
              <UserPlus className="h-10 w-10 text-stone-300 dark:text-stone-600" />
              <p className="text-sm font-medium text-stone-500 dark:text-stone-400">
                No other active orders available to join right now.
              </p>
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
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Primary Waiter
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Placed
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {joinableOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/60"
                    >
                      <td className="px-4 py-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-sm font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                          {order.tableNumber}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-stone-600 dark:text-stone-400">
                        {order.orderNumber}
                      </td>
                      <td className="px-4 py-3">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-stone-700 dark:text-stone-300">
                        {order.primaryWaiterName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-500 dark:text-stone-400">
                        {formatIST(order.placedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleJoinOrder(order.id, order.tableNumber)
                          }
                          disabled={busyOrderId === order.id}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {busyOrderId === order.id
                            ? "Joining…"
                            : "Join Order"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
