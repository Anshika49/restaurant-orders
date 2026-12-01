"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  ClipboardList,
  History,
  LogOut,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  UserMinus,
  Users,
} from "lucide-react";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { AddLineDialog } from "@/components/orders/add-line-dialog";
import { VoidLineDialog } from "@/components/orders/void-line-dialog";
import { UpdateQuantityDialog } from "@/components/orders/update-quantity-dialog";
import { CancelOrderDialog } from "@/components/orders/cancel-order-dialog";
import { ConfirmOrderActionDialog } from "@/components/orders/confirm-order-action-dialog";
import { formatPaiseToInr } from "@/lib/currency";
import {
  isOrderEditable,
  canUserAccessOrder,
  calculateOrderTotal,
  getAllowedNextStatuses,
} from "@/lib/orders/helpers";
import type {
  OrderDto,
  OrderEventDto,
  OrderLineDto,
} from "@/lib/orders/service";
import type { MenuItemDto } from "@/lib/menu/service";
import {
  OrderLineStatus,
  OrderEventType,
  OrderStatus,
  Role,
} from "@/generated/prisma/enums";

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

const NEXT_STEP_LABELS: Partial<Record<OrderStatus, string>> = {
  [OrderStatus.ACCEPTED]: "Accept Order",
  [OrderStatus.PREPARING]: "Start Preparing",
  [OrderStatus.READY]: "Mark Ready",
  [OrderStatus.SERVED]: "Mark Served",
};

const ROLE_LABELS: Record<Role, string> = {
  [Role.MANAGER]: "Manager",
  [Role.WAITER]: "Waiter",
};

function describeEvent(event: OrderEventDto): {
  title: string;
  detail: string | null;
} {
  const d =
    event.details && typeof event.details === "object"
      ? (event.details as Record<string, unknown>)
      : null;

  switch (event.eventType) {
    case OrderEventType.ORDER_CREATED:
      return {
        title: "Order created",
        detail:
          typeof d?.tableNumber === "number"
            ? `Table ${d.tableNumber}`
            : null,
      };
    case OrderEventType.LINE_ADDED: {
      if (d?.note === "quantity_updated") {
        return {
          title: "Item quantity updated",
          detail: `${String(d.itemName ?? "Item")}: ${String(d.previousQuantity ?? "")} → ${String(d.newQuantity ?? "")}`,
        };
      }
      return {
        title: "Item added",
        detail: d?.itemName
          ? `${String(d.itemName)} × ${String(d.quantity ?? 1)}`
          : null,
      };
    }
    case OrderEventType.LINE_VOIDED:
      return {
        title: "Item voided",
        detail: d?.itemName
          ? `${String(d.itemName)} (×${String(d.quantity ?? 1)})${d.voidReason ? ` — Reason: ${String(d.voidReason)}` : ""}`
          : null,
      };
    case OrderEventType.STATUS_CHANGED: {
      const prev = d?.previousStatus ? String(d.previousStatus) : "";
      const next = d?.newStatus ? String(d.newStatus) : "";
      const transition = prev && next ? `${prev} → ${next}` : null;
      const reason = d?.reason ? `Reason: ${String(d.reason)}` : null;
      const isCancelled = next === OrderStatus.CANCELLED;
      return {
        title: isCancelled ? "Order cancelled" : "Status updated",
        detail: [transition, reason].filter(Boolean).join(" • ") || null,
      };
    }
    case OrderEventType.ORDER_SERVED: {
      const prev = d?.previousStatus ? String(d.previousStatus) : "";
      return {
        title: "Order served",
        detail: prev ? `${prev} → SERVED` : "Marked as SERVED",
      };
    }
    case OrderEventType.COLLABORATOR_ADDED:
      return {
        title: "Collaborator joined",
        detail: d?.collaboratorName
          ? `${String(d.collaboratorName)} joined the order`
          : null,
      };
    case OrderEventType.COLLABORATOR_REMOVED:
      return {
        title: "Collaborator removed",
        detail: d?.collaboratorName
          ? `${String(d.collaboratorName)} left or was removed`
          : null,
      };
    case OrderEventType.ORDER_ARCHIVED:
      return {
        title: "Order archived",
        detail: d?.status ? `Status at archive: ${String(d.status)}` : null,
      };
    case OrderEventType.ORDER_RESTORED:
      return {
        title: "Order restored",
        detail: d?.status ? `Restored at status: ${String(d.status)}` : null,
      };
    case OrderEventType.ALERT_ACKNOWLEDGED:
      return {
        title: "Alert acknowledged",
        detail: null,
      };
    default:
      return {
        title: event.eventType,
        detail: null,
      };
  }
}

interface OrderDetailProps {
  initialOrder: OrderDto;
  role: Role;
  userId: string;
  orderableItems: MenuItemDto[];
}

export function OrderDetail({
  initialOrder,
  role,
  userId,
  orderableItems,
}: OrderDetailProps) {
  const router = useRouter();
  const [order, setOrder] = useState<OrderDto>(initialOrder);
  const [addLineOpen, setAddLineOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<OrderLineDto | null>(null);
  const [qtyTarget, setQtyTarget] = useState<OrderLineDto | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    kind: "serve" | "archive" | "restore" | "remove_collaborator";
    targetUserId?: string;
    targetName?: string;
  } | null>(null);

  const [busyAction, setBusyAction] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const isArchived = order.archivedAt !== null;
  const isManager = role === Role.MANAGER;
  const hasAccess = canUserAccessOrder(order, userId, role);

  const editable =
    !isArchived && isOrderEditable(order.status) && hasAccess;

  const allowedNext = isArchived ? [] : getAllowedNextStatuses(order.status);
  const forwardStatus = allowedNext.find((s) => s !== OrderStatus.CANCELLED);
  const canCancel = !isArchived && allowedNext.includes(OrderStatus.CANCELLED);

  const existingMenuItemIds = new Set(
    order.lines
      .filter((l) => l.status === OrderLineStatus.ACTIVE)
      .map((l) => l.menuItemId)
  );

  const activeTotalPaise = calculateOrderTotal(order.lines);

  async function handleStatusTransition(nextStatus: OrderStatus) {
    setBusyAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as
        | { order: OrderDto }
        | { error: string };
      if (!res.ok) {
        setActionError(
          "error" in data ? data.error : "Failed to update order status."
        );
        return;
      }
      if ("order" in data) {
        setOrder(data.order);
        setActionSuccess(`Order status updated to ${nextStatus}.`);
      }
    } catch {
      setActionError("Network error while updating status.");
    } finally {
      setBusyAction(false);
      setConfirmState(null);
    }
  }

  async function handleArchive() {
    setBusyAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/archive`, {
        method: "POST",
      });
      const data = (await res.json()) as
        | { order: OrderDto }
        | { error: string };
      if (!res.ok) {
        setActionError(
          "error" in data ? data.error : "Failed to archive order."
        );
        return;
      }
      if ("order" in data) {
        setOrder(data.order);
        setActionSuccess("Order archived and marked read-only.");
      }
    } catch {
      setActionError("Network error while archiving order.");
    } finally {
      setBusyAction(false);
      setConfirmState(null);
    }
  }

  async function handleRestore() {
    setBusyAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/orders/${order.id}/restore`, {
        method: "POST",
      });
      const data = (await res.json()) as
        | { order: OrderDto }
        | { error: string };
      if (!res.ok) {
        setActionError(
          "error" in data ? data.error : "Failed to restore order."
        );
        return;
      }
      if ("order" in data) {
        setOrder(data.order);
        setActionSuccess("Order restored.");
      }
    } catch {
      setActionError("Network error while restoring order.");
    } finally {
      setBusyAction(false);
      setConfirmState(null);
    }
  }

  async function handleRemoveCollaborator(targetUserId: string) {
    setBusyAction(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(
        `/api/orders/${order.id}/collaborators/${targetUserId}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as
        | { order: OrderDto }
        | { error: string };
      if (!res.ok) {
        setActionError(
          "error" in data ? data.error : "Failed to remove collaborator."
        );
        return;
      }
      if ("order" in data) {
        if (targetUserId === userId && !isManager) {
          router.push("/orders");
          return;
        }
        setOrder(data.order);
        setActionSuccess("Collaborator removed.");
      }
    } catch {
      setActionError("Network error while removing collaborator.");
    } finally {
      setBusyAction(false);
      setConfirmState(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Archived Banner */}
      {isArchived && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <div className="flex items-center gap-3">
            <Archive className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
            <div>
              <p className="font-semibold">Archived Order (Read-Only)</p>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Archived on {formatIST(order.archivedAt!)}. Line edits, status
                updates, cancellation, and collaboration changes are disabled
                until restored.
              </p>
            </div>
          </div>
          {isManager && (
            <button
              type="button"
              onClick={() => setConfirmState({ kind: "restore" })}
              disabled={busyAction}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Order
            </button>
          )}
        </div>
      )}

      {/* Alerts */}
      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-900/60 dark:bg-green-950/40 dark:text-green-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Header */}
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              <ClipboardList className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Table {order.tableNumber}
                </p>
                <OrderStatusBadge status={order.status} />
                {isArchived && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300">
                    <Archive className="h-3 w-3" />
                    Archived
                  </span>
                )}
              </div>
              <h1 className="font-mono text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-50">
                {order.orderNumber}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isManager &&
              !isArchived &&
              (order.status === OrderStatus.SERVED ||
                order.status === OrderStatus.CANCELLED) && (
                <button
                  type="button"
                  onClick={() => setConfirmState({ kind: "archive" })}
                  disabled={busyAction}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
                >
                  <Archive className="h-4 w-4" />
                  Archive
                </button>
              )}
            <Link
              href="/orders"
              className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Orders
            </Link>
          </div>
        </div>

        {/* Meta */}
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Placed
            </dt>
            <dd className="mt-0.5 text-stone-900 dark:text-stone-100">
              {formatIST(order.placedAt)}
            </dd>
          </div>
          {order.servedAt && (
            <div>
              <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">
                Served
              </dt>
              <dd className="mt-0.5 text-stone-900 dark:text-stone-100">
                {formatIST(order.servedAt)}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Primary Waiter
            </dt>
            <dd className="mt-0.5 text-stone-900 dark:text-stone-100">
              {order.primaryWaiter.name}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs font-medium text-stone-500 dark:text-stone-400">
              <Users className="h-3.5 w-3.5" />
              Collaborators
            </dt>
            <dd className="mt-0.5 text-stone-900 dark:text-stone-100">
              {order.collaborators.length}
            </dd>
          </div>
        </dl>

        {/* Lifecycle Controls */}
        {(forwardStatus || canCancel) && hasAccess && (
          <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-stone-100 pt-4 dark:border-stone-800">
            {forwardStatus && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => {
                  if (forwardStatus === OrderStatus.SERVED) {
                    setConfirmState({ kind: "serve" });
                  } else {
                    void handleStatusTransition(forwardStatus);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-amber-700 disabled:opacity-60"
              >
                <span>
                  {NEXT_STEP_LABELS[forwardStatus] ?? forwardStatus}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            {canCancel && (
              <button
                type="button"
                disabled={busyAction}
                onClick={() => setCancelOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 dark:border-red-900/60 dark:bg-stone-900 dark:text-red-400 dark:hover:bg-red-950/30"
              >
                <Ban className="h-4 w-4" />
                Cancel Order
              </button>
            )}
          </div>
        )}
      </section>

      {/* Lines */}
      <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center justify-between border-b border-stone-200 p-5 dark:border-stone-800">
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-50">
            Items
          </h2>
          {editable && (
            <button
              type="button"
              onClick={() => setAddLineOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Item
            </button>
          )}
        </div>

        {order.lines.length === 0 ? (
          <p className="p-6 text-sm text-stone-400 dark:text-stone-500">
            No items yet.
          </p>
        ) : (
          <>
            <ul className="divide-y divide-stone-100 dark:divide-stone-800">
              {order.lines.map((line) => {
                const isVoided = line.status === OrderLineStatus.VOIDED;
                return (
                  <li
                    key={line.id}
                    className={`flex flex-wrap items-center gap-3 p-4 ${
                      isVoided ? "opacity-50" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium ${
                          isVoided
                            ? "line-through text-stone-500 dark:text-stone-400"
                            : "text-stone-900 dark:text-stone-100"
                        }`}
                      >
                        {line.itemName}
                      </p>
                      <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                        {formatPaiseToInr(line.unitPricePaise)} ×{" "}
                        {line.quantity} ={" "}
                        <span className="font-medium">
                          {formatPaiseToInr(
                            line.unitPricePaise * line.quantity
                          )}
                        </span>
                        {isVoided && line.voidReason && (
                          <span className="ml-2 italic text-red-600 dark:text-red-400">
                            Voided: {line.voidReason}
                          </span>
                        )}
                      </p>
                    </div>

                    {isVoided ? (
                      <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                        Voided
                      </span>
                    ) : (
                      editable && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setQtyTarget(line)}
                            aria-label={`Adjust quantity for ${line.itemName}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Adjust Qty
                          </button>
                          <button
                            type="button"
                            onClick={() => setVoidTarget(line)}
                            aria-label={`Void ${line.itemName}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Void
                          </button>
                        </div>
                      )
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Total */}
            <div className="border-t border-stone-200 p-4 dark:border-stone-800">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-stone-500 dark:text-stone-400">
                  Active Total
                </span>
                <span className="text-lg font-bold text-stone-900 dark:text-stone-50">
                  {formatPaiseToInr(activeTotalPaise)}
                </span>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Collaborators */}
      <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center justify-between border-b border-stone-200 p-5 dark:border-stone-800">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-stone-500 dark:text-stone-400" />
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-50">
              Staff &amp; Collaborators
            </h2>
          </div>
        </div>

        <ul className="divide-y divide-stone-100 dark:divide-stone-800">
          <li className="flex items-center justify-between gap-3 px-5 py-3.5">
            <div>
              <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                {order.primaryWaiter.name}
              </p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Primary Waiter ({ROLE_LABELS[order.primaryWaiter.role]})
              </p>
            </div>
            <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300">
              Owner
            </span>
          </li>

          {order.collaborators.length === 0 ? (
            <li className="px-5 py-3.5 text-xs text-stone-500 dark:text-stone-400">
              No collaborating waiters have joined this order.
            </li>
          ) : (
            order.collaborators.map((col) => {
              const isSelf = col.userId === userId;
              const canRemove =
                !isArchived &&
                isOrderEditable(order.status) &&
                (isManager || isSelf);

              return (
                <li
                  key={col.userId}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                      {col.user.name}
                      {isSelf && (
                        <span className="ml-1.5 text-xs text-stone-500 dark:text-stone-400">
                          (You)
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      Collaborator ({ROLE_LABELS[col.user.role]}) • Joined{" "}
                      {formatIST(col.addedAt)}
                    </p>
                  </div>

                  {canRemove && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        setConfirmState({
                          kind: "remove_collaborator",
                          targetUserId: col.userId,
                          targetName: col.user.name,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
                    >
                      {isSelf ? (
                        <>
                          <LogOut className="h-3.5 w-3.5" />
                          Leave Order
                        </>
                      ) : (
                        <>
                          <UserMinus className="h-3.5 w-3.5" />
                          Remove
                        </>
                      )}
                    </button>
                  )}
                </li>
              );
            })
          )}
        </ul>
      </section>

      {/* Event History */}
      <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center gap-2 border-b border-stone-200 p-5 dark:border-stone-800">
          <History className="h-4 w-4 text-stone-500 dark:text-stone-400" />
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-50">
            Order History
          </h2>
        </div>

        {order.events.length === 0 ? (
          <p className="p-6 text-sm text-stone-400 dark:text-stone-500">
            No events recorded.
          </p>
        ) : (
          <ol className="divide-y divide-stone-100 dark:divide-stone-800">
            {order.events.map((event) => {
              const { title, detail } = describeEvent(event);
              return (
                <li
                  key={event.id}
                  className="flex items-start gap-3 px-5 py-3.5"
                >
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-amber-500 dark:bg-amber-600" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                        {title}
                      </p>
                      <span className="text-xs text-stone-500 dark:text-stone-400">
                        {formatIST(event.createdAt)}
                      </span>
                    </div>
                    {detail && (
                      <p className="mt-0.5 text-xs text-stone-700 dark:text-stone-300">
                        {detail}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                      By {event.actor.name} ({ROLE_LABELS[event.actor.role]})
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {/* Dialogs */}
      {addLineOpen && (
        <AddLineDialog
          orderId={order.id}
          orderableItems={orderableItems}
          existingMenuItemIds={existingMenuItemIds}
          open={addLineOpen}
          onClose={() => setAddLineOpen(false)}
          onSuccess={(updated) => {
            setOrder(updated);
            setActionSuccess("Item added to order.");
          }}
        />
      )}

      {voidTarget && (
        <VoidLineDialog
          orderId={order.id}
          lineId={voidTarget.id}
          itemName={voidTarget.itemName}
          open={!!voidTarget}
          onClose={() => setVoidTarget(null)}
          onSuccess={(updated) => {
            setOrder(updated);
            setActionSuccess("Item voided.");
          }}
        />
      )}

      {qtyTarget && (
        <UpdateQuantityDialog
          orderId={order.id}
          lineId={qtyTarget.id}
          itemName={qtyTarget.itemName}
          unitPricePaise={qtyTarget.unitPricePaise}
          currentQuantity={qtyTarget.quantity}
          open={!!qtyTarget}
          onClose={() => setQtyTarget(null)}
          onSuccess={(updated) => {
            setOrder(updated);
            setActionSuccess("Item quantity updated.");
          }}
        />
      )}

      {cancelOpen && (
        <CancelOrderDialog
          orderId={order.id}
          tableNumber={order.tableNumber}
          open={cancelOpen}
          onClose={() => setCancelOpen(false)}
          onSuccess={(updated) => {
            setOrder(updated);
            setActionSuccess("Order cancelled.");
          }}
        />
      )}

      {confirmState && (
        <ConfirmOrderActionDialog
          open={!!confirmState}
          busy={busyAction}
          onClose={() => setConfirmState(null)}
          title={
            confirmState.kind === "serve"
              ? "Mark Order as Served"
              : confirmState.kind === "archive"
              ? "Archive Order"
              : confirmState.kind === "restore"
              ? "Restore Order"
              : confirmState.targetUserId === userId
              ? "Leave Order"
              : "Remove Collaborator"
          }
          description={
            confirmState.kind === "serve"
              ? `Mark Table ${order.tableNumber} (${order.orderNumber}) as SERVED? Served orders cannot be edited or cancelled.`
              : confirmState.kind === "archive"
              ? `Archive Table ${order.tableNumber} (${order.orderNumber})? It will become read-only and move to the Archived tab until restored.`
              : confirmState.kind === "restore"
              ? `Restore Table ${order.tableNumber} (${order.orderNumber}) to active operations at its current status (${order.status})?`
              : confirmState.targetUserId === userId
              ? "Leave this order? You will no longer have access to view or edit it unless you rejoin."
              : `Remove ${confirmState.targetName ?? "this collaborator"} from Table ${order.tableNumber}?`
          }
          confirmLabel={
            confirmState.kind === "serve"
              ? "Mark Served"
              : confirmState.kind === "archive"
              ? "Archive Order"
              : confirmState.kind === "restore"
              ? "Restore Order"
              : confirmState.targetUserId === userId
              ? "Leave Order"
              : "Remove"
          }
          confirmVariant={
            confirmState.kind === "remove_collaborator" ? "red" : "amber"
          }
          onConfirm={() => {
            if (confirmState.kind === "serve") {
              void handleStatusTransition(OrderStatus.SERVED);
            } else if (confirmState.kind === "archive") {
              void handleArchive();
            } else if (confirmState.kind === "restore") {
              void handleRestore();
            } else if (
              confirmState.kind === "remove_collaborator" &&
              confirmState.targetUserId
            ) {
              void handleRemoveCollaborator(confirmState.targetUserId);
            }
          }}
        />
      )}
    </div>
  );
}
