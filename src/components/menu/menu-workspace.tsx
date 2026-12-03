"use client";

import { useState } from "react";
import {
  AlertCircle,
  Archive,
  BookOpen,
  CheckCircle2,
  CircleSlash,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Slash,
  X,
} from "lucide-react";
import { ArchiveConfirmDialog } from "@/components/menu/archive-confirm-dialog";
import { MenuFormDialog } from "@/components/menu/menu-form-dialog";
import type { Role } from "@/generated/prisma/enums";
import { formatPaiseToInr } from "@/lib/currency";
import type { BulkMenuResult, MenuItemDto } from "@/lib/menu/service";

interface MenuWorkspaceProps {
  role: Role;
  initialActiveItems: MenuItemDto[];
  initialArchivedItems: MenuItemDto[];
  initialError?: string | null;
}

function sortActiveMenuItems(items: MenuItemDto[]): MenuItemDto[] {
  return [...items].sort((a, b) => {
    if (a.isAvailable !== b.isAvailable) {
      return a.isAvailable ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });
}

function sortArchivedMenuItems(items: MenuItemDto[]): MenuItemDto[] {
  return [...items].sort((a, b) => {
    const aTime = a.archivedAt ? Date.parse(a.archivedAt) : 0;
    const bTime = b.archivedAt ? Date.parse(b.archivedAt) : 0;
    if (aTime !== bTime) {
      return bTime - aTime;
    }
    return a.name.localeCompare(b.name);
  });
}

const istDateFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

function formatArchivedTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "—";
  return `${istDateFormatter.format(parsed)} IST`;
}

export function MenuWorkspace({
  role,
  initialActiveItems,
  initialArchivedItems,
  initialError = null,
}: MenuWorkspaceProps) {
  const isManager = role === "MANAGER";

  const [activeItems, setActiveItems] = useState<MenuItemDto[]>(() =>
    sortActiveMenuItems(initialActiveItems)
  );
  const [archivedItems, setArchivedItems] = useState<MenuItemDto[]>(() =>
    sortArchivedMenuItems(initialArchivedItems)
  );
  const [view, setView] = useState<"active" | "archived">("active");
  const [refreshing, setRefreshing] = useState(false);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialError);

  const [formDialog, setFormDialog] = useState<
    { mode: "create" } | { mode: "edit"; item: MenuItemDto } | null
  >(null);
  const [archiveTarget, setArchiveTarget] = useState<MenuItemDto | null>(null);

  // Bulk menu selection & actions (Manager only)
  const [selectedMenuIds, setSelectedMenuIds] = useState<Set<string>>(
    new Set()
  );
  const [bulkPriceInr, setBulkPriceInr] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkMenuResult | null>(null);

  function toggleMenuSelectAll() {
    if (activeItems.length === 0) return;
    const allSelected = activeItems.every((i) => selectedMenuIds.has(i.id));
    if (allSelected) {
      setSelectedMenuIds(new Set());
    } else {
      setSelectedMenuIds(new Set(activeItems.map((i) => i.id)));
    }
  }

  function toggleMenuSelectOne(id: string) {
    setSelectedMenuIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function applyBulkUpdatedItems(result: BulkMenuResult) {
    const updatedMap = new Map<string, MenuItemDto>();
    for (const r of result.results) {
      if (r.status === "updated" && r.item) {
        updatedMap.set(r.item.id, r.item);
      }
    }
    if (updatedMap.size > 0) {
      setActiveItems((prev) =>
        sortActiveMenuItems(prev.map((item) => updatedMap.get(item.id) ?? item))
      );
    }
  }

  async function handleBulkSetPrice(e: React.FormEvent) {
    e.preventDefault();
    if (selectedMenuIds.size === 0) return;
    setBulkBusy(true);
    setError(null);
    setBulkResult(null);
    try {
      const res = await fetch("/api/menu/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_price",
          itemIds: Array.from(selectedMenuIds),
          priceInr: bulkPriceInr,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as
        | (BulkMenuResult & { error?: string })
        | { error?: string };

      if (!res.ok || !("results" in data)) {
        setError(data.error ?? "Unable to apply bulk price update.");
        return;
      }

      setBulkResult(data);
      applyBulkUpdatedItems(data);
      if (data.rejectedCount === 0) {
        setSelectedMenuIds(new Set());
        setBulkPriceInr("");
      }
    } catch {
      setError("Network error while applying bulk price update.");
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleBulkSetAvailability(isAvailable: boolean) {
    if (selectedMenuIds.size === 0) return;
    setBulkBusy(true);
    setError(null);
    setBulkResult(null);
    try {
      const res = await fetch("/api/menu/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_availability",
          itemIds: Array.from(selectedMenuIds),
          isAvailable,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as
        | (BulkMenuResult & { error?: string })
        | { error?: string };

      if (!res.ok || !("results" in data)) {
        setError(data.error ?? "Unable to update availability in bulk.");
        return;
      }

      setBulkResult(data);
      applyBulkUpdatedItems(data);
      if (data.rejectedCount === 0) {
        setSelectedMenuIds(new Set());
      }
    } catch {
      setError("Network error while updating bulk availability.");
    } finally {
      setBulkBusy(false);
    }
  }

  const availableCount = activeItems.filter((item) => item.isAvailable).length;
  const unavailableCount = activeItems.length - availableCount;

  async function refreshMenu() {
    setRefreshing(true);
    setError(null);
    try {
      const response = await fetch("/api/menu", { cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as {
        activeItems?: MenuItemDto[];
        archivedItems?: MenuItemDto[];
        error?: string;
      };

      if (!response.ok || !data.activeItems) {
        setError(data.error ?? "Unable to refresh menu items.");
        return;
      }

      setActiveItems(sortActiveMenuItems(data.activeItems));
      if (isManager && data.archivedItems) {
        setArchivedItems(sortArchivedMenuItems(data.archivedItems));
      }
    } catch {
      setError("Network error while loading menu items.");
    } finally {
      setRefreshing(false);
    }
  }

  function handleFormSaved(saved: MenuItemDto, mode: "create" | "edit") {
    setFormDialog(null);
    setError(null);
    setActiveItems((prev) => {
      const next =
        mode === "create"
          ? [...prev, saved]
          : prev.map((entry) => (entry.id === saved.id ? saved : entry));
      return sortActiveMenuItems(next);
    });
  }

  async function handleToggleAvailability(item: MenuItemDto) {
    if (!isManager) return;
    setPendingItemId(item.id);
    setError(null);

    try {
      const response = await fetch(`/api/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_availability",
          isAvailable: !item.isAvailable,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        item?: MenuItemDto;
        error?: string;
      };

      if (!response.ok || !data.item) {
        setError(data.error ?? "Unable to update item availability.");
        return;
      }

      const updated = data.item;
      setActiveItems((prev) =>
        sortActiveMenuItems(
          prev.map((entry) => (entry.id === updated.id ? updated : entry))
        )
      );
    } catch {
      setError("Network error while updating item availability.");
    } finally {
      setPendingItemId(null);
    }
  }

  async function handleConfirmArchive() {
    if (!isManager || !archiveTarget) return;
    const target = archiveTarget;
    setPendingItemId(target.id);
    setError(null);

    try {
      const response = await fetch(`/api/menu/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "archive" }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        item?: MenuItemDto;
        error?: string;
      };

      if (!response.ok || !data.item) {
        setError(data.error ?? "Unable to archive menu item.");
        return;
      }

      const archived = data.item;
      setActiveItems((prev) =>
        prev.filter((entry) => entry.id !== archived.id)
      );
      setArchivedItems((prev) => sortArchivedMenuItems([archived, ...prev]));
      setArchiveTarget(null);
    } catch {
      setError("Network error while archiving menu item.");
    } finally {
      setPendingItemId(null);
    }
  }

  async function handleRestore(item: MenuItemDto) {
    if (!isManager) return;
    setPendingItemId(item.id);
    setError(null);

    try {
      const response = await fetch(`/api/menu/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore" }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        item?: MenuItemDto;
        error?: string;
      };

      if (!response.ok || !data.item) {
        setError(data.error ?? "Unable to restore menu item.");
        return;
      }

      const restored = data.item;
      setArchivedItems((prev) =>
        prev.filter((entry) => entry.id !== restored.id)
      );
      setActiveItems((prev) => sortActiveMenuItems([...prev, restored]));
    } catch {
      setError("Network error while restoring menu item.");
    } finally {
      setPendingItemId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              <BookOpen className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                {isManager ? "Menu Management" : "Menu Catalog"}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
                Restaurant Menu
              </h1>
              <p className="max-w-2xl text-sm text-stone-600 dark:text-stone-400">
                {isManager
                  ? "Add items, update INR pricing, toggle availability, or archive and restore menu items."
                  : "Browse current active menu items, INR pricing, and live kitchen availability."}
              </p>
               {isManager && (
              <button
                type="button"
                onClick={() => setFormDialog({ mode: "create" })}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-800 focus:ring-2 focus:ring-amber-600/40 focus:outline-none dark:bg-amber-600 dark:hover:bg-amber-500"
              >
                <Plus className="h-4 w-4" />
                <span>Add item</span>
              </button>
            )}
            </div>
          </div>

          {/* <div className="flex flex-wrap items-center"> */}
            {/* <button
              type="button"
              disabled={refreshing}
              onClick={refreshMenu}
              className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs transition hover:bg-stone-100 hover:text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:opacity-60 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
            </button> */}

           
          {/* </div> */}
        </div>

        {/* Summary & Role/Tab Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4 dark:border-stone-800">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{availableCount} Available</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-100 px-2.5 py-1 text-stone-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300">
              <CircleSlash className="h-3.5 w-3.5" />
              <span>{unavailableCount} Unavailable</span>
            </span>
            {isManager && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-stone-600 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-400">
                <Archive className="h-3.5 w-3.5" />
                <span>{archivedItems.length} Archived</span>
              </span>
            )}
          </div>

          {isManager ? (
            <div
              role="tablist"
              aria-label="Menu views"
              className="inline-flex rounded-lg border border-stone-200 bg-stone-100 p-1 dark:border-stone-800 dark:bg-stone-950"
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === "active"}
                onClick={() => setView("active")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  view === "active"
                    ? "bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-stone-50"
                    : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200"
                }`}
              >
                Active ({activeItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "archived"}
                onClick={() => setView("archived")}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  view === "archived"
                    ? "bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-stone-50"
                    : "text-stone-600 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-200"
                }`}
              >
                Archived ({archivedItems.length})
              </button>
            </div>
          ) : (
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400">
              Read-only view · Managed by Manager
            </span>
          )}
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-200"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={refreshMenu}
            disabled={refreshing}
            className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-800 transition hover:bg-red-100 dark:border-red-800 dark:bg-red-950 dark:text-red-200 dark:hover:bg-red-900"
          >
            Retry
          </button>
        </div>
      )}

      {/* Bulk Menu Results */}
      {isManager && bulkResult && (
        <section
          aria-label="Bulk menu update results"
          className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-50">
              Bulk Update Results: {bulkResult.updatedCount} succeeded,{" "}
              {bulkResult.rejectedCount} rejected
            </h2>
            <button
              type="button"
              onClick={() => setBulkResult(null)}
              aria-label="Dismiss bulk menu results"
              className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800">
                  <th className="py-2 pr-4 text-left font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Menu item
                  </th>
                  <th className="py-2 text-left font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Result
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {bulkResult.results.map((r) => (
                  <tr key={r.itemId}>
                    <td className="py-2 pr-4 font-medium text-stone-800 dark:text-stone-200">
                      {r.itemName}
                    </td>
                    <td
                      className={`py-2 font-medium ${
                        r.status === "updated"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-red-700 dark:text-red-400"
                      }`}
                    >
                      {r.status === "updated"
                        ? r.message
                        : `Rejected: ${r.message}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Bulk Menu Action Bar (Manager only, Active tab) */}
      {isManager && view === "active" && selectedMenuIds.size > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs dark:border-amber-900/60 dark:bg-amber-950/30">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                {selectedMenuIds.size}{" "}
                {selectedMenuIds.size === 1 ? "item" : "items"} selected
              </span>
              <button
                type="button"
                onClick={() => setSelectedMenuIds(new Set())}
                className="text-xs font-medium text-amber-800 underline hover:text-amber-950 dark:text-amber-300"
              >
                Clear selection
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={handleBulkSetPrice}
                className="flex items-center gap-1.5"
              >
                <label htmlFor="bulk-menu-price" className="sr-only">
                  New price in INR
                </label>
                <input
                  id="bulk-menu-price"
                  type="text"
                  inputMode="decimal"
                  value={bulkPriceInr}
                  onChange={(e) => setBulkPriceInr(e.target.value)}
                  placeholder="New price (INR)"
                  className="w-36 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 placeholder-stone-400 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                />
                <button
                  type="submit"
                  disabled={bulkBusy}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  {bulkBusy ? "Applying..." : "Apply Price"}
                </button>
              </form>

              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkSetAvailability(true)}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800"
              >
                Mark Available
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkSetAvailability(false)}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800"
              >
                Mark Unavailable
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Active Menu Listing */}
      {(!isManager || view === "active") && (
        <section
          aria-labelledby="active-menu-heading"
          className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900"
        >
          <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4 dark:border-stone-800">
            <div className="flex items-center gap-3">
              {isManager && activeItems.length > 0 && (
                <input
                  type="checkbox"
                  checked={
                    activeItems.length > 0 &&
                    activeItems.every((i) => selectedMenuIds.has(i.id))
                  }
                  onChange={toggleMenuSelectAll}
                  aria-label="Select all active menu items"
                  className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-600"
                />
              )}
              <h2
                id="active-menu-heading"
                className="text-base font-semibold text-stone-900 dark:text-stone-50"
              >
                Active Menu Items
              </h2>
            </div>
          </div>

          {activeItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400">
                <BookOpen className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-stone-900 dark:text-stone-100">
                No menu items yet
              </h3>
              <p className="mt-1 max-w-sm text-sm text-stone-500 dark:text-stone-400">
                {isManager
                  ? "Add your first dish or beverage to start building the restaurant menu."
                  : "No active menu items have been published by a manager yet."}
              </p>
              {isManager && (
                <button
                  type="button"
                  onClick={() => setFormDialog({ mode: "create" })}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-amber-800 dark:bg-amber-600 dark:hover:bg-amber-500"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add first item</span>
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-stone-200 dark:divide-stone-800">
              {activeItems.map((item) => {
                const isRowPending = pendingItemId === item.id;
                const unavailable = !item.isAvailable;

                return (
                  <li
                    key={item.id}
                    className={`flex flex-col gap-3 px-6 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                      unavailable
                        ? "bg-stone-100/90 text-stone-500 dark:bg-stone-900/50 dark:text-stone-400"
                        : "bg-white dark:bg-stone-900"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {isManager && (
                          <input
                            type="checkbox"
                            checked={selectedMenuIds.has(item.id)}
                            onChange={() => toggleMenuSelectOne(item.id)}
                            aria-label={`Select ${item.name}`}
                            className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-600"
                          />
                        )}
                        <span
                          className={`truncate text-base font-medium ${
                            unavailable
                              ? "text-stone-500 dark:text-stone-400"
                              : "text-stone-900 dark:text-stone-50"
                          }`}
                        >
                          {item.name}
                        </span>
                        {item.isAvailable ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Available
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-stone-200/80 px-2.5 py-0.5 text-xs font-semibold text-stone-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-400">
                            Unavailable
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                      <span
                        className={`text-base font-semibold tabular-nums ${
                          unavailable
                            ? "text-stone-500 dark:text-stone-400"
                            : "text-stone-900 dark:text-stone-100"
                        }`}
                      >
                        {formatPaiseToInr(item.pricePaise)}
                      </span>

                      {isManager && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isRowPending}
                            onClick={() => handleToggleAvailability(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-xs transition hover:bg-stone-100 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800"
                          >
                            {isRowPending ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : null}
                            <span>
                              {item.isAvailable
                                ? "Mark unavailable"
                                : "Mark available"}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isRowPending}
                            onClick={() =>
                              setFormDialog({ mode: "edit", item })
                            }
                            aria-label={`Edit ${item.name}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-xs transition hover:bg-stone-100 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>

                          <button
                            type="button"
                            disabled={isRowPending}
                            onClick={() => setArchiveTarget(item)}
                            aria-label={`Archive ${item.name}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-xs transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:border-amber-800 dark:hover:bg-amber-950/40 dark:hover:text-amber-200"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            <span>Archive</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Archived Menu Items (Manager Only) */}
      {isManager && view === "archived" && (
        <section
          aria-labelledby="archived-menu-heading"
          className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900"
        >
          <div className="border-b border-stone-200 px-6 py-4 dark:border-stone-800">
            <h2
              id="archived-menu-heading"
              className="text-base font-semibold text-stone-900 dark:text-stone-50"
            >
              Archived Menu Items
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
              Archived items are hidden from the active menu and cannot be added
              to orders.
            </p>
          </div>

          {archivedItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-stone-100 text-stone-500 dark:bg-stone-800 dark:text-stone-400">
                <Archive className="h-5 w-5" />
              </span>
              <h3 className="mt-3 text-sm font-semibold text-stone-900 dark:text-stone-100">
                No archived items
              </h3>
              <p className="mt-1 max-w-sm text-sm text-stone-500 dark:text-stone-400">
                Items you archive from the active menu will appear here so you
                can restore them anytime.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-stone-200 dark:divide-stone-800">
              {archivedItems.map((item) => {
                const isRowPending = pendingItemId === item.id;

                return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-3 bg-stone-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between dark:bg-stone-950/50"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="truncate text-base font-medium text-stone-700 dark:text-stone-200">
                          {item.name}
                        </span>
                        <span className="inline-flex items-center rounded-full border border-stone-300 bg-stone-200/70 px-2.5 py-0.5 text-xs font-semibold text-stone-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-300">
                          Archived
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        Archived on {formatArchivedTimestamp(item.archivedAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                      <span className="text-base font-semibold text-stone-700 tabular-nums dark:text-stone-200">
                        {formatPaiseToInr(item.pricePaise)}
                      </span>

                      <button
                        type="button"
                        disabled={isRowPending}
                        onClick={() => handleRestore(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 shadow-xs transition hover:bg-stone-100 focus:ring-2 focus:ring-amber-600/30 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-100 dark:hover:bg-stone-800"
                      >
                        {isRowPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                        <span>Restore</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Add / Edit Dialog */}
      {isManager && formDialog && (
        <MenuFormDialog
          mode={formDialog.mode}
          item={formDialog.mode === "edit" ? formDialog.item : undefined}
          onClose={() => setFormDialog(null)}
          onSaved={handleFormSaved}
        />
      )}

      {/* Archive Confirmation Dialog */}
      {isManager && archiveTarget && (
        <ArchiveConfirmDialog
          item={archiveTarget}
          submitting={pendingItemId === archiveTarget.id}
          onCancel={() => setArchiveTarget(null)}
          onConfirm={handleConfirmArchive}
        />
      )}
    </div>
  );
}
