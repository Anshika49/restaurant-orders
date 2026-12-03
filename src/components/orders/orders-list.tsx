"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Download,
  Filter,
  Plus,
  RefreshCw,
  RotateCcw,
  UserPlus,
  X,
} from "lucide-react";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { ConfirmOrderActionDialog } from "@/components/orders/confirm-order-action-dialog";
import { formatPaiseToInr } from "@/lib/currency";
import type {
  BulkOrderStatusResult,
  JoinableOrderSummaryDto,
  OrderSummaryDto,
  WaiterOptionDto,
} from "@/lib/orders/service";
import { OrderStatus, Role } from "@/generated/prisma/enums";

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

interface FilterState {
  search: string;
  tableNumber: string;
  status: string;
  primaryWaiterId: string;
  dateFrom: string;
  dateTo: string;
}

const EMPTY_FILTERS: FilterState = {
  search: "",
  tableNumber: "",
  status: "",
  primaryWaiterId: "",
  dateFrom: "",
  dateTo: "",
};

const BULK_TARGET_STATUSES: { value: OrderStatus; label: string }[] = [
  { value: OrderStatus.ACCEPTED, label: "Accept Orders (ACCEPTED)" },
  { value: OrderStatus.PREPARING, label: "Start Preparing (PREPARING)" },
  { value: OrderStatus.READY, label: "Mark Ready (READY)" },
  { value: OrderStatus.SERVED, label: "Mark Served (SERVED)" },
  { value: OrderStatus.CANCELLED, label: "Cancel Orders (CANCELLED)" },
];

interface OrdersListProps {
  role: Role;
  initialOrders: OrderSummaryDto[];
  initialArchivedOrders?: OrderSummaryDto[];
  initialJoinableOrders?: JoinableOrderSummaryDto[];
  waiterOptions: WaiterOptionDto[];
  defaultDailyDate: string;
}

type ActiveTab = "active" | "archived" | "joinable";

function buildFilterQueryString(filters: FilterState): string {
  const params = new URLSearchParams();
  if (filters.search.trim()) params.set("search", filters.search.trim());
  if (filters.tableNumber.trim())
    params.set("tableNumber", filters.tableNumber.trim());
  if (filters.status) params.set("status", filters.status);
  if (filters.primaryWaiterId)
    params.set("primaryWaiterId", filters.primaryWaiterId);
  if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
  if (filters.dateTo) params.set("dateTo", filters.dateTo);
  return params.toString();
}

export function OrdersList({
  role,
  initialOrders,
  initialArchivedOrders = [],
  initialJoinableOrders = [],
  waiterOptions,
  defaultDailyDate,
}: OrdersListProps) {
  const router = useRouter();
  const isManager = role === Role.MANAGER;

  const [tab, setTab] = useState<ActiveTab>("active");
  const [orders, setOrders] = useState<OrderSummaryDto[]>(initialOrders);
  const [archivedOrders, setArchivedOrders] = useState<OrderSummaryDto[]>(
    initialArchivedOrders
  );
  const [joinableOrders, setJoinableOrders] = useState<
    JoinableOrderSummaryDto[]
  >(initialJoinableOrders);

  // Filters
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] =
    useState<FilterState>(EMPTY_FILTERS);

  // Multi-select & bulk status
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<OrderStatus>(
    OrderStatus.ACCEPTED
  );
  const [bulkCancelReason, setBulkCancelReason] = useState("");
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResult, setBulkResult] = useState<BulkOrderStatusResult | null>(
    null
  );

  // Daily CSV Export
  const [dailyDate, setDailyDate] = useState(defaultDailyDate);
  const [exportingDaily, setExportingDaily] = useState(false);
  const [exportingFiltered, setExportingFiltered] = useState(false);

  const [loading, setLoading] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const hasActiveFilters = Boolean(
    appliedFilters.search ||
      appliedFilters.tableNumber ||
      appliedFilters.status ||
      appliedFilters.primaryWaiterId ||
      appliedFilters.dateFrom ||
      appliedFilters.dateTo
  );

  async function fetchActiveOrders(nextFilters: FilterState) {
    const qs = buildFilterQueryString(nextFilters);
    const url = qs ? `/api/orders?${qs}` : "/api/orders";
    const res = await fetch(url, { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as {
      orders?: OrderSummaryDto[];
      error?: string;
    };
    if (!res.ok || !data.orders) {
      throw new Error(data.error ?? "Failed to load orders.");
    }
    return data.orders;
  }

  async function refresh(overrideFilters?: FilterState) {
    const activeF = overrideFilters ?? appliedFilters;
    setLoading(true);
    setError(null);
    try {
      const secondaryReq = isManager
        ? fetch("/api/orders?scope=archived", { cache: "no-store" })
        : fetch("/api/orders?scope=joinable", { cache: "no-store" });

      const [nextOrders, secondaryRes] = await Promise.all([
        fetchActiveOrders(activeF),
        secondaryReq,
      ]);

      setOrders(nextOrders);
      // Drop selections that are no longer visible
      const visibleSet = new Set(nextOrders.map((o) => o.id));
      setSelectedIds((prev) => {
        const next = new Set<string>();
        for (const id of prev) {
          if (visibleSet.has(id)) next.add(id);
        }
        return next;
      });

      if (secondaryRes.ok) {
        if (isManager) {
          const archivedData = (await secondaryRes.json()) as {
            orders: OrderSummaryDto[];
          };
          setArchivedOrders(archivedData.orders);
        } else {
          const joinableData = (await secondaryRes.json()) as {
            orders: JoinableOrderSummaryDto[];
          };
          setJoinableOrders(joinableData.orders);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  }

  async function handleApplyFilters(e: React.FormEvent) {
    e.preventDefault();
    setAppliedFilters(filters);
    setBulkResult(null);
    await refresh(filters);
  }

  async function handleResetFilters() {
    setFilters(EMPTY_FILTERS);
    setAppliedFilters(EMPTY_FILTERS);
    setBulkResult(null);
    await refresh(EMPTY_FILTERS);
  }

  function toggleSelectAllVisible() {
    if (orders.length === 0) return;
    const allSelected = orders.every((o) => selectedIds.has(o.id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(orders.map((o) => o.id)));
    }
  }

  function toggleSelectOne(orderId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  }

  async function handleBulkStatusConfirm() {
    if (selectedIds.size === 0) return;
    setBulkBusy(true);
    setError(null);
    setSuccessMessage(null);
    setBulkResult(null);

    try {
      const res = await fetch("/api/orders/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderIds: Array.from(selectedIds),
          status: bulkStatus,
          reason:
            bulkStatus === OrderStatus.CANCELLED && bulkCancelReason.trim()
              ? bulkCancelReason.trim()
              : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as
        | (BulkOrderStatusResult & { error?: string })
        | { error?: string };

      if (!res.ok || !("results" in data)) {
        setError(data.error ?? "Failed to process bulk status update.");
        return;
      }

      setBulkResult(data);
      setSuccessMessage(
        `Bulk update complete: ${data.updatedCount} updated, ${data.rejectedCount} rejected.`
      );
      setSelectedIds(new Set());
      setBulkCancelReason("");
      await refresh();
    } catch {
      setError("Network error during bulk status update.");
    } finally {
      setBulkBusy(false);
      setBulkConfirmOpen(false);
    }
  }

  async function downloadCsv(url: string, fallbackFilename: string) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error ?? "Failed to export CSV.");
    }
    const blob = await res.blob();
    const disposition = res.headers.get("Content-Disposition") ?? "";
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match?.[1] ?? fallbackFilename;

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  async function handleExportDailyCsv() {
    if (!dailyDate) {
      setError("Select a date for the Daily Orders CSV export.");
      return;
    }
    setExportingDaily(true);
    setError(null);
    setSuccessMessage(null);
    try {
      await downloadCsv(
        `/api/orders/export/daily?date=${encodeURIComponent(dailyDate)}`,
        `daily-orders-${dailyDate}.csv`
      );
      setSuccessMessage(`Downloaded Daily Orders CSV for ${dailyDate}.`);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to export Daily Orders CSV."
      );
    } finally {
      setExportingDaily(false);
    }
  }

  async function handleExportFilteredCsv() {
    setExportingFiltered(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const qs = buildFilterQueryString(appliedFilters);
      const url = qs ? `/api/orders/export?${qs}` : "/api/orders/export";
      await downloadCsv(url, `orders-filtered-${defaultDailyDate}.csv`);
      setSuccessMessage("Downloaded Filtered Active Orders CSV.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to export filtered CSV."
      );
    } finally {
      setExportingFiltered(false);
    }
  }

  async function handleJoinOrder(orderId: string, tableNumber: number) {
    setBusyOrderId(orderId);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/collaborators`, {
        method: "POST",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to join order.");
        return;
      }
      setSuccessMessage(`Joined order for Table ${tableNumber}.`);
      await refresh();
      router.push(`/orders/${orderId}`);
    } catch {
      setError("Network error while joining order.");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleRestoreOrder(orderId: string, tableNumber: number) {
    setBusyOrderId(orderId);
    setError(null);
    setSuccessMessage(null);
    try {
      const res = await fetch(`/api/orders/${orderId}/restore`, {
        method: "POST",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Failed to restore order.");
        return;
      }
      setSuccessMessage(`Restored order for Table ${tableNumber}.`);
      await refresh();
    } catch {
      setError("Network error while restoring order.");
    } finally {
      setBusyOrderId(null);
    }
  }

  const allVisibleSelected =
    orders.length > 0 && orders.every((o) => selectedIds.has(o.id));

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              <ClipboardList className="h-5 w-5" />
            </span>
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                {isManager ? "All Orders" : "Waiter Orders"}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
                Orders
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/orders/new"
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-amber-700 focus:ring-2 focus:ring-amber-600/30 focus:outline-none"
            >
              <Plus className="h-4 w-4" />
              <span>New Order</span>
            </Link>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-stone-100 pt-4 dark:border-stone-800">
          <button
            type="button"
            onClick={() => setTab("active")}
            className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              tab === "active"
                ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-900/60"
                : "text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
            }`}
          >
            <span>{isManager ? "Active Orders" : "My Orders"}</span>
            <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
              {orders.length}
            </span>
          </button>

          {isManager ? (
            <button
              type="button"
              onClick={() => setTab("archived")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === "archived"
                  ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-900/60"
                  : "text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
              }`}
            >
              <Archive className="h-4 w-4" />
              <span>Archived</span>
              <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                {archivedOrders.length}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setTab("joinable")}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === "joinable"
                  ? "bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:ring-amber-900/60"
                  : "text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
              }`}
            >
              <UserPlus className="h-4 w-4" />
              <span>Joinable Orders</span>
              <span className="rounded-full bg-stone-200/80 px-2 py-0.5 text-xs font-semibold text-stone-700 dark:bg-stone-800 dark:text-stone-300">
                {joinableOrders.length}
              </span>
            </button>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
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

      {bulkResult && (
        <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-50">
              Bulk Status Update Results ({bulkResult.updatedCount} updated,{" "}
              {bulkResult.rejectedCount} rejected)
            </h2>
            <button
              type="button"
              onClick={() => setBulkResult(null)}
              aria-label="Dismiss bulk results"
              className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 dark:hover:bg-stone-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <ul className="divide-y divide-stone-100 text-xs dark:divide-stone-800">
            {bulkResult.results.map((item) => (
              <li
                key={item.orderId}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span className="font-medium text-stone-800 dark:text-stone-200">
                  {item.orderNumber
                    ? `${item.orderNumber} (Table ${item.tableNumber})`
                    : item.orderId}
                </span>
                <span
                  className={
                    item.status === "updated"
                      ? "font-semibold text-green-700 dark:text-green-400"
                      : "font-semibold text-red-700 dark:text-red-400"
                  }
                >
                  {item.status === "updated" ? "Updated" : "Rejected"}:{" "}
                  {item.message}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "active" && (
        <div className="space-y-4">
         

          {selectedIds.size > 0 && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs dark:border-amber-900/60 dark:bg-amber-950/30">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                    {selectedIds.size}{" "}
                    {selectedIds.size === 1 ? "order" : "orders"} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="text-xs font-medium text-amber-800 underline hover:text-amber-950 dark:text-amber-300"
                  >
                    Clear selection
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="bulk-order-status" className="sr-only">
                    Target order status
                  </label>
                  <select
                    id="bulk-order-status"
                    value={bulkStatus}
                    onChange={(e) =>
                      setBulkStatus(e.target.value as OrderStatus)
                    }
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-900 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                  >
                    {BULK_TARGET_STATUSES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {bulkStatus === OrderStatus.CANCELLED && (
                    <input
                      type="text"
                      value={bulkCancelReason}
                      onChange={(e) => setBulkCancelReason(e.target.value)}
                      placeholder="Cancellation reason (optional)"
                      maxLength={500}
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs text-stone-900 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                    />
                  )}

                  <button
                    type="button"
                    disabled={bulkBusy}
                    onClick={() => setBulkConfirmOpen(true)}
                    className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    Apply Bulk Status
                  </button>
                </div>
              </div>
            </section>
          )}
     {tab === "active" && (
  <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs dark:border-stone-800 dark:bg-stone-900">
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={filtersExpanded}
          aria-controls="orders-filters-panel"
          onClick={() => setFiltersExpanded((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs transition-colors hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800"
        >
          <Filter className="h-4 w-4" />
          <span>{filtersExpanded ? "Hide Filters" : "More Filters"}</span>

          {hasActiveFilters && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              Active
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => void handleExportFilteredCsv()}
          disabled={exportingFiltered}
          className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 shadow-xs transition-colors hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800"
        >
          <Download className="h-4 w-4" />
          <span>
            {exportingFiltered ? "Exporting..." : "Export Filtered CSV"}
          </span>
        </button>
      </div>
    </div>

    {filtersExpanded && (
      <div
        id="orders-filters-panel"
        className="mt-4 border-t border-stone-200 pt-4 dark:border-stone-700"
      >
        {filtersExpanded && (
            <form
              id="orders-filters-panel"
              onSubmit={handleApplyFilters}
              className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-50">
                  <Filter className="h-4 w-4 text-stone-500" />
                  <span>Filter Active Orders</span>
                </div>
              </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label
                  htmlFor="filter-search"
                  className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400"
                >
                  Order Number
                </label>
                <input
                  id="filter-search"
                  type="search"
                  value={filters.search}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, search: e.target.value }))
                  }
                  placeholder="Search ORD-…"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 placeholder-stone-400 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                />
              </div>

              <div>
                <label
                  htmlFor="filter-table"
                  className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400"
                >
                  Table Number
                </label>
                <input
                  id="filter-table"
                  type="number"
                  min={1}
                  max={999}
                  value={filters.tableNumber}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, tableNumber: e.target.value }))
                  }
                  placeholder="1 – 999"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 placeholder-stone-400 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                />
              </div>

              <div>
                <label
                  htmlFor="filter-status"
                  className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400"
                >
                  Status
                </label>
                <select
                  id="filter-status"
                  value={filters.status}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, status: e.target.value }))
                  }
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                >
                  <option value="">All statuses</option>
                  {Object.values(OrderStatus).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-waiter"
                  className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400"
                >
                  Primary Waiter
                </label>
                <select
                  id="filter-waiter"
                  value={filters.primaryWaiterId}
                  onChange={(e) =>
                    setFilters((f) => ({
                      ...f,
                      primaryWaiterId: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                >
                  <option value="">All waiters</option>
                  {waiterOptions.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="filter-date-from"
                  className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400"
                >
                  From Date (IST)
                </label>
                <input
                  id="filter-date-from"
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, dateFrom: e.target.value }))
                  }
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                />
              </div>

              <div>
                <label
                  htmlFor="filter-date-to"
                  className="mb-1 block text-xs font-medium text-stone-600 dark:text-stone-400"
                >
                  To Date (IST)
                </label>
                <input
                  id="filter-date-to"
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) =>
                    setFilters((f) => ({ ...f, dateTo: e.target.value }))
                  }
                  className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
              >
                Apply Filters
              </button>
              <button
                type="button"
                onClick={() => void handleResetFilters()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-60 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800"
              >
                Reset Filters
              </button>
            </div>
          </form>
          )}

      </div>
    )}
  </section>
)}
          <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
            {orders.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                <ClipboardList className="h-10 w-10 text-stone-300 dark:text-stone-600" />
                <p className="text-sm font-medium text-stone-500 dark:text-stone-400">
                  {hasActiveFilters
                    ? "No active orders match your filters."
                    : "No active orders yet."}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => void handleResetFilters()}
                    className="mt-1 inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200"
                  >
                    Clear filters
                  </button>
                ) : (
                  <Link
                    href="/orders/new"
                    className="mt-1 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
                  >
                    <Plus className="h-4 w-4" />
                    Create your first order
                  </Link>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 dark:border-stone-800">
                      <th className="w-10 px-4 py-3 text-left">
                        <input
                          type="checkbox"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAllVisible}
                          aria-label="Select all visible orders"
                          className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-600"
                        />
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                        Table
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                        Order #
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                        Status
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                        Waiter
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                        Items
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                        Total
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                        Placed
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                    {orders.map((order) => {
                      const isChecked = selectedIds.has(order.id);
                      return (
                        <tr
                          key={order.id}
                          onClick={() => router.push(`/orders/${order.id}`)}
                          className={`cursor-pointer transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/60 ${
                            isChecked
                              ? "bg-amber-50/50 dark:bg-amber-950/20"
                              : ""
                          }`}
                        >
                          <td
                            className="px-4 py-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectOne(order.id)}
                              aria-label={`Select order ${order.orderNumber}`}
                              className="h-4 w-4 rounded border-stone-300 text-amber-600 focus:ring-amber-600"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-sm font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                              {order.tableNumber}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-mono text-xs text-stone-600 dark:text-stone-400">
                              {order.orderNumber}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <OrderStatusBadge status={order.status} />
                          </td>
                          <td className="px-4 py-3 text-stone-700 dark:text-stone-300">
                            {order.primaryWaiterName}
                          </td>
                          <td className="px-4 py-3 text-stone-600 dark:text-stone-400">
                            {order.lineCount}{" "}
                            {order.lineCount === 1 ? "item" : "items"}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-stone-900 dark:text-stone-100">
                            {formatPaiseToInr(order.totalPaise)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-500 dark:text-stone-400">
                            {formatIST(order.placedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {isManager && tab === "archived" && (
        <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
          {archivedOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
              <Archive className="h-10 w-10 text-stone-300 dark:text-stone-600" />
              <p className="text-sm font-medium text-stone-500 dark:text-stone-400">
                No archived orders.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800">
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Table
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Order #
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Waiter
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Total
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Archived
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {archivedOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="bg-stone-50/60 transition-colors hover:bg-stone-100/70 dark:bg-stone-950/30 dark:hover:bg-stone-800/40"
                    >
                      <td className="px-4 py-3">
                        <Link
                          href={`/orders/${order.id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-stone-200 text-sm font-bold text-stone-700 dark:bg-stone-800 dark:text-stone-300"
                        >
                          {order.tableNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-mono text-xs text-stone-600 underline-offset-2 hover:underline dark:text-stone-400"
                        >
                          {order.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-stone-700 dark:text-stone-300">
                        {order.primaryWaiterName}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-stone-900 dark:text-stone-100">
                        {formatPaiseToInr(order.totalPaise)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-500 dark:text-stone-400">
                        {order.archivedAt ? formatIST(order.archivedAt) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void handleRestoreOrder(order.id, order.tableNumber)
                          }
                          disabled={busyOrderId === order.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {busyOrderId === order.id ? "Restoring…" : "Restore"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {!isManager && tab === "joinable" && (
        <section className="rounded-xl border border-stone-200 bg-white shadow-xs dark:border-stone-800 dark:bg-stone-900">
          {joinableOrders.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
              <UserPlus className="h-10 w-10 text-stone-300 dark:text-stone-600" />
              <p className="text-sm font-medium text-stone-500 dark:text-stone-400">
                No other active orders available to join right now.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800">
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Table
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Order #
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Primary Waiter
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Placed
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {joinableOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="transition-colors hover:bg-stone-50 dark:hover:bg-stone-800/60"
                    >
                      <td className="px-4 py-3">
                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-sm font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                          {order.tableNumber}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-stone-600 dark:text-stone-400">
                        {order.orderNumber}
                      </td>
                      <td className="px-4 py-3">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-stone-700 dark:text-stone-300">
                        {order.primaryWaiterName}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-stone-500 dark:text-stone-400">
                        {formatIST(order.placedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void handleJoinOrder(order.id, order.tableNumber)
                          }
                          disabled={busyOrderId === order.id}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {busyOrderId === order.id
                            ? "Joining…"
                            : "Join Order"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      

      <section className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300">
              <Calendar className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-50">
                Daily Orders CSV Export (IST)
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Exports one row per order line for all authorized orders placed
                on the selected Asia/Kolkata date.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="daily-export-date" className="sr-only">
              Daily export date
            </label>
            <input
              id="daily-export-date"
              type="date"
              value={dailyDate}
              onChange={(e) => setDailyDate(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:ring-2 focus:ring-amber-600/30 focus:outline-none dark:border-stone-700 dark:bg-stone-950 dark:text-stone-50"
            />
            <button
              type="button"
              onClick={() => void handleExportDailyCsv()}
              disabled={exportingDaily || !dailyDate}
              className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-sm font-medium text-stone-700 shadow-xs hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
            >
              <Download className="h-4 w-4" />
              <span>
                {exportingDaily ? "Exporting..." : "Export Daily CSV"}
              </span>
            </button>
          </div>
        </div>
      </section>

      <ConfirmOrderActionDialog
        open={bulkConfirmOpen}
        busy={bulkBusy}
        onClose={() => setBulkConfirmOpen(false)}
        title="Confirm Bulk Status Update"
        description={`Attempt to update ${selectedIds.size} selected ${
          selectedIds.size === 1 ? "order" : "orders"
        } to ${bulkStatus}? Orders that are not eligible for this transition will be rejected individually without blocking valid orders.`}
        confirmLabel={`Update to ${bulkStatus}`}
        confirmVariant={
          bulkStatus === OrderStatus.CANCELLED ? "red" : "amber"
        }
        onConfirm={() => void handleBulkStatusConfirm()}
      />
    </div>
  );
}
