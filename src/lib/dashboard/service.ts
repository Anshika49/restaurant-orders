import type { Prisma } from "@/generated/prisma/client";
import {
  OrderEventType,
  OrderLineStatus,
  OrderStatus,
  Role,
} from "@/generated/prisma/enums";
import { getTodayIstDateString, istDateRangeToUtc } from "@/lib/csv";
import { canUserAccessOrder, OrderServiceError } from "@/lib/orders/service";
import { getPrisma } from "@/lib/prisma";

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const TEN_MINUTES_MS = 10 * 60 * 1000;

const SLOW_ALERT_ELIGIBLE_STATUSES: readonly OrderStatus[] = [
  OrderStatus.PLACED,
  OrderStatus.ACCEPTED,
  OrderStatus.PREPARING,
];

const istDateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const istShortLabelFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "short",
});

// ─── Analytics DTOs ───────────────────────────────────────────────────────────

export interface DashboardSummaryDto {
  openOrdersCount: number;
  ordersTodayCount: number;
  servedTodayCount: number;
  revenueTodayPaise: number;
}

export interface StatusBreakdownItemDto {
  status: OrderStatus;
  label: string;
  count: number;
}

export interface WaiterPerformanceItemDto {
  waiterId: string;
  waiterName: string;
  role: Role;
  ordersHandled: number;
  ordersServed: number;
  primaryOrdersCount: number;
  collaboratedOrdersCount: number;
}

export interface DailyTrendItemDto {
  date: string; // YYYY-MM-DD in Asia/Kolkata
  label: string; // e.g. "02 Dec"
  servedCount: number;
}

export interface DashboardAnalyticsDto {
  todayIst: string;
  summary: DashboardSummaryDto;
  statusBreakdown: StatusBreakdownItemDto[];
  waiterPerformance: WaiterPerformanceItemDto[];
  fourteenDayTrend: DailyTrendItemDto[];
}

// ─── Slow-Order Alert DTOs ────────────────────────────────────────────────────

export interface SlowOrderAlertDto {
  orderId: string;
  orderNumber: string;
  tableNumber: number;
  status: OrderStatus;
  primaryWaiterName: string;
  placedAt: string;
  elapsedMinutes: number;
  isReminder: boolean;
  lastAcknowledgedAt: string | null;
}

export interface AcknowledgeAlertResultDto {
  orderId: string;
  acknowledged: boolean;
  alreadyAcknowledged: boolean;
  alertAcknowledgedAt: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildVisibilityWhere(
  userId: string,
  role: Role
): Prisma.OrderWhereInput {
  if (role === Role.MANAGER) {
    return {};
  }
  return {
    OR: [{ primaryWaiterId: userId }, { collaborators: { some: { userId } } }],
  };
}

function getLast14IstDates(todayIst: string): string[] {
  const [y, m, d] = todayIst.split("-").map(Number);
  const baseUtc = Date.UTC(y, m - 1, d);
  const dates: string[] = [];
  for (let offset = 13; offset >= 0; offset -= 1) {
    const dt = new Date(baseUtc - offset * 24 * 60 * 60 * 1000);
    const year = dt.getUTCFullYear();
    const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const day = String(dt.getUTCDate()).padStart(2, "0");
    dates.push(`${year}-${month}-${day}`);
  }
  return dates;
}

function formatIstShortLabel(dateStr: string): string {
  const dt = new Date(`${dateStr}T12:00:00.000+05:30`);
  return istShortLabelFormatter.format(dt);
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  [OrderStatus.PLACED]: "Placed",
  [OrderStatus.ACCEPTED]: "Accepted",
  [OrderStatus.PREPARING]: "Preparing",
  [OrderStatus.READY]: "Ready",
  [OrderStatus.SERVED]: "Served",
  [OrderStatus.CANCELLED]: "Cancelled",
};

// ─── Dashboard Analytics ──────────────────────────────────────────────────────

/**
 * Computes server-side dashboard analytics for the authenticated user.
 * Excludes archived orders consistently across all metrics, charts, and tables.
 * Uses Asia/Kolkata calendar-day boundaries for all date-based calculations.
 */
export async function getDashboardAnalytics(
  userId: string,
  role: Role
): Promise<DashboardAnalyticsDto> {
  const prisma = getPrisma();
  const visibilityWhere = buildVisibilityWhere(userId, role);

  const todayIst = getTodayIstDateString();
  const todayRange = istDateRangeToUtc(todayIst, todayIst)!;
  const last14Dates = getLast14IstDates(todayIst);
  const fourteenDayRange = istDateRangeToUtc(last14Dates[0], todayIst)!;

  const [
    openOrdersCount,
    ordersTodayCount,
    servedTodayOrders,
    statusGroups,
    waiterOrders,
    served14DayOrders,
  ] = await Promise.all([
    // 1. Open Orders (not SERVED, not CANCELLED, not archived)
    prisma.order.count({
      where: {
        archivedAt: null,
        status: { notIn: [OrderStatus.SERVED, OrderStatus.CANCELLED] },
        ...visibilityWhere,
      },
    }),

    // 2. Orders Today (placed today in Asia/Kolkata, not archived)
    prisma.order.count({
      where: {
        archivedAt: null,
        placedAt: { gte: todayRange.startUtc, lte: todayRange.endUtc },
        ...visibilityWhere,
      },
    }),

    // 3 & 4. Served Today + Revenue Today (servedAt in today's IST bounds, not CANCELLED, not archived)
    prisma.order.findMany({
      where: {
        archivedAt: null,
        status: OrderStatus.SERVED,
        servedAt: { gte: todayRange.startUtc, lte: todayRange.endUtc },
        ...visibilityWhere,
      },
      select: {
        id: true,
        lines: {
          where: {
            status: { in: [OrderLineStatus.ACTIVE, OrderLineStatus.SERVED] },
          },
          select: {
            unitPricePaise: true,
            quantity: true,
          },
        },
      },
    }),

    // 5. Status Breakdown (grouped query)
    prisma.order.groupBy({
      by: ["status"],
      where: {
        archivedAt: null,
        ...visibilityWhere,
      },
      _count: { _all: true },
    }),

    // 6. Waiter Performance (single query, no N+1)
    prisma.order.findMany({
      where: {
        archivedAt: null,
        ...visibilityWhere,
      },
      select: {
        id: true,
        status: true,
        primaryWaiterId: true,
        primaryWaiter: { select: { id: true, name: true, role: true } },
        collaborators: {
          select: {
            userId: true,
            user: { select: { id: true, name: true, role: true } },
          },
        },
      },
    }),

    // 7. 14-day Served Trend (using servedAt, not placedAt)
    prisma.order.findMany({
      where: {
        archivedAt: null,
        status: OrderStatus.SERVED,
        servedAt: {
          gte: fourteenDayRange.startUtc,
          lte: fourteenDayRange.endUtc,
        },
        ...visibilityWhere,
      },
      select: { servedAt: true },
    }),
  ]);

  // Calculate Revenue Today from stored order-line price snapshots
  let revenueTodayPaise = 0;
  for (const order of servedTodayOrders) {
    for (const line of order.lines) {
      revenueTodayPaise += line.unitPricePaise * line.quantity;
    }
  }

  // Build Status Breakdown for all 6 statuses
  const statusCountMap = new Map<OrderStatus, number>();
  for (const group of statusGroups) {
    statusCountMap.set(group.status, group._count._all);
  }
  const statusBreakdown: StatusBreakdownItemDto[] = Object.values(
    OrderStatus
  ).map((status) => ({
    status,
    label: STATUS_LABELS[status],
    count: statusCountMap.get(status) ?? 0,
  }));

  // Build Waiter Performance without double-counting any order per waiter
  interface WaiterAccumulator {
    waiterId: string;
    waiterName: string;
    role: Role;
    handledIds: Set<string>;
    servedIds: Set<string>;
    primaryIds: Set<string>;
    collaboratorIds: Set<string>;
  }
  const waiterMap = new Map<string, WaiterAccumulator>();

  function getOrCreateWaiter(staff: {
    id: string;
    name: string;
    role: Role;
  }): WaiterAccumulator {
    let acc = waiterMap.get(staff.id);
    if (!acc) {
      acc = {
        waiterId: staff.id,
        waiterName: staff.name,
        role: staff.role,
        handledIds: new Set<string>(),
        servedIds: new Set<string>(),
        primaryIds: new Set<string>(),
        collaboratorIds: new Set<string>(),
      };
      waiterMap.set(staff.id, acc);
    }
    return acc;
  }

  for (const order of waiterOrders) {
    // For WAITER role, only include the authenticated waiter's own row
    if (role === Role.WAITER) {
      const isPrimary = order.primaryWaiterId === userId;
      const colMatch = order.collaborators.find((c) => c.userId === userId);
      if (isPrimary) {
        const acc = getOrCreateWaiter(order.primaryWaiter);
        acc.handledIds.add(order.id);
        acc.primaryIds.add(order.id);
        if (order.status === OrderStatus.SERVED) acc.servedIds.add(order.id);
      } else if (colMatch) {
        const acc = getOrCreateWaiter(colMatch.user);
        acc.handledIds.add(order.id);
        acc.collaboratorIds.add(order.id);
        if (order.status === OrderStatus.SERVED) acc.servedIds.add(order.id);
      }
      continue;
    }

    // MANAGER: track primary waiter and all collaborators
    const primaryAcc = getOrCreateWaiter(order.primaryWaiter);
    primaryAcc.handledIds.add(order.id);
    primaryAcc.primaryIds.add(order.id);
    if (order.status === OrderStatus.SERVED) {
      primaryAcc.servedIds.add(order.id);
    }

    for (const col of order.collaborators) {
      const colAcc = getOrCreateWaiter(col.user);
      colAcc.handledIds.add(order.id);
      // Only mark collaboratorIds if not already primary owner of this order
      if (col.userId !== order.primaryWaiterId) {
        colAcc.collaboratorIds.add(order.id);
      }
      if (order.status === OrderStatus.SERVED) {
        colAcc.servedIds.add(order.id);
      }
    }
  }

  const waiterPerformance: WaiterPerformanceItemDto[] = Array.from(
    waiterMap.values()
  )
    .map((acc) => ({
      waiterId: acc.waiterId,
      waiterName: acc.waiterName,
      role: acc.role,
      ordersHandled: acc.handledIds.size,
      ordersServed: acc.servedIds.size,
      primaryOrdersCount: acc.primaryIds.size,
      collaboratedOrdersCount: acc.collaboratorIds.size,
    }))
    .sort((a, b) => {
      if (b.ordersHandled !== a.ordersHandled) {
        return b.ordersHandled - a.ordersHandled;
      }
      return a.waiterName.localeCompare(b.waiterName);
    });

  // Build 14-day Served Trend in Asia/Kolkata
  const trendMap = new Map<string, number>();
  for (const dateStr of last14Dates) {
    trendMap.set(dateStr, 0);
  }
  for (const order of served14DayOrders) {
    if (!order.servedAt) continue;
    const istKey = istDateKeyFormatter.format(order.servedAt);
    if (trendMap.has(istKey)) {
      trendMap.set(istKey, (trendMap.get(istKey) ?? 0) + 1);
    }
  }

  const fourteenDayTrend: DailyTrendItemDto[] = last14Dates.map((dateStr) => ({
    date: dateStr,
    label: formatIstShortLabel(dateStr),
    servedCount: trendMap.get(dateStr) ?? 0,
  }));

  return {
    todayIst,
    summary: {
      openOrdersCount,
      ordersTodayCount,
      servedTodayCount: servedTodayOrders.length,
      revenueTodayPaise,
    },
    statusBreakdown,
    waiterPerformance,
    fourteenDayTrend,
  };
}

// ─── Slow-Order Alerts ────────────────────────────────────────────────────────

/**
 * Returns active slow-order alerts visible to the authenticated user.
 * Eligible orders:
 * - Non-archived
 * - Status in PLACED, ACCEPTED, or PREPARING (not READY, SERVED, CANCELLED)
 * - placedAt > 15 minutes ago (server UTC time)
 * - Either never acknowledged OR >= 10 minutes since most recent acknowledgement
 */
export async function listSlowOrderAlerts(
  userId: string,
  role: Role
): Promise<SlowOrderAlertDto[]> {
  const prisma = getPrisma();
  const now = new Date();
  const fifteenMinsAgo = new Date(now.getTime() - FIFTEEN_MINUTES_MS);
  const tenMinsAgo = new Date(now.getTime() - TEN_MINUTES_MS);

  const orders = await prisma.order.findMany({
    where: {
      archivedAt: null,
      status: { in: [...SLOW_ALERT_ELIGIBLE_STATUSES] },
      placedAt: { lt: fifteenMinsAgo },
      OR: [
        { alertAcknowledgedAt: null },
        { alertAcknowledgedAt: { lte: tenMinsAgo } },
      ],
      ...buildVisibilityWhere(userId, role),
    },
    select: {
      id: true,
      orderNumber: true,
      tableNumber: true,
      status: true,
      placedAt: true,
      alertAcknowledgedAt: true,
      primaryWaiter: { select: { name: true } },
    },
    orderBy: [{ placedAt: "asc" }],
  });

  return orders.map((order) => {
    const elapsedMinutes = Math.floor(
      (now.getTime() - order.placedAt.getTime()) / 60_000
    );
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      status: order.status,
      primaryWaiterName: order.primaryWaiter.name,
      placedAt: order.placedAt.toISOString(),
      elapsedMinutes,
      isReminder: order.alertAcknowledgedAt !== null,
      lastAcknowledgedAt: order.alertAcknowledgedAt
        ? order.alertAcknowledgedAt.toISOString()
        : null,
    };
  });
}

/**
 * Acknowledges a slow-order alert transactionally with duplicate-click protection.
 * Prevents duplicate ALERT_ACKNOWLEDGED events if already acknowledged within
 * the current 10-minute reminder window or via concurrent requests.
 */
export async function acknowledgeSlowOrderAlert(
  orderId: string,
  actorId: string,
  role: Role
): Promise<AcknowledgeAlertResultDto> {
  const prisma = getPrisma();
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        status: true,
        placedAt: true,
        archivedAt: true,
        alertAcknowledgedAt: true,
        primaryWaiterId: true,
        collaborators: { select: { userId: true } },
      },
    });

    if (!order || !canUserAccessOrder(order, actorId, role)) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }

    if (order.archivedAt !== null) {
      throw new OrderServiceError(
        "CONFLICT",
        "Archived orders cannot have alerts acknowledged.",
        409
      );
    }

    if (!SLOW_ALERT_ELIGIBLE_STATUSES.includes(order.status)) {
      throw new OrderServiceError(
        "CONFLICT",
        "Order is no longer eligible for slow-order alerts.",
        409
      );
    }

    const elapsedMs = now.getTime() - order.placedAt.getTime();
    if (elapsedMs <= FIFTEEN_MINUTES_MS) {
      throw new OrderServiceError(
        "CONFLICT",
        "Order has not exceeded the 15-minute slow-order threshold.",
        409
      );
    }

    // Idempotent guard: if acknowledged less than 10 minutes ago, do not create duplicate event
    if (
      order.alertAcknowledgedAt !== null &&
      now.getTime() - order.alertAcknowledgedAt.getTime() < TEN_MINUTES_MS
    ) {
      return {
        orderId: order.id,
        acknowledged: true,
        alreadyAcknowledged: true,
        alertAcknowledgedAt: order.alertAcknowledgedAt.toISOString(),
      };
    }

    const updateResult = await tx.order.updateMany({
      where: {
        id: orderId,
        archivedAt: null,
        status: { in: [...SLOW_ALERT_ELIGIBLE_STATUSES] },
        alertAcknowledgedAt: order.alertAcknowledgedAt,
      },
      data: { alertAcknowledgedAt: now },
    });

    if (updateResult.count === 0) {
      const latest = await tx.order.findUnique({
        where: { id: orderId },
        select: { alertAcknowledgedAt: true },
      });
      return {
        orderId: order.id,
        acknowledged: true,
        alreadyAcknowledged: true,
        alertAcknowledgedAt: (
          latest?.alertAcknowledgedAt ?? now
        ).toISOString(),
      };
    }

    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        eventType: OrderEventType.ALERT_ACKNOWLEDGED,
        actorId,
        details: {
          elapsedMinutes: Math.floor(elapsedMs / 60_000),
          isReminderAck: order.alertAcknowledgedAt !== null,
        },
      },
    });

    return {
      orderId: order.id,
      acknowledged: true,
      alreadyAcknowledged: false,
      alertAcknowledgedAt: now.toISOString(),
    };
  });
}
