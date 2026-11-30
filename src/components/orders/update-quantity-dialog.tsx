"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { formatPaiseToInr } from "@/lib/currency";
import type { OrderDto } from "@/lib/orders/service";

interface UpdateQuantityDialogProps {
  orderId: string;
  lineId: string;
  itemName: string;
  unitPricePaise: number;
  currentQuantity: number;
  open: boolean;
  onClose: () => void;
  onSuccess: (order: OrderDto) => void;
}

export function UpdateQuantityDialog({
  orderId,
  lineId,
  itemName,
  unitPricePaise,
  currentQuantity,
  open,
  onClose,
  onSuccess,
}: UpdateQuantityDialogProps) {
  const [quantity, setQuantity] = useState(currentQuantity);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setQuantity(currentQuantity);
      setError(null);
    }
  }, [open, currentQuantity]);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (quantity < 1) {
      setError("Quantity must be at least 1.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/lines/${lineId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_quantity", lineId, quantity }),
      });
      const data = (await res.json()) as
        | { order: OrderDto }
        | { error: string };
      if (!res.ok) {
        setError("error" in data ? data.error : "Failed to update quantity.");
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
      aria-label="Update item quantity"
    >
      <div
        className="fixed inset-0 bg-stone-950/50"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-sm rounded-xl border border-stone-200 bg-white shadow-xl dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center justify-between border-b border-stone-200 p-5 dark:border-stone-800">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">
            Adjust Quantity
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

          <div className="mb-4 rounded-lg bg-stone-50 p-3 dark:bg-stone-800/60">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-stone-900 dark:text-stone-100">
                {itemName}
              </span>
              <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                {formatPaiseToInr(unitPricePaise)} each
              </span>
            </div>
          </div>

          <div className="mb-5">
            <label
              htmlFor="update-qty"
              className="mb-1.5 block text-sm font-medium text-stone-700 dark:text-stone-300"
            >
              Quantity
            </label>
            <input
              id="update-qty"
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setQuantity(isNaN(v) ? 1 : v);
                setError(null);
              }}
              autoFocus
              className="w-24 rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-stone-300 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-lg bg-amber-600 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {submitting ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
