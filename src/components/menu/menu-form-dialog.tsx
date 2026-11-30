"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, Loader2, X } from "lucide-react";
import { formatPaiseForInput, parseInrToPaise } from "@/lib/currency";
import type { MenuItemDto } from "@/lib/menu/service";

interface MenuFormDialogProps {
  mode: "create" | "edit";
  item?: MenuItemDto;
  onClose: () => void;
  onSaved: (item: MenuItemDto, mode: "create" | "edit") => void;
}

export function MenuFormDialog({
  mode,
  item,
  onClose,
  onSaved,
}: MenuFormDialogProps) {
  const [name, setName] = useState(item?.name ?? "");
  const [priceInr, setPriceInr] = useState(
    item ? formatPaiseForInput(item.pricePaise) : ""
  );
  const [isAvailable, setIsAvailable] = useState(item?.isAvailable ?? true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    priceInr?: string;
  }>({});

  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInputRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, submitting]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const nextFieldErrors: { name?: string; priceInr?: string } = {};
    const trimmedName = name.trim();

    if (!trimmedName) {
      nextFieldErrors.name = "Item name is required.";
    } else if (trimmedName.length > 120) {
      nextFieldErrors.name = "Item name must be 120 characters or fewer.";
    }

    const parsedPrice = parseInrToPaise(priceInr);
    if (!parsedPrice.ok) {
      nextFieldErrors.priceInr = parsedPrice.error;
    }

    if (nextFieldErrors.name || nextFieldErrors.priceInr) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const endpoint =
        mode === "create" ? "/api/menu" : `/api/menu/${item?.id}`;
      const method = mode === "create" ? "POST" : "PATCH";
      const payload =
        mode === "create"
          ? {
              name: trimmedName,
              priceInr: priceInr.trim(),
              isAvailable,
            }
          : {
              action: "update",
              name: trimmedName,
              priceInr: priceInr.trim(),
            };

      const response = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => ({}))) as {
        item?: MenuItemDto;
        error?: string;
        fieldErrors?: { name?: string; priceInr?: string };
      };

      if (!response.ok || !data.item) {
        if (data.fieldErrors) {
          setFieldErrors(data.fieldErrors);
        }
        setError(data.error ?? "Unable to save menu item.");
        setSubmitting(false);
        return;
      }

      onSaved(data.item, mode);
    } catch {
      setError("Network error while saving menu item. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-stone-950/50"
        aria-hidden="true"
        onClick={() => {
          if (!submitting) onClose();
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="menu-form-dialog-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-xl dark:border-stone-800 dark:bg-stone-900"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="menu-form-dialog-title"
              className="text-lg font-semibold text-stone-900 dark:text-stone-50"
            >
              {mode === "create" ? "Add menu item" : "Edit menu item"}
            </h2>
            <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
              {mode === "create"
                ? "Enter item details and price in INR."
                : "Update the item name or INR price."}
            </p>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:opacity-50 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="menu-item-name"
              className="block text-sm font-medium text-stone-700 dark:text-stone-200"
            >
              Item Name
            </label>
            <input
              ref={nameInputRef}
              id="menu-item-name"
              name="name"
              type="text"
              required
              maxLength={120}
              disabled={submitting}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Paneer Tikka"
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={
                fieldErrors.name ? "menu-item-name-error" : undefined
              }
              className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 shadow-xs transition placeholder:text-stone-400 focus:border-amber-600 focus:ring-2 focus:ring-amber-600/20 focus:outline-none disabled:opacity-60 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100"
            />
            {fieldErrors.name && (
              <p
                id="menu-item-name-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="menu-item-price"
              className="block text-sm font-medium text-stone-700 dark:text-stone-200"
            >
              Price (INR)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-medium text-stone-500 dark:text-stone-400">
                ₹
              </span>
              <input
                id="menu-item-price"
                name="priceInr"
                type="text"
                inputMode="decimal"
                required
                disabled={submitting}
                value={priceInr}
                onChange={(event) => setPriceInr(event.target.value)}
                placeholder="250.00"
                aria-invalid={Boolean(fieldErrors.priceInr)}
                aria-describedby={
                  fieldErrors.priceInr ? "menu-item-price-error" : undefined
                }
                className="w-full rounded-lg border border-stone-300 bg-white py-2.5 pr-3.5 pl-8 text-sm text-stone-900 shadow-xs transition placeholder:text-stone-400 focus:border-amber-600 focus:ring-2 focus:ring-amber-600/20 focus:outline-none disabled:opacity-60 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100"
              />
            </div>
            {fieldErrors.priceInr ? (
              <p
                id="menu-item-price-error"
                className="text-xs text-red-600 dark:text-red-400"
              >
                {fieldErrors.priceInr}
              </p>
            ) : (
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Up to 2 decimal places. Stored accurately in integer paise.
              </p>
            )}
          </div>

          {mode === "create" && (
            <label className="flex items-center gap-2.5 rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-700 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-200">
              <input
                type="checkbox"
                checked={isAvailable}
                disabled={submitting}
                onChange={(event) => setIsAvailable(event.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-amber-700 focus:ring-amber-600"
              />
              <span>Available immediately on the active menu</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-100 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-800 focus:ring-2 focus:ring-amber-600/40 focus:outline-none disabled:cursor-not-allowed disabled:opacity-65 dark:bg-amber-600 dark:hover:bg-amber-500"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{mode === "create" ? "Adding..." : "Saving..."}</span>
                </>
              ) : (
                <span>{mode === "create" ? "Add item" : "Save changes"}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
