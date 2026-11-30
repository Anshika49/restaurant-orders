"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ClipboardList,
  History,
  Plus,
  SlidersHorizontal,
  Trash2,
  Users,
} from "lucide-react";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { AddLineDialog } from "@/components/orders/add-line-dialog";
import { VoidLineDialog } from "@/components/orders/void-line-dialog";
import { UpdateQuantityDialog } from "@/components/orders/update-quantity-dialog";
import { formatPaiseToInr } from "@/lib/currency";
import {
  isOrderEditable,
  canUserAccessOrder,
  calculateOrderTotal,
} from "@/lib/orders/service";
import type { OrderDto, OrderLineDto } from "@/lib/orders/service";
import type { MenuItemDto } from "@/lib/menu/service";
import { OrderLineStatus, OrderEventType } from "@/generated/prisma/enums";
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

const EVENT_LABELS: Partial<Record<OrderEventType, string>> = {
  ORDER_CREATED: "Order created",
  LINE_ADDED: "Item added / quantity updated",
  LINE_VOIDED: "Item voided",
  STATUS_CHANGED: "Status changed",
  COLLABORATOR_ADDED: "Collaborator added",
  COLLABORATOR_REMOVED: "Collaborator removed",
  ALERT_ACKNOWLEDGED: "Alert acknowledged",
  ORDER_SERVED: "Order served",
  ORDER_ARCHIVED: "Order archived",
  ORDER_RESTORED: "Order restored",
};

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
  const [order, setOrder] = useState<OrderDto>(initialOrder);
  const [addLineOpen, setAddLineOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<OrderLineDto | null>(null);
  const [qtyTarget, setQtyTarget] = useState<OrderLineDto | null>(null);

  const editable =
    isOrderEditable(order.status) &&
    canUserAccessOrder(order, userId, role);

  const existingMenuItemIds = new Set(
    order.lines
      .filter((l) => l.status === OrderLineStatus.ACTIVE)
      .map((l) => l.menuItemId)
  );

  const activeTotalPaise = calculateOrderTotal(order.lines);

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
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Table {order.tableNumber}
                </p>
                <OrderStatusBadge status={order.status} />
              </div>
              <h1 className="font-mono text-lg font-semibold tracking-tight text-stone-900 dark:text-stone-50">
                {order.orderNumber}
              </h1>
            </div>
          </div>
          <Link
            href="/orders"
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Orders
          </Link>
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
              Waiter
            </dt>
            <dd className="mt-0.5 text-stone-900 dark:text-stone-100">
              {order.primaryWaiter.name}
            </dd>
          </div>
          {order.collaborators.length > 0 && (
            <div>
              <dt className="flex items-center gap-1 text-xs font-medium text-stone-500 dark:text-stone-400">
                <Users className="h-3.5 w-3.5" />
                Collaborators
              </dt>
              <dd className="mt-0.5 text-stone-900 dark:text-stone-100">
                {order.collaborators.length}
              </dd>
            </div>
          )}
        </dl>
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

      {/* Event Log */}
      <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center gap-2 border-b border-stone-200 p-5 dark:border-stone-800">
          <History className="h-4 w-4 text-stone-500 dark:text-stone-400" />
          <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-50">
            Event Log
          </h2>
        </div>

        {order.events.length === 0 ? (
          <p className="p-6 text-sm text-stone-400 dark:text-stone-500">
            No events recorded.
          </p>
        ) : (
          <ol className="divide-y divide-stone-100 dark:divide-stone-800">
            {order.events.map((event) => (
              <li
                key={event.id}
                className="flex items-start gap-3 px-5 py-3"
              >
                <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-amber-400 dark:bg-amber-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-stone-900 dark:text-stone-100">
                    {EVENT_LABELS[event.eventType] ?? event.eventType}
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                    {formatIST(event.createdAt)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Dialogs */}
      <AddLineDialog
        orderId={order.id}
        orderableItems={orderableItems}
        existingMenuItemIds={existingMenuItemIds}
        open={addLineOpen}
        onClose={() => setAddLineOpen(false)}
        onSuccess={(updated) => setOrder(updated)}
      />

      {voidTarget && (
        <VoidLineDialog
          orderId={order.id}
          lineId={voidTarget.id}
          itemName={voidTarget.itemName}
          open={!!voidTarget}
          onClose={() => setVoidTarget(null)}
          onSuccess={(updated) => setOrder(updated)}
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
          onSuccess={(updated) => setOrder(updated)}
        />
      )}
    </div>
  );
}
