"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  IndianRupee,
  Users,
} from "lucide-react";
import { formatPaiseToInr } from "@/lib/currency";
import type { DashboardAnalyticsDto } from "@/lib/dashboard/service";
import { Role } from "@/generated/prisma/enums";

interface DashboardAnalyticsProps {
  analytics: DashboardAnalyticsDto;
  role: Role;
}

const ROLE_LABELS: Record<Role, string> = {
  [Role.MANAGER]: "Manager",
  [Role.WAITER]: "Waiter",
};

export function DashboardAnalytics({
  analytics,
  role,
}: DashboardAnalyticsProps) {
  const { summary, statusBreakdown, waiterPerformance, fourteenDayTrend } =
    analytics;

  const hasAnyStatusOrders = statusBreakdown.some((s) => s.count > 0);
  const hasAnyTrendOrders = fourteenDayTrend.some((d) => d.servedCount > 0);

  return (
    <div className="space-y-6">
      {/* 4 Summary Cards */}
      <section aria-label="Today's summary metrics">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Open Orders
              </p>
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-stone-900 dark:text-stone-50">
              {summary.openOrdersCount}
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              Active orders not served or cancelled
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Orders Today
              </p>
              <ClipboardList className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-stone-900 dark:text-stone-50">
              {summary.ordersTodayCount}
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              Placed on {analytics.todayIst} (IST)
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Served Today
              </p>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-stone-900 dark:text-stone-50">
              {summary.servedTodayCount}
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              Completed today (IST)
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs dark:border-stone-800 dark:bg-stone-900">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                Revenue Today
              </p>
              <IndianRupee className="h-4 w-4 text-amber-700 dark:text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-stone-900 dark:text-stone-50">
              {formatPaiseToInr(summary.revenueTodayPaise)}
            </p>
            <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
              From orders served today (excl. voided)
            </p>
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Order Status Breakdown */}
        <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">
            Order Status Breakdown
          </h2>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
            Non-archived orders across lifecycle statuses
          </p>

          {!hasAnyStatusOrders ? (
            <div className="mt-6 flex h-64 items-center justify-center rounded-lg border border-dashed border-stone-300 text-sm text-stone-500 dark:border-stone-700 dark:text-stone-400">
              No active orders to display.
            </div>
          ) : (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={statusBreakdown}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: "#78716c" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: "#78716c" }}
                  />
                  <Tooltip />
                  <Legend />
                  <Bar
                    dataKey="count"
                    name="Orders"
                    fill="#d97706"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* 14-Day Order Trend */}
        <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">
            14-Day Served Orders Trend
          </h2>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
            Daily served orders in Asia/Kolkata (including today)
          </p>

          {!hasAnyTrendOrders ? (
            <div className="mt-6 flex h-64 items-center justify-center rounded-lg border border-dashed border-stone-300 text-sm text-stone-500 dark:border-stone-700 dark:text-stone-400">
              No orders served in the last 14 days.
            </div>
          ) : (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={fourteenDayTrend}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#78716c" }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: "#78716c" }}
                  />
                  <Tooltip />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="servedCount"
                    name="Served Orders"
                    stroke="#059669"
                    fill="#a7f3d0"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Waiter Performance */}
      <section className="rounded-xl border border-stone-200 bg-white p-6 shadow-xs dark:border-stone-800 dark:bg-stone-900">
        <div className="mb-4 flex items-center gap-2.5">
          <Users className="h-4 w-4 text-stone-500 dark:text-stone-400" />
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-50">
              {role === Role.MANAGER
                ? "Waiter Performance"
                : "My Performance Summary"}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Deduplicated orders handled (primary ownership and collaboration)
              and served count
            </p>
          </div>
        </div>

        {waiterPerformance.length === 0 ? (
          <p className="py-6 text-center text-sm text-stone-500 dark:text-stone-400">
            No order performance data available yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800">
                  <th className="py-2.5 pr-4 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Staff Member
                  </th>
                  <th className="py-2.5 px-4 text-left text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Role
                  </th>
                  <th className="py-2.5 px-4 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Primary
                  </th>
                  <th className="py-2.5 px-4 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Collaborated
                  </th>
                  <th className="py-2.5 px-4 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Total Handled
                  </th>
                  <th className="py-2.5 pl-4 text-right text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    Served
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {waiterPerformance.map((row) => (
                  <tr key={row.waiterId}>
                    <td className="py-3 pr-4 font-medium text-stone-900 dark:text-stone-100">
                      {row.waiterName}
                    </td>
                    <td className="py-3 px-4 text-xs text-stone-500 dark:text-stone-400">
                      {ROLE_LABELS[row.role]}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-stone-700 dark:text-stone-300">
                      {row.primaryOrdersCount}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-stone-700 dark:text-stone-300">
                      {row.collaboratedOrdersCount}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-stone-900 dark:text-stone-100">
                      {row.ordersHandled}
                    </td>
                    <td className="py-3 pl-4 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {row.ordersServed}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
