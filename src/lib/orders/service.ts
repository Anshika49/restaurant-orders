import {
  Prisma,
  type Order,
  type OrderLine,
  type OrderEvent,
  type OrderCollaborator,
  type User,
} from "@/generated/prisma/client";
import {
  OrderStatus,
  OrderLineStatus,
  OrderEventType,
  Role,
} from "@/generated/prisma/enums";
import { getPrisma } from "@/lib/prisma";
import {
  buildCsv,
  formatIstTimestampForCsv,
  formatPaiseForCsv,
  istDateRangeToUtc,
} from "@/lib/csv";
import {
  calculateOrderTotal,
  canTransitionOrderStatus,
  canUserAccessOrder,
  getAllowedNextStatuses,
  isOrderEditable,
  type OrderLineDto,
  type StaffMemberDto,
} from "@/lib/orders/helpers";

export {
  calculateOrderTotal,
  canTransitionOrderStatus,
  canUserAccessOrder,
  getAllowedNextStatuses,
  isOrderEditable,
};
export type { OrderLineDto, StaffMemberDto };

// ─── DTOs ─────────────────────────────────────────────────────────────────────

export interface OrderEventDto {
  /** BigInt serialised as string */
  id: string;
  orderId: string;
  eventType: OrderEventType;
  actorId: string;
  actor: StaffMemberDto;
  details: unknown;
  createdAt: string;
}

export interface OrderCollaboratorDto {
  orderId: string;
  userId: string;
  addedBy: string;
  addedAt: string;
  user: StaffMemberDto;
}

export interface OrderDto {
  id: string;
  orderNumber: string;
  tableNumber: number;
  primaryWaiterId: string;
  status: OrderStatus;
  placedAt: string;
  servedAt: string | null;
  archivedAt: string | null;
  updatedAt: string;
  lines: OrderLineDto[];
  events: OrderEventDto[];
  collaborators: OrderCollaboratorDto[];
  primaryWaiter: StaffMemberDto;
}

export interface OrderSummaryDto {
  id: string;
  orderNumber: string;
  tableNumber: number;
  status: OrderStatus;
  primaryWaiterId: string;
  primaryWaiterName: string;
  collaboratorNames: string[];
  placedAt: string;
  archivedAt: string | null;
  updatedAt: string;
  lineCount: number;
  totalPaise: number;
}

export interface OrderFilters {
  search?: string;
  tableNumber?: number;
  status?: OrderStatus;
  primaryWaiterId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface WaiterOptionDto {
  id: string;
  name: string;
}

export interface BulkOrderResultItem {
  orderId: string;
  orderNumber: string | null;
  tableNumber: number | null;
  status: "updated" | "rejected";
  message: string;
}

export interface BulkOrderStatusResult {
  updatedCount: number;
  rejectedCount: number;
  results: BulkOrderResultItem[];
}

export interface JoinableOrderSummaryDto {
  id: string;
  orderNumber: string;
  tableNumber: number;
  status: OrderStatus;
  primaryWaiterName: string;
  placedAt: string;
}

// ─── Service Error ─────────────────────────────────────────────────────────────

export class OrderServiceError extends Error {
  readonly code: "BAD_REQUEST" | "NOT_FOUND" | "FORBIDDEN" | "CONFLICT";
  readonly status: number;

  constructor(
    code: "BAD_REQUEST" | "NOT_FOUND" | "FORBIDDEN" | "CONFLICT",
    message: string,
    status: number
  ) {
    super(message);
    this.name = "OrderServiceError";
    this.code = code;
    this.status = status;
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ORDER_FULL_INCLUDE = {
  lines: true,
  events: {
    include: {
      actor: { select: { id: true, name: true, role: true } },
    },
  },
  collaborators: {
    include: {
      user: { select: { id: true, name: true, role: true } },
    },
  },
  primaryWaiter: { select: { id: true, name: true, role: true } },
} as const;

function toOrderLineDto(line: OrderLine): OrderLineDto {
  return {
    id: line.id,
    orderId: line.orderId,
    menuItemId: line.menuItemId,
    itemName: line.itemName,
    unitPricePaise: line.unitPricePaise,
    quantity: line.quantity,
    status: line.status,
    voidReason: line.voidReason,
    voidedAt: line.voidedAt ? line.voidedAt.toISOString() : null,
    voidedBy: line.voidedBy,
    createdBy: line.createdBy,
    createdAt: line.createdAt.toISOString(),
  };
}

function toOrderEventDto(
  event: OrderEvent & { actor: Pick<User, "id" | "name" | "role"> }
): OrderEventDto {
  return {
    id: event.id.toString(),
    orderId: event.orderId,
    eventType: event.eventType,
    actorId: event.actorId,
    actor: {
      id: event.actor.id,
      name: event.actor.name,
      role: event.actor.role,
    },
    details: event.details,
    createdAt: event.createdAt.toISOString(),
  };
}

function toOrderCollaboratorDto(
  col: OrderCollaborator & { user: Pick<User, "id" | "name" | "role"> }
): OrderCollaboratorDto {
  return {
    orderId: col.orderId,
    userId: col.userId,
    addedBy: col.addedBy,
    addedAt: col.addedAt.toISOString(),
    user: {
      id: col.user.id,
      name: col.user.name,
      role: col.user.role,
    },
  };
}

type OrderWithRelations = Order & {
  lines: OrderLine[];
  events: (OrderEvent & { actor: Pick<User, "id" | "name" | "role"> })[];
  collaborators: (OrderCollaborator & {
    user: Pick<User, "id" | "name" | "role">;
  })[];
  primaryWaiter: Pick<User, "id" | "name" | "role">;
};

function toOrderDto(order: OrderWithRelations): OrderDto {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    tableNumber: order.tableNumber,
    primaryWaiterId: order.primaryWaiterId,
    status: order.status,
    placedAt: order.placedAt.toISOString(),
    servedAt: order.servedAt ? order.servedAt.toISOString() : null,
    archivedAt: order.archivedAt ? order.archivedAt.toISOString() : null,
    updatedAt: order.updatedAt.toISOString(),
    lines: [...order.lines]
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      )
      .map(toOrderLineDto),
    events: [...order.events]
      .sort((a, b) => {
        const timeDiff =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        if (timeDiff !== 0) return timeDiff;
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      })
      .map(toOrderEventDto),
    collaborators: [...order.collaborators]
      .sort(
        (a, b) =>
          new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime()
      )
      .map(toOrderCollaboratorDto),
    primaryWaiter: {
      id: order.primaryWaiter.id,
      name: order.primaryWaiter.name,
      role: order.primaryWaiter.role,
    },
  };
}

/** Generates a human-readable unique order number. */
export function generateOrderNumber(): string {
  const timestamp = Date.now();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `ORD-${timestamp}-${suffix}`;
}

// ─── Service Functions ─────────────────────────────────────────────────────────

function buildOrderVisibilityWhere(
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

function buildOrderFiltersWhere(
  filters?: OrderFilters
): Prisma.OrderWhereInput {
  if (!filters) return {};

  const conditions: Prisma.OrderWhereInput[] = [];

  if (filters.search?.trim()) {
    conditions.push({
      orderNumber: { contains: filters.search.trim(), mode: "insensitive" },
    });
  }

  if (filters.tableNumber !== undefined) {
    conditions.push({ tableNumber: filters.tableNumber });
  }

  if (filters.status) {
    conditions.push({ status: filters.status });
  }

  if (filters.primaryWaiterId) {
    conditions.push({ primaryWaiterId: filters.primaryWaiterId });
  }

  if (filters.dateFrom || filters.dateTo) {
    const from = filters.dateFrom ?? filters.dateTo!;
    const to = filters.dateTo ?? filters.dateFrom!;
    if (from > to) {
      throw new OrderServiceError(
        "BAD_REQUEST",
        "Start date cannot be after end date.",
        400
      );
    }
    const range = istDateRangeToUtc(from, to);
    if (!range) {
      throw new OrderServiceError(
        "BAD_REQUEST",
        "Invalid date range.",
        400
      );
    }
    conditions.push({
      placedAt: { gte: range.startUtc, lte: range.endUtc },
    });
  }

  return conditions.length > 0 ? { AND: conditions } : {};
}

/**
 * Lists active (non-archived) orders visible to the authenticated user,
 * optionally filtered by order number, table, status, primary waiter, and IST date range.
 */
export async function listOrders(
  userId: string,
  role: Role,
  filters?: OrderFilters
): Promise<OrderSummaryDto[]> {
  const prisma = getPrisma();

  const orders = await prisma.order.findMany({
    where: {
      archivedAt: null,
      ...buildOrderVisibilityWhere(userId, role),
      ...buildOrderFiltersWhere(filters),
    },
    include: {
      primaryWaiter: { select: { id: true, name: true } },
      collaborators: {
        include: { user: { select: { name: true } } },
        orderBy: { addedAt: "asc" },
      },
      lines: { select: { status: true, unitPricePaise: true, quantity: true } },
      _count: { select: { lines: true } },
    },
    orderBy: [{ placedAt: "desc" }],
  });

  return orders.map((order) => {
    const activeLinesTotal = order.lines
      .filter((l) => l.status === OrderLineStatus.ACTIVE)
      .reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0);

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      status: order.status,
      primaryWaiterId: order.primaryWaiterId,
      primaryWaiterName: order.primaryWaiter.name,
      collaboratorNames: order.collaborators.map((c) => c.user.name),
      placedAt: order.placedAt.toISOString(),
      archivedAt: order.archivedAt ? order.archivedAt.toISOString() : null,
      updatedAt: order.updatedAt.toISOString(),
      lineCount: order._count.lines,
      totalPaise: activeLinesTotal,
    };
  });
}

/**
 * Lists distinct primary waiters for orders visible to the authenticated user.
 */
export async function listOrderWaiters(
  userId: string,
  role: Role
): Promise<WaiterOptionDto[]> {
  const prisma = getPrisma();

  if (role === Role.MANAGER) {
    return prisma.user.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
  }

  const orders = await prisma.order.findMany({
    where: {
      archivedAt: null,
      ...buildOrderVisibilityWhere(userId, role),
    },
    select: {
      primaryWaiter: { select: { id: true, name: true } },
    },
    distinct: ["primaryWaiterId"],
  });

  return orders
    .map((o) => o.primaryWaiter)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Lists archived orders (MANAGER only).
 */
export async function listArchivedOrders(
  role: Role
): Promise<OrderSummaryDto[]> {
  if (role !== Role.MANAGER) {
    throw new OrderServiceError(
      "FORBIDDEN",
      "Only managers can view archived orders.",
      403
    );
  }

  const prisma = getPrisma();
  const orders = await prisma.order.findMany({
    where: { archivedAt: { not: null } },
    include: {
      primaryWaiter: { select: { id: true, name: true } },
      collaborators: {
        include: { user: { select: { name: true } } },
        orderBy: { addedAt: "asc" },
      },
      lines: { select: { status: true, unitPricePaise: true, quantity: true } },
      _count: { select: { lines: true } },
    },
    orderBy: [{ archivedAt: "desc" }, { placedAt: "desc" }],
  });

  return orders.map((order) => {
    const activeLinesTotal = order.lines
      .filter((l) => l.status === OrderLineStatus.ACTIVE)
      .reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0);

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      tableNumber: order.tableNumber,
      status: order.status,
      primaryWaiterId: order.primaryWaiterId,
      primaryWaiterName: order.primaryWaiter.name,
      collaboratorNames: order.collaborators.map((c) => c.user.name),
      placedAt: order.placedAt.toISOString(),
      archivedAt: order.archivedAt ? order.archivedAt.toISOString() : null,
      updatedAt: order.updatedAt.toISOString(),
      lineCount: order._count.lines,
      totalPaise: activeLinesTotal,
    };
  });
}

/**
 * Lists eligible open orders that a Waiter can self-join as a collaborator.
 * Excludes archived orders, SERVED/CANCELLED orders, orders owned by the waiter,
 * and orders the waiter has already joined.
 */
export async function listJoinableOrders(
  userId: string,
  role: Role
): Promise<JoinableOrderSummaryDto[]> {
  if (role !== Role.WAITER) {
    return [];
  }

  const prisma = getPrisma();
  const orders = await prisma.order.findMany({
    where: {
      archivedAt: null,
      status: { notIn: [OrderStatus.SERVED, OrderStatus.CANCELLED] },
      primaryWaiterId: { not: userId },
      collaborators: { none: { userId } },
    },
    select: {
      id: true,
      orderNumber: true,
      tableNumber: true,
      status: true,
      placedAt: true,
      primaryWaiter: { select: { name: true } },
    },
    orderBy: [{ placedAt: "desc" }],
  });

  return orders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    tableNumber: o.tableNumber,
    status: o.status,
    primaryWaiterName: o.primaryWaiter.name,
    placedAt: o.placedAt.toISOString(),
  }));
}

/**
 * Returns a full order with lines, events, collaborators, and primary waiter.
 * Returns null if the order does not exist or the user may not access it.
 */
export async function getOrder(
  id: string,
  userId: string,
  role: Role
): Promise<OrderDto | null> {
  const prisma = getPrisma();

  const order = await prisma.order.findUnique({
    where: { id },
    include: ORDER_FULL_INCLUDE,
  });

  if (!order) return null;
  if (!canUserAccessOrder(order, userId, role)) return null;

  return toOrderDto(order);
}

export interface CreateOrderResult {
  order: OrderDto;
  idempotentReplay: boolean;
}

/**
 * Creates a new order in a single transaction with optional idempotency key.
 * Fetches menu item prices from the DB — never trusts client-supplied prices.
 */
export async function createOrder(
  input: {
    tableNumber: number;
    lines: { menuItemId: string; quantity: number }[];
    idempotencyKey?: string;
  },
  actorId: string
): Promise<CreateOrderResult> {
  const prisma = getPrisma();
  const idempotencyKey = input.idempotencyKey?.trim() || undefined;

  try {
    return await prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        const existing = await tx.order.findUnique({
          where: { idempotencyKey },
          include: ORDER_FULL_INCLUDE,
        });
        if (existing) {
          if (existing.primaryWaiterId !== actorId) {
            throw new OrderServiceError(
              "CONFLICT",
              "Idempotency key is already associated with another staff member.",
              409
            );
          }
          return { order: toOrderDto(existing), idempotentReplay: true };
        }
      }

      const menuItemIds = input.lines.map((l) => l.menuItemId);
      const menuItems = await tx.menuItem.findMany({
        where: { id: { in: menuItemIds }, archivedAt: null, isAvailable: true },
      });

      if (menuItems.length !== menuItemIds.length) {
        const foundIds = new Set(menuItems.map((m) => m.id));
        const missing = menuItemIds.filter((id) => !foundIds.has(id));
        throw new OrderServiceError(
          "BAD_REQUEST",
          `Some items are unavailable or no longer on the menu: ${missing.join(", ")}`,
          400
        );
      }

      const itemMap = new Map(menuItems.map((m) => [m.id, m]));

      const order = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          idempotencyKey: idempotencyKey ?? null,
          tableNumber: input.tableNumber,
          primaryWaiterId: actorId,
          status: OrderStatus.PLACED,
          lines: {
            create: input.lines.map((l) => {
              const item = itemMap.get(l.menuItemId)!;
              return {
                menuItemId: l.menuItemId,
                itemName: item.name,
                unitPricePaise: item.pricePaise,
                quantity: l.quantity,
                status: OrderLineStatus.ACTIVE,
                createdBy: actorId,
              };
            }),
          },
          events: {
            create: {
              eventType: OrderEventType.ORDER_CREATED,
              actorId,
              details: { tableNumber: input.tableNumber },
            },
          },
        },
        include: ORDER_FULL_INCLUDE,
      });

      return { order: toOrderDto(order), idempotentReplay: false };
    });
  } catch (err) {
    if (
      idempotencyKey &&
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      const existing = await prisma.order.findUnique({
        where: { idempotencyKey },
        include: ORDER_FULL_INCLUDE,
      });
      if (existing) {
        if (existing.primaryWaiterId !== actorId) {
          throw new OrderServiceError(
            "CONFLICT",
            "Idempotency key is already associated with another staff member.",
            409
          );
        }
        return { order: toOrderDto(existing), idempotentReplay: true };
      }
    }
    throw err;
  }
}

/**
 * Adds a new line to an existing editable, non-archived order.
 */
export async function addOrderLine(
  orderId: string,
  input: { menuItemId: string; quantity: number },
  actorId: string,
  userId: string,
  role: Role
): Promise<OrderDto> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { collaborators: { select: { userId: true } } },
    });

    if (!order || !canUserAccessOrder(order, userId, role)) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }
    if (order.archivedAt !== null) {
      throw new OrderServiceError(
        "CONFLICT",
        "Archived orders are read-only and cannot be edited.",
        409
      );
    }
    if (!isOrderEditable(order.status)) {
      throw new OrderServiceError(
        "CONFLICT",
        "This order can no longer be edited.",
        409
      );
    }

    const menuItem = await tx.menuItem.findFirst({
      where: { id: input.menuItemId, archivedAt: null, isAvailable: true },
    });
    if (!menuItem) {
      throw new OrderServiceError(
        "BAD_REQUEST",
        "Menu item is unavailable or not found.",
        400
      );
    }

    await tx.orderLine.create({
      data: {
        orderId,
        menuItemId: input.menuItemId,
        itemName: menuItem.name,
        unitPricePaise: menuItem.pricePaise,
        quantity: input.quantity,
        status: OrderLineStatus.ACTIVE,
        createdBy: actorId,
      },
    });

    await tx.orderEvent.create({
      data: {
        orderId,
        eventType: OrderEventType.LINE_ADDED,
        actorId,
        details: {
          menuItemId: input.menuItemId,
          itemName: menuItem.name,
          quantity: input.quantity,
          unitPricePaise: menuItem.pricePaise,
        },
      },
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_FULL_INCLUDE,
    });

    return toOrderDto(updated);
  });
}

/**
 * Updates the quantity of an active order line on a non-archived, editable order.
 */
export async function updateLineQuantity(
  orderId: string,
  lineId: string,
  quantity: number,
  actorId: string,
  userId: string,
  role: Role
): Promise<OrderDto> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        lines: true,
        collaborators: { select: { userId: true } },
      },
    });

    if (!order || !canUserAccessOrder(order, userId, role)) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }
    if (order.archivedAt !== null) {
      throw new OrderServiceError(
        "CONFLICT",
        "Archived orders are read-only and cannot be edited.",
        409
      );
    }
    if (!isOrderEditable(order.status)) {
      throw new OrderServiceError(
        "CONFLICT",
        "This order can no longer be edited.",
        409
      );
    }

    const line = order.lines.find((l) => l.id === lineId);
    if (!line) {
      throw new OrderServiceError("NOT_FOUND", "Order line not found.", 404);
    }
    if (line.status !== OrderLineStatus.ACTIVE) {
      throw new OrderServiceError(
        "CONFLICT",
        "Only active lines can have their quantity changed.",
        409
      );
    }

    const previousQuantity = line.quantity;

    await tx.orderLine.update({
      where: { id: lineId },
      data: { quantity },
    });

    await tx.orderEvent.create({
      data: {
        orderId,
        eventType: OrderEventType.LINE_ADDED,
        actorId,
        details: {
          lineId,
          itemName: line.itemName,
          previousQuantity,
          newQuantity: quantity,
          note: "quantity_updated",
        },
      },
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_FULL_INCLUDE,
    });

    return toOrderDto(updated);
  });
}

/**
 * Voids an active order line on a non-archived, editable order.
 */
export async function voidOrderLine(
  orderId: string,
  lineId: string,
  voidReason: string,
  actorId: string,
  userId: string,
  role: Role
): Promise<OrderDto> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        lines: true,
        collaborators: { select: { userId: true } },
      },
    });

    if (!order || !canUserAccessOrder(order, userId, role)) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }
    if (order.archivedAt !== null) {
      throw new OrderServiceError(
        "CONFLICT",
        "Archived orders are read-only and cannot be edited.",
        409
      );
    }
    if (!isOrderEditable(order.status)) {
      throw new OrderServiceError(
        "CONFLICT",
        "This order can no longer be edited.",
        409
      );
    }

    const line = order.lines.find((l) => l.id === lineId);
    if (!line) {
      throw new OrderServiceError("NOT_FOUND", "Order line not found.", 404);
    }
    if (line.status !== OrderLineStatus.ACTIVE) {
      throw new OrderServiceError(
        "CONFLICT",
        "Only active lines can be voided.",
        409
      );
    }

    const now = new Date();

    await tx.orderLine.update({
      where: { id: lineId },
      data: {
        status: OrderLineStatus.VOIDED,
        voidReason: voidReason.trim(),
        voidedAt: now,
        voidedBy: actorId,
      },
    });

    await tx.orderEvent.create({
      data: {
        orderId,
        eventType: OrderEventType.LINE_VOIDED,
        actorId,
        details: {
          lineId,
          itemName: line.itemName,
          quantity: line.quantity,
          voidReason: voidReason.trim(),
        },
      },
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_FULL_INCLUDE,
    });

    return toOrderDto(updated);
  });
}

// ─── Phase 6: Lifecycle, Collaboration, Archive/Restore ───────────────────────

/**
 * Transitions an order's status using a guarded conditional update.
 * Enforces PLACED -> ACCEPTED -> PREPARING -> READY -> SERVED
 * and cancellation only from PLACED or ACCEPTED.
 */
export async function updateOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
  reason: string | undefined,
  actorId: string,
  role: Role
): Promise<OrderDto> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { collaborators: { select: { userId: true } } },
    });

    if (!order || !canUserAccessOrder(order, actorId, role)) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }

    if (order.archivedAt !== null) {
      throw new OrderServiceError(
        "CONFLICT",
        "Archived orders cannot have their status changed.",
        409
      );
    }

    if (!canTransitionOrderStatus(order.status, nextStatus)) {
      throw new OrderServiceError(
        "CONFLICT",
        `Cannot transition order from ${order.status} to ${nextStatus}.`,
        409
      );
    }

    const now = new Date();
    const updateResult = await tx.order.updateMany({
      where: {
        id: orderId,
        status: order.status,
        archivedAt: null,
      },
      data: {
        status: nextStatus,
        ...(nextStatus === OrderStatus.SERVED ? { servedAt: now } : {}),
      },
    });

    if (updateResult.count === 0) {
      throw new OrderServiceError(
        "CONFLICT",
        "Order status changed concurrently. Please refresh and try again.",
        409
      );
    }

    const trimmedReason = reason?.trim();
    const eventType =
      nextStatus === OrderStatus.SERVED
        ? OrderEventType.ORDER_SERVED
        : OrderEventType.STATUS_CHANGED;

    await tx.orderEvent.create({
      data: {
        orderId,
        eventType,
        actorId,
        details: {
          previousStatus: order.status,
          newStatus: nextStatus,
          ...(trimmedReason ? { reason: trimmedReason } : {}),
        },
      },
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_FULL_INCLUDE,
    });

    return toOrderDto(updated);
  });
}

/**
 * Self-service collaboration: allows an authenticated WAITER to join an eligible
 * non-archived, non-terminal order that they do not already own or collaborate on.
 */
export async function joinOrderAsCollaborator(
  orderId: string,
  actorId: string,
  role: Role
): Promise<OrderDto> {
  if (role !== Role.WAITER) {
    throw new OrderServiceError(
      "FORBIDDEN",
      "Only waiters can join orders as collaborators.",
      403
    );
  }

  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { collaborators: { select: { userId: true } } },
    });

    if (!order) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }

    if (order.archivedAt !== null) {
      throw new OrderServiceError(
        "CONFLICT",
        "Archived orders cannot be joined.",
        409
      );
    }

    if (!isOrderEditable(order.status)) {
      throw new OrderServiceError(
        "CONFLICT",
        "Served or cancelled orders cannot be joined.",
        409
      );
    }

    if (order.primaryWaiterId === actorId) {
      throw new OrderServiceError(
        "BAD_REQUEST",
        "You cannot join your own order as a collaborator.",
        400
      );
    }

    if (order.collaborators.some((c) => c.userId === actorId)) {
      throw new OrderServiceError(
        "CONFLICT",
        "You are already a collaborator on this order.",
        409
      );
    }

    const actor = await tx.user.findUniqueOrThrow({
      where: { id: actorId },
      select: { name: true },
    });

    await tx.orderCollaborator.create({
      data: {
        orderId,
        userId: actorId,
        addedBy: actorId,
      },
    });

    await tx.orderEvent.create({
      data: {
        orderId,
        eventType: OrderEventType.COLLABORATOR_ADDED,
        actorId,
        details: {
          collaboratorId: actorId,
          collaboratorName: actor.name,
        },
      },
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_FULL_INCLUDE,
    });

    return toOrderDto(updated);
  });
}

/**
 * Removes a collaborator from an eligible order.
 * Only the collaborator themselves (leaving) or a MANAGER may remove a collaborator.
 */
export async function removeOrderCollaborator(
  orderId: string,
  targetUserId: string,
  actorId: string,
  role: Role
): Promise<OrderDto> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: { collaborators: { select: { userId: true } } },
    });

    if (!order || !canUserAccessOrder(order, actorId, role)) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }

    if (role !== Role.MANAGER && targetUserId !== actorId) {
      throw new OrderServiceError(
        "FORBIDDEN",
        "You are not authorized to remove other collaborators.",
        403
      );
    }

    if (order.archivedAt !== null) {
      throw new OrderServiceError(
        "CONFLICT",
        "Archived orders cannot be modified.",
        409
      );
    }

    if (!isOrderEditable(order.status)) {
      throw new OrderServiceError(
        "CONFLICT",
        "Served or cancelled orders cannot have collaborators removed.",
        409
      );
    }

    const exists = order.collaborators.some((c) => c.userId === targetUserId);
    if (!exists) {
      throw new OrderServiceError(
        "NOT_FOUND",
        "Collaborator not found on this order.",
        404
      );
    }

    const targetUser = await tx.user.findUnique({
      where: { id: targetUserId },
      select: { name: true },
    });

    const deleteResult = await tx.orderCollaborator.deleteMany({
      where: { orderId, userId: targetUserId },
    });

    if (deleteResult.count === 0) {
      throw new OrderServiceError(
        "CONFLICT",
        "Collaborator was already removed. Please refresh.",
        409
      );
    }

    await tx.orderEvent.create({
      data: {
        orderId,
        eventType: OrderEventType.COLLABORATOR_REMOVED,
        actorId,
        details: {
          collaboratorId: targetUserId,
          collaboratorName: targetUser?.name ?? "Staff Member",
        },
      },
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_FULL_INCLUDE,
    });

    return toOrderDto(updated);
  });
}

/**
 * Archives a SERVED or CANCELLED order (MANAGER only).
 */
export async function archiveOrder(
  orderId: string,
  actorId: string,
  role: Role
): Promise<OrderDto> {
  if (role !== Role.MANAGER) {
    throw new OrderServiceError(
      "FORBIDDEN",
      "Only managers can archive orders.",
      403
    );
  }

  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { id: true, status: true, archivedAt: true },
    });

    if (!order) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }

    if (order.archivedAt !== null) {
      throw new OrderServiceError(
        "CONFLICT",
        "Order is already archived.",
        409
      );
    }

    if (
      order.status !== OrderStatus.SERVED &&
      order.status !== OrderStatus.CANCELLED
    ) {
      throw new OrderServiceError(
        "CONFLICT",
        "Only SERVED or CANCELLED orders can be archived.",
        409
      );
    }

    const updateResult = await tx.order.updateMany({
      where: {
        id: orderId,
        archivedAt: null,
        status: { in: [OrderStatus.SERVED, OrderStatus.CANCELLED] },
      },
      data: { archivedAt: new Date() },
    });

    if (updateResult.count === 0) {
      throw new OrderServiceError(
        "CONFLICT",
        "Order was archived concurrently. Please refresh.",
        409
      );
    }

    await tx.orderEvent.create({
      data: {
        orderId,
        eventType: OrderEventType.ORDER_ARCHIVED,
        actorId,
        details: { status: order.status },
      },
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_FULL_INCLUDE,
    });

    return toOrderDto(updated);
  });
}

/**
 * Restores an archived order (MANAGER only).
 */
export async function restoreOrder(
  orderId: string,
  actorId: string,
  role: Role
): Promise<OrderDto> {
  if (role !== Role.MANAGER) {
    throw new OrderServiceError(
      "FORBIDDEN",
      "Only managers can restore orders.",
      403
    );
  }

  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      select: { id: true, status: true, archivedAt: true },
    });

    if (!order) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }

    if (order.archivedAt === null) {
      throw new OrderServiceError("CONFLICT", "Order is not archived.", 409);
    }

    const updateResult = await tx.order.updateMany({
      where: { id: orderId, archivedAt: { not: null } },
      data: { archivedAt: null },
    });

    if (updateResult.count === 0) {
      throw new OrderServiceError(
        "CONFLICT",
        "Order was restored concurrently. Please refresh.",
        409
      );
    }

    await tx.orderEvent.create({
      data: {
        orderId,
        eventType: OrderEventType.ORDER_RESTORED,
        actorId,
        details: { status: order.status },
      },
    });

    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_FULL_INCLUDE,
    });

    return toOrderDto(updated);
  });
}

// ─── Phase 7: Bulk Status & CSV Exports ───────────────────────────────────────

/**
 * Processes bulk status transitions per-order using updateOrderStatus so each
 * order enforces its own authorization, lifecycle, and atomic event logging.
 */
export async function bulkUpdateOrderStatus(
  orderIds: string[],
  nextStatus: OrderStatus,
  reason: string | undefined,
  actorId: string,
  role: Role
): Promise<BulkOrderStatusResult> {
  const uniqueIds = Array.from(new Set(orderIds));
  const prisma = getPrisma();
  const results: BulkOrderResultItem[] = [];
  let updatedCount = 0;
  let rejectedCount = 0;

  for (const orderId of uniqueIds) {
    try {
      const updated = await updateOrderStatus(
        orderId,
        nextStatus,
        reason,
        actorId,
        role
      );
      updatedCount += 1;
      results.push({
        orderId,
        orderNumber: updated.orderNumber,
        tableNumber: updated.tableNumber,
        status: "updated",
        message: `Updated to ${updated.status}`,
      });
    } catch (err) {
      rejectedCount += 1;
      const message =
        err instanceof OrderServiceError
          ? err.message
          : "Failed to update order status.";

      // Only reveal orderNumber/tableNumber if the user is authorized to access it
      let orderNumber: string | null = null;
      let tableNumber: number | null = null;
      const visible = await prisma.order.findFirst({
        where: {
          id: orderId,
          ...buildOrderVisibilityWhere(actorId, role),
        },
        select: { orderNumber: true, tableNumber: true },
      });
      if (visible) {
        orderNumber = visible.orderNumber;
        tableNumber = visible.tableNumber;
      }

      results.push({
        orderId,
        orderNumber,
        tableNumber,
        status: "rejected",
        message,
      });
    }
  }

  return { updatedCount, rejectedCount, results };
}

/**
 * Generates the Daily Orders CSV for a specific Asia/Kolkata calendar date.
 * Outputs one row per order line with repeated order-level columns, excluding
 * voided lines from financial totals while retaining line history.
 */
export async function exportDailyOrdersCsv(
  dateStr: string,
  userId: string,
  role: Role
): Promise<string> {
  const range = istDateRangeToUtc(dateStr, dateStr);
  if (!range) {
    throw new OrderServiceError("BAD_REQUEST", "Invalid export date.", 400);
  }

  const prisma = getPrisma();
  const orders = await prisma.order.findMany({
    where: {
      placedAt: { gte: range.startUtc, lte: range.endUtc },
      ...buildOrderVisibilityWhere(userId, role),
    },
    include: {
      primaryWaiter: { select: { name: true } },
      lines: { orderBy: { createdAt: "asc" } },
    },
    orderBy: [{ placedAt: "asc" }],
  });

  const headers = [
    "Order Number",
    "Table Number",
    "Order Status",
    "Primary Waiter",
    "Placed At (IST)",
    "Item Name",
    "Line Status",
    "Quantity",
    "Unit Price (INR)",
    "Line Total (INR)",
    "Order Total (INR)",
  ] as const;

  const rows: (string | number)[][] = [];

  for (const order of orders) {
    const orderTotalPaise = order.lines
      .filter((l) => l.status === OrderLineStatus.ACTIVE)
      .reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0);

    const orderBase = [
      order.orderNumber,
      order.tableNumber,
      order.status,
      order.primaryWaiter.name,
      formatIstTimestampForCsv(order.placedAt),
    ];

    if (order.lines.length === 0) {
      rows.push([
        ...orderBase,
        "",
        "",
        0,
        "0.00",
        "0.00",
        formatPaiseForCsv(orderTotalPaise),
      ]);
      continue;
    }

    for (const line of order.lines) {
      const lineTotalPaise =
        line.status === OrderLineStatus.ACTIVE
          ? line.unitPricePaise * line.quantity
          : 0;

      rows.push([
        ...orderBase,
        line.itemName,
        line.status,
        line.quantity,
        formatPaiseForCsv(line.unitPricePaise),
        formatPaiseForCsv(lineTotalPaise),
        formatPaiseForCsv(orderTotalPaise),
      ]);
    }
  }

  return buildCsv(headers, rows);
}

/**
 * Generates the general Filtered Active Orders CSV using the same filters,
 * role-based visibility, and total calculation rules as listOrders.
 */
export async function exportFilteredOrdersCsv(
  userId: string,
  role: Role,
  filters?: OrderFilters
): Promise<string> {
  const orders = await listOrders(userId, role, filters);

  const headers = [
    "Order Number",
    "Table Number",
    "Status",
    "Primary Waiter",
    "Collaborators",
    "Item Count",
    "Total (INR)",
    "Placed At (IST)",
    "Last Updated (IST)",
  ] as const;

  const rows = orders.map((order) => [
    order.orderNumber,
    order.tableNumber,
    order.status,
    order.primaryWaiterName,
    order.collaboratorNames.join(", "),
    order.lineCount,
    formatPaiseForCsv(order.totalPaise),
    formatIstTimestampForCsv(order.placedAt),
    formatIstTimestampForCsv(order.updatedAt),
  ]);

  return buildCsv(headers, rows);
}
