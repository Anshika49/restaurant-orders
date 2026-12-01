"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import type { OrderDto } from "@/lib/orders/service";

interface CancelOrderDialogProps {
  orderId: string;
  tableNumber: number;
  open: boolean;
  onClose: () => void;
  onSuccess: (order: OrderDto) => void;
}

export function CancelOrderDialog({
  orderId,
  tableNumber,
  open,
  onClose,
  onSuccess,
}: CancelOrderDialogProps) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "CANCELLED",
          reason: reason.trim() || undefined,
        }),
      });
      const data = (await res.json()) as
        | { order: OrderDto }
        | { error: string };
      if (!res.ok) {
        setError("error" in data ? data.error : "Failed to cancel order.");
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
      aria-label="Cancel order"
    >
      <div
        className="fixed inset-0 bg-stone-950/50"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-xl border border-stone-200 bg-white shadow-xl dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center justify-between border-b border-stone-200 p-5 dark:border-stone-800">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">
            Cancel Order — Table {tableNumber}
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

          <p className="mb-4 text-sm text-stone-700 dark:text-stone-300">
            Cancelling this order is permanent and cannot be undone. All further
            edits and status updates will be disabled.
          </p>

          <div className="mb-5">
            <label
              htmlFor="cancel-reason"
              className="mb-1.5 block text-sm font-medium text-stone-700 dark:text-stone-300"
            >
              Cancellation Reason (optional)
            </label>
            <textarea
              id="cancel-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="e.g. Guests left before preparation started…"
              autoFocus
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 placeholder-stone-400 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50 dark:placeholder-stone-500"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-stone-300 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              Keep Order
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {submitting ? "Cancelling…" : "Confirm Cancel"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
