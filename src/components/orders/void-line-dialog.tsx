"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import type { OrderDto } from "@/lib/orders/service";

interface VoidLineDialogProps {
  orderId: string;
  lineId: string;
  itemName: string;
  open: boolean;
  onClose: () => void;
  onSuccess: (order: OrderDto) => void;
}

export function VoidLineDialog({
  orderId,
  lineId,
  itemName,
  open,
  onClose,
  onSuccess,
}: VoidLineDialogProps) {
  const [voidReason, setVoidReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setVoidReason("");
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!voidReason.trim()) {
      setError("Please provide a reason for voiding this item.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/lines/${lineId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "void_line", lineId, voidReason }),
      });
      const data = (await res.json()) as
        | { order: OrderDto }
        | { error: string };
      if (!res.ok) {
        setError("error" in data ? data.error : "Failed to void item.");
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
      aria-label="Void order line"
    >
      <div
        className="fixed inset-0 bg-stone-950/50"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-xl border border-stone-200 bg-white shadow-xl dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center justify-between border-b border-stone-200 p-5 dark:border-stone-800">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">
            Void Item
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
            You are about to void{" "}
            <span className="font-semibold text-stone-900 dark:text-stone-100">
              {itemName}
            </span>
            . This cannot be undone. Please provide a reason.
          </p>

          <div className="mb-5">
            <label
              htmlFor="void-reason"
              className="mb-1.5 block text-sm font-medium text-stone-700 dark:text-stone-300"
            >
              Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              id="void-reason"
              value={voidReason}
              onChange={(e) => {
                setVoidReason(e.target.value);
                setError(null);
              }}
              rows={3}
              placeholder="e.g. Customer changed order, item unavailable…"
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
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 rounded-lg bg-red-600 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
            >
              {submitting ? "Voiding…" : "Void Item"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
