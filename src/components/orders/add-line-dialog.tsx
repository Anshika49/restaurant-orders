"use client";

import { useState, useRef, useEffect } from "react";
import { X, Search } from "lucide-react";
import { formatPaiseToInr } from "@/lib/currency";
import type { MenuItemDto } from "@/lib/menu/service";
import type { OrderDto } from "@/lib/orders/service";

interface AddLineDialogProps {
  orderId: string;
  orderableItems: MenuItemDto[];
  existingMenuItemIds: Set<string>;
  open: boolean;
  onClose: () => void;
  onSuccess: (order: OrderDto) => void;
}

export function AddLineDialog({
  orderId,
  orderableItems,
  existingMenuItemIds,
  open,
  onClose,
  onSuccess,
}: AddLineDialogProps) {
  const [search, setSearch] = useState("");
  const [selectedItem, setSelectedItem] = useState<MenuItemDto | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSelectedItem(null);
      setQuantity(1);
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const filteredItems = orderableItems.filter(
    (item) =>
      !existingMenuItemIds.has(item.id) &&
      item.name.toLowerCase().includes(search.toLowerCase())
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedItem) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/lines`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ menuItemId: selectedItem.id, quantity }),
      });
      const data = (await res.json()) as
        | { order: OrderDto }
        | { error: string };
      if (!res.ok) {
        setError("error" in data ? data.error : "Failed to add item.");
        return;
      }
      if ("order" in data) {
        onSuccess(data.order);
        onClose();
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add item to order"
    >
      <div
        className="fixed inset-0 bg-stone-950/50"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        className="relative z-10 w-full max-w-md rounded-xl border border-stone-200 bg-white shadow-xl dark:border-stone-800 dark:bg-stone-900"
      >
        <div className="flex items-center justify-between border-b border-stone-200 p-5 dark:border-stone-800">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">
            Add Item
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 dark:text-stone-400 dark:hover:bg-stone-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          {!selectedItem ? (
            <>
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search items…"
                  autoFocus
                  className="w-full rounded-lg border border-stone-300 py-2 pl-9 pr-3.5 text-sm text-stone-900 placeholder-stone-400 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50 dark:placeholder-stone-500"
                />
              </div>
              {filteredItems.length === 0 ? (
                <p className="py-4 text-center text-sm text-stone-400 dark:text-stone-500">
                  {orderableItems.length === 0
                    ? "No orderable items available."
                    : existingMenuItemIds.size === orderableItems.length
                    ? "All available items are already in this order."
                    : "No items match your search."}
                </p>
              ) : (
                <ul className="max-h-64 space-y-1 overflow-y-auto">
                  {filteredItems.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedItem(item)}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-amber-50 dark:hover:bg-amber-950/30"
                      >
                        <span className="font-medium text-stone-900 dark:text-stone-100">
                          {item.name}
                        </span>
                        <span className="shrink-0 text-xs font-semibold text-amber-700 dark:text-amber-400">
                          {formatPaiseToInr(item.pricePaise)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              <div className="mb-4 rounded-lg bg-stone-50 p-3 dark:bg-stone-800/60">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-stone-900 dark:text-stone-100">
                    {selectedItem.name}
                  </span>
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    {formatPaiseToInr(selectedItem.pricePaise)}
                  </span>
                </div>
              </div>
              <div className="mb-5">
                <label
                  htmlFor="add-line-qty"
                  className="mb-1.5 block text-sm font-medium text-stone-700 dark:text-stone-300"
                >
                  Quantity
                </label>
                <input
                  id="add-line-qty"
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    if (!isNaN(v) && v >= 1) setQuantity(v);
                  }}
                  autoFocus
                  className="w-24 rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="flex-1 rounded-lg border border-stone-300 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 rounded-lg bg-amber-600 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {submitting ? "Adding…" : "Add Item"}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
