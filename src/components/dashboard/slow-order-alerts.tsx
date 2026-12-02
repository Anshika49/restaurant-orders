"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Check,
  Clock,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import type { SlowOrderAlertDto } from "@/lib/dashboard/service";

const POLL_INTERVAL_MS = 30_000;

interface SlowOrderAlertsProps {
  initialAlerts: SlowOrderAlertDto[];
}

export function SlowOrderAlerts({ initialAlerts }: SlowOrderAlertsProps) {
  const [alerts, setAlerts] = useState<SlowOrderAlertDto[]>(initialAlerts);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [acknowledgingIds, setAcknowledgingIds] = useState<Set<string>>(
    new Set()
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const inFlightAckRef = useRef<Set<string>>(new Set());

  const fetchAlerts = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard/alerts", {
        cache: "no-store",
        signal,
      });
      const data = (await res.json().catch(() => ({}))) as {
        alerts?: SlowOrderAlertDto[];
        error?: string;
      };
      if (!res.ok || !data.alerts) {
        setError(data.error ?? "Unable to refresh slow-order alerts.");
        return;
      }
      setAlerts(data.alerts);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError("Network error while checking slow-order alerts.");
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const intervalId = window.setInterval(() => {
      void fetchAlerts(controller.signal);
    }, POLL_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [fetchAlerts]);

  async function handleAcknowledge(alert: SlowOrderAlertDto) {
    if (inFlightAckRef.current.has(alert.orderId)) return;

    inFlightAckRef.current.add(alert.orderId);
    setAcknowledgingIds((prev) => new Set(prev).add(alert.orderId));
    setError(null);
    setStatusMessage(null);

    try {
      const res = await fetch(
        `/api/dashboard/alerts/${alert.orderId}/acknowledge`,
        { method: "POST" }
      );
      const data = (await res.json().catch(() => ({}))) as {
        acknowledged?: boolean;
        alreadyAcknowledged?: boolean;
        error?: string;
      };

      if (!res.ok) {
        setError(data.error ?? "Failed to acknowledge alert.");
        return;
      }

      setAlerts((prev) => prev.filter((a) => a.orderId !== alert.orderId));
      setStatusMessage(
        data.alreadyAcknowledged
          ? `Alert for Table ${alert.tableNumber} (${alert.orderNumber}) was already acknowledged.`
          : `Acknowledged alert for Table ${alert.tableNumber} (${alert.orderNumber}). Reminder will reappear in 10 minutes if still pending.`
      );
    } catch {
      setError("Network error while acknowledging alert.");
    } finally {
      inFlightAckRef.current.delete(alert.orderId);
      setAcknowledgingIds((prev) => {
        const next = new Set(prev);
        next.delete(alert.orderId);
        return next;
      });
    }
  }

  return (
    <section
      aria-labelledby="slow-alerts-heading"
      className={`rounded-xl border p-6 shadow-xs ${
        alerts.length > 0
          ? "border-amber-300 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30"
          : "border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              alerts.length > 0
                ? "bg-amber-200 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200"
                : "bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300"
            }`}
          >
            {alerts.length > 0 ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <Bell className="h-5 w-5" />
            )}
          </span>
          <div>
            <h2
              id="slow-alerts-heading"
              className="text-base font-semibold text-stone-900 dark:text-stone-50"
            >
              Slow-Order Alerts ({alerts.length})
            </h2>
            <p className="text-xs text-stone-600 dark:text-stone-400">
              Orders open longer than 15 minutes before Ready · Auto-refreshes
              every 30s
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void fetchAlerts()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 shadow-xs hover:bg-stone-100 disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200 dark:hover:bg-stone-800"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
          />
          <span>{loading ? "Checking..." : "Refresh"}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-xs text-green-800 dark:border-green-900/60 dark:bg-green-950/40 dark:text-green-300"
        >
          {statusMessage}
        </div>
      )}

      {alerts.length === 0 ? (
        <p className="mt-4 text-sm text-stone-500 dark:text-stone-400">
          No active slow-order alerts right now.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {alerts.map((alert) => {
            const isBusy = acknowledgingIds.has(alert.orderId);
            return (
              <li
                key={alert.orderId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-amber-200 bg-white p-4 shadow-xs dark:border-amber-900/60 dark:bg-stone-900"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                      Table {alert.tableNumber}
                    </span>
                    <span className="font-mono text-xs font-semibold text-stone-800 dark:text-stone-200">
                      {alert.orderNumber}
                    </span>
                    <OrderStatusBadge status={alert.status} />
                    {alert.isReminder ? (
                      <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                        Reminder
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                        New Alert
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 dark:text-stone-400">
                    <span>Waiter: {alert.primaryWaiterName}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                      <Clock className="h-3.5 w-3.5" />
                      {alert.elapsedMinutes} min elapsed
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/orders/${alert.orderId}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 dark:border-stone-700 dark:bg-stone-950 dark:text-stone-200 dark:hover:bg-stone-800"
                  >
                    <span>View Order</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => void handleAcknowledge(alert)}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{isBusy ? "Acknowledging..." : "Acknowledge"}</span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
