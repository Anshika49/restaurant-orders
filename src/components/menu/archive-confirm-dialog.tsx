"use client";

import { useEffect, useRef } from "react";
import { Archive, Loader2, X } from "lucide-react";
import { formatPaiseToInr } from "@/lib/currency";
import type { MenuItemDto } from "@/lib/menu/service";

interface ArchiveConfirmDialogProps {
  item: MenuItemDto;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ArchiveConfirmDialog({
  item,
  submitting,
  onCancel,
  onConfirm,
}: ArchiveConfirmDialogProps) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel, submitting]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-stone-950/50"
        aria-hidden="true"
        onClick={() => {
          if (!submitting) onCancel();
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="archive-dialog-title"
        aria-describedby="archive-dialog-description"
        className="relative z-10 w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl dark:border-stone-800 dark:bg-stone-900"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              <Archive className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="archive-dialog-title"
                className="text-lg font-semibold text-stone-900 dark:text-stone-50"
              >
                Archive menu item?
              </h2>
              <p className="mt-1 text-sm font-medium text-stone-700 dark:text-stone-300">
                {item.name} · {formatPaiseToInr(item.pricePaise)}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:opacity-50 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p
          id="archive-dialog-description"
          className="mt-4 text-sm leading-relaxed text-stone-600 dark:text-stone-300"
        >
          Archiving removes this item from the active menu listing and prevents
          it from being added to new orders. Existing historical order records
          remain intact, and you can restore the item later from Archived Items.
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            ref={cancelButtonRef}
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-100 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-800 focus:ring-2 focus:ring-amber-600/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-65 dark:bg-amber-600 dark:hover:bg-amber-500"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Archiving...</span>
              </>
            ) : (
              <span>Archive item</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
