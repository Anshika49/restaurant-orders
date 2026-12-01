"use client";

import { useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { formatPaiseToInr } from "@/lib/currency";
import type { MenuItemDto } from "@/lib/menu/service";
import type { OrderDto } from "@/lib/orders/service";

interface LineItem {
  menuItemId: string;
  name: string;
  unitPricePaise: number;
  quantity: number;
}

interface CreateOrderFormProps {
  orderableItems: MenuItemDto[];
}

export function CreateOrderForm({ orderableItems }: CreateOrderFormProps) {
  const router = useRouter();
  const [tableNumber, setTableNumber] = useState<string>("");
  const [lines, setLines] = useState<LineItem[]>([]);
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const filteredItems = orderableItems.filter((item) =>
    item.name.toLowerCase().includes(search.toLowerCase())
  );

  const lineItemIds = useMemo(
    () => new Set(lines.map((l) => l.menuItemId)),
    [lines]
  );

  const addItem = useCallback(
    (item: MenuItemDto) => {
      if (lineItemIds.has(item.id)) return;
      idempotencyKeyRef.current = null;
      setLines((prev) => [
        ...prev,
        {
          menuItemId: item.id,
          name: item.name,
          unitPricePaise: item.pricePaise,
          quantity: 1,
        },
      ]);
      setErrors((prev) => {
        const next = { ...prev };
        delete next.lines;
        return next;
      });
    },
    [lineItemIds]
  );

  const removeItem = useCallback((menuItemId: string) => {
    idempotencyKeyRef.current = null;
    setLines((prev) => prev.filter((l) => l.menuItemId !== menuItemId));
  }, []);

  const updateQuantity = useCallback(
    (menuItemId: string, delta: number) => {
      idempotencyKeyRef.current = null;
      setLines((prev) =>
        prev
          .map((l) => {
            if (l.menuItemId !== menuItemId) return l;
            const next = l.quantity + delta;
            return next < 1 ? l : { ...l, quantity: next };
          })
      );
    },
    []
  );

  const setQuantityDirect = useCallback(
    (menuItemId: string, value: string) => {
      const num = parseInt(value, 10);
      if (!isNaN(num) && num >= 1) {
        idempotencyKeyRef.current = null;
        setLines((prev) =>
          prev.map((l) =>
            l.menuItemId !== menuItemId ? l : { ...l, quantity: num }
          )
        );
      }
    },
    []
  );

  const activeTotalPaise = lines.reduce(
    (sum, l) => sum + l.unitPricePaise * l.quantity,
    0
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;

    setGlobalError(null);
    setSuccessMessage(null);
    setErrors({});

    const tableNum = parseInt(tableNumber, 10);
    const newErrors: Record<string, string> = {};
    if (!tableNumber || isNaN(tableNum) || tableNum < 1 || tableNum > 999) {
      newErrors.tableNumber = "Table number must be between 1 and 999.";
    }
    if (lines.length === 0) {
      newErrors.lines = "Add at least one item.";
    }
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    const idempotencyKey = idempotencyKeyRef.current;

    let succeeded = false;
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          tableNumber: tableNum,
          lines: lines.map((l) => ({
            menuItemId: l.menuItemId,
            quantity: l.quantity,
          })),
          idempotencyKey,
        }),
      });

      const data = (await res.json()) as
        | { order: OrderDto }
        | { error: string; fieldErrors?: Record<string, string[]> };

      if (!res.ok) {
        if ("fieldErrors" in data && data.fieldErrors) {
          const flatErrors: Record<string, string> = {};
          for (const [key, msgs] of Object.entries(data.fieldErrors)) {
            if (msgs[0]) flatErrors[key] = msgs[0];
          }
          setErrors(flatErrors);
        } else if ("error" in data) {
          setGlobalError(data.error);
        }
        return;
      }

      if ("order" in data) {
        succeeded = true;
        setSuccessMessage(
          `Order ${data.order.orderNumber} placed successfully! Redirecting...`
        );
        router.push(`/orders/${data.order.id}`);
        router.refresh();
      }
    } catch {
      setGlobalError("Network error. Please try again.");
    } finally {
      if (!succeeded) {
        submittingRef.current = false;
        setSubmitting(false);
      }
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {/* Page Header */}
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              New Order
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
              Create Order
            </h1>
          </div>
          <Link
            href="/orders"
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Orders
          </Link>
        </div>
      </section>

      {/* Global error / success */}
      {globalError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {globalError}
        </div>
      )}
      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-900/60 dark:bg-green-950/40 dark:text-green-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: table + item picker */}
        <div className="space-y-6 lg:col-span-3">
          {/* Table number */}
          <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
            <label
              htmlFor="tableNumber"
              className="mb-2 block text-sm font-medium text-stone-700 dark:text-stone-300"
            >
              Table Number <span className="text-red-500">*</span>
            </label>
            <input
              id="tableNumber"
              type="number"
              min={1}
              max={999}
              value={tableNumber}
              onChange={(e) => {
                idempotencyKeyRef.current = null;
                setTableNumber(e.target.value);
                setErrors((prev) => {
                  const next = { ...prev };
                  delete next.tableNumber;
                  return next;
                });
              }}
              placeholder="1 – 999"
              aria-describedby={
                errors.tableNumber ? "tableNumber-error" : undefined
              }
              className={`w-full max-w-xs rounded-lg border px-3.5 py-2 text-sm text-stone-900 placeholder-stone-400 shadow-xs focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:bg-stone-950 dark:text-stone-50 dark:placeholder-stone-500 ${
                errors.tableNumber
                  ? "border-red-400 dark:border-red-600"
                  : "border-stone-300 dark:border-stone-700"
              }`}
            />
            {errors.tableNumber && (
              <p
                id="tableNumber-error"
                className="mt-1.5 text-xs text-red-600 dark:text-red-400"
              >
                {errors.tableNumber}
              </p>
            )}
          </section>

          {/* Item picker */}
          <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
            <h2 className="mb-4 text-sm font-semibold text-stone-900 dark:text-stone-50">
              Add Items
            </h2>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search menu items…"
                className="w-full rounded-lg border border-stone-300 py-2 pl-9 pr-3.5 text-sm text-stone-900 placeholder-stone-400 shadow-xs focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50 dark:placeholder-stone-500"
              />
            </div>

            {orderableItems.length === 0 ? (
              <p className="py-6 text-center text-sm text-stone-500 dark:text-stone-400">
                No orderable menu items found.
              </p>
            ) : filteredItems.length === 0 ? (
              <p className="py-6 text-center text-sm text-stone-500 dark:text-stone-400">
                No items match &ldquo;{search}&rdquo;.
              </p>
            ) : (
              <ul className="max-h-80 space-y-1 overflow-y-auto">
                {filteredItems.map((item) => {
                  const added = lineItemIds.has(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => addItem(item)}
                        disabled={added}
                        className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                          added
                            ? "cursor-not-allowed bg-stone-50 opacity-50 dark:bg-stone-800/40"
                            : "hover:bg-amber-50 dark:hover:bg-amber-950/30"
                        }`}
                        aria-label={`Add ${item.name} to order`}
                      >
                        <span className="font-medium text-stone-900 dark:text-stone-100">
                          {item.name}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-amber-700 dark:text-amber-400">
                          {formatPaiseToInr(item.pricePaise)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {errors.lines && (
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                {errors.lines}
              </p>
            )}
          </section>
        </div>

        {/* Right: order summary */}
        <div className="lg:col-span-2">
          <section className="sticky top-24 rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
            <div className="mb-4 flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-stone-500 dark:text-stone-400" />
              <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-50">
                Order Summary
              </h2>
            </div>

            {lines.length === 0 ? (
              <p className="py-6 text-center text-sm text-stone-400 dark:text-stone-500">
                No items added yet.
              </p>
            ) : (
              <ul className="mb-4 space-y-3">
                {lines.map((line) => (
                  <li
                    key={line.menuItemId}
                    className="flex items-start gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-stone-900 dark:text-stone-100">
                        {line.name}
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {formatPaiseToInr(line.unitPricePaise)} × {line.quantity} ={" "}
                        <span className="font-medium text-stone-700 dark:text-stone-300">
                          {formatPaiseToInr(line.unitPricePaise * line.quantity)}
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(line.menuItemId, -1)
                        }
                        disabled={line.quantity <= 1}
                        aria-label={`Decrease quantity of ${line.name}`}
                        className="flex h-6 w-6 items-center justify-center rounded-md border border-stone-300 text-stone-600 hover:bg-stone-100 disabled:opacity-30 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(e) =>
                          setQuantityDirect(line.menuItemId, e.target.value)
                        }
                        aria-label={`Quantity for ${line.name}`}
                        className="h-6 w-10 rounded-md border border-stone-300 bg-white text-center text-xs text-stone-900 focus:ring-1 focus:ring-amber-500 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(line.menuItemId, 1)
                        }
                        aria-label={`Increase quantity of ${line.name}`}
                        className="flex h-6 w-6 items-center justify-center rounded-md border border-stone-300 text-stone-600 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(line.menuItemId)}
                        aria-label={`Remove ${line.name}`}
                        className="ml-1 flex h-6 w-6 items-center justify-center rounded-md text-stone-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="border-t border-stone-200 pt-4 dark:border-stone-800">
              <div className="mb-4 flex items-baseline justify-between">
                <span className="text-sm font-medium text-stone-700 dark:text-stone-300">
                  Total
                </span>
                <span className="text-lg font-bold text-stone-900 dark:text-stone-50">
                  {formatPaiseToInr(activeTotalPaise)}
                </span>
              </div>
              <button
                type="submit"
                disabled={submitting || lines.length === 0 || Boolean(successMessage)}
                className="w-full rounded-lg bg-amber-600 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-amber-700 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:opacity-60"
              >
                {submitting ? "Placing Order..." : "Place Order"}
              </button>
            </div>
          </section>
        </div>
      </div>
    </form>
  );
}
