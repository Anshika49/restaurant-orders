"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

interface ConfirmOrderActionDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: "amber" | "red";
  busy?: boolean;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmOrderActionDialog({
  title,
  description,
  confirmLabel,
  confirmVariant = "amber",
  busy = false,
  open,
  onClose,
  onConfirm,
}: ConfirmOrderActionDialogProps) {
  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const confirmButtonClass =
    confirmVariant === "red"
      ? "bg-red-600 hover:bg-red-700 text-white"
      : "bg-amber-600 hover:bg-amber-700 text-white";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="fixed inset-0 bg-stone-950/50"
        onClick={() => {
          if (!busy) onClose();
        }}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-xl border border-stone-200 bg-white shadow-xl dark:border-stone-800 dark:bg-stone-900">
        <div className="flex items-center justify-between border-b border-stone-200 p-5 dark:border-stone-800">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 disabled:opacity-50 dark:text-stone-400 dark:hover:bg-stone-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5">
          <p className="mb-5 text-sm text-stone-700 dark:text-stone-300">
            {description}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="flex-1 rounded-lg border border-stone-300 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:text-stone-300 dark:hover:bg-stone-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className={`flex-1 rounded-lg py-2 text-sm font-semibold disabled:opacity-60 ${confirmButtonClass}`}
            >
              {busy ? "Processing…" : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
