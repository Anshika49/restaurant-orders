import type {
  Order,
  OrderLine,
  OrderEvent,
  OrderCollaborator,
  User,
} from "@/generated/prisma/client";
import {
  OrderStatus,
  OrderLineStatus,
  OrderEventType,
  Role,
} from "@/generated/prisma/enums";
import { getPrisma } from "@/lib/prisma";

// ─── DTOs ─────────────────────────────────────────────────────────────────────

export interface OrderLineDto {
  id: string;
  orderId: string;
  menuItemId: string;
  itemName: string;
  unitPricePaise: number;
  quantity: number;
  status: OrderLineStatus;
  voidReason: string | null;
  voidedAt: string | null;
  voidedBy: string | null;
  createdBy: string;
  createdAt: string;
}

export interface OrderEventDto {
  /** BigInt serialised as string */
  id: string;
  orderId: string;
  eventType: OrderEventType;
  actorId: string;
  details: unknown;
  createdAt: string;
}

export interface OrderCollaboratorDto {
  orderId: string;
  userId: string;
  addedBy: string;
  addedAt: string;
}

export interface PrimaryWaiterDto {
  id: string;
  name: string;
  role: Role;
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
  primaryWaiter: PrimaryWaiterDto;
}

export interface OrderSummaryDto {
  id: string;
  orderNumber: string;
  tableNumber: number;
  status: OrderStatus;
  primaryWaiterId: string;
  primaryWaiterName: string;
  placedAt: string;
  updatedAt: string;
  lineCount: number;
  totalPaise: number;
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

function toOrderEventDto(event: OrderEvent): OrderEventDto {
  return {
    id: event.id.toString(),
    orderId: event.orderId,
    eventType: event.eventType,
    actorId: event.actorId,
    details: event.details,
    createdAt: event.createdAt.toISOString(),
  };
}

function toOrderCollaboratorDto(col: OrderCollaborator): OrderCollaboratorDto {
  return {
    orderId: col.orderId,
    userId: col.userId,
    addedBy: col.addedBy,
    addedAt: col.addedAt.toISOString(),
  };
}

type OrderWithRelations = Order & {
  lines: OrderLine[];
  events: OrderEvent[];
  collaborators: OrderCollaborator[];
  primaryWaiter: User;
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
    lines: order.lines
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      )
      .map(toOrderLineDto),
    events: order.events
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      )
      .map(toOrderEventDto),
    collaborators: order.collaborators.map(toOrderCollaboratorDto),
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

/** Calculates total paise for ACTIVE (non-voided) lines only. */
export function calculateOrderTotal(lines: OrderLineDto[]): number {
  return lines
    .filter((l) => l.status === OrderLineStatus.ACTIVE)
    .reduce((sum, l) => sum + l.unitPricePaise * l.quantity, 0);
}

/** Returns true if an order can still be edited (not yet served or cancelled). */
export function isOrderEditable(status: OrderStatus): boolean {
  return status !== OrderStatus.SERVED && status !== OrderStatus.CANCELLED;
}

/**
 * Returns true if the user is allowed to view or modify an order.
 * MANAGERs always have access. WAITERs must be the primary waiter or a collaborator.
 */
export function canUserAccessOrder(
  order: { primaryWaiterId: string; collaborators: { userId: string }[] },
  userId: string,
  role: Role
): boolean {
  if (role === Role.MANAGER) return true;
  if (order.primaryWaiterId === userId) return true;
  return order.collaborators.some((c) => c.userId === userId);
}

// ─── Service Functions ─────────────────────────────────────────────────────────

/**
 * Lists orders visible to the authenticated user.
 * - MANAGER: all non-archived orders.
 * - WAITER: orders where they are the primary waiter or a collaborator.
 */
export async function listOrders(
  userId: string,
  role: Role
): Promise<OrderSummaryDto[]> {
  const prisma = getPrisma();

  const isManager = role === Role.MANAGER;

  const orders = await prisma.order.findMany({
    where: isManager
      ? { archivedAt: null }
      : {
          archivedAt: null,
          OR: [
            { primaryWaiterId: userId },
            { collaborators: { some: { userId } } },
          ],
        },
    include: {
      primaryWaiter: { select: { id: true, name: true } },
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
      placedAt: order.placedAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      lineCount: order._count.lines,
      totalPaise: activeLinesTotal,
    };
  });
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
    include: {
      lines: true,
      events: true,
      collaborators: true,
      primaryWaiter: true,
    },
  });

  if (!order) return null;
  if (!canUserAccessOrder(order, userId, role)) return null;

  return toOrderDto(order);
}

/**
 * Creates a new order in a single transaction.
 * Fetches menu item prices from the DB — never trusts client-supplied prices.
 */
export async function createOrder(
  input: { tableNumber: number; lines: { menuItemId: string; quantity: number }[] },
  actorId: string
): Promise<OrderDto> {
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    // Verify all requested menu items are orderable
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
      include: {
        lines: true,
        events: true,
        collaborators: true,
        primaryWaiter: true,
      },
    });

    return toOrderDto(order);
  });
}

/**
 * Adds a new line to an existing editable order.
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
      include: { lines: true, events: true, collaborators: true, primaryWaiter: true },
    });

    if (!order) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }
    if (!canUserAccessOrder(order, userId, role)) {
      throw new OrderServiceError("FORBIDDEN", "Access denied.", 403);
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
      include: { lines: true, events: true, collaborators: true, primaryWaiter: true },
    });

    return toOrderDto(updated);
  });
}

/**
 * Updates the quantity of an active order line.
 *
 * NOTE: No LINE_QUANTITY_CHANGED event type exists in the schema.
 * This operation uses LINE_ADDED as the closest available event type.
 * A proper LINE_QUANTITY_CHANGED event type should be added to the schema
 * in a future migration.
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
      include: { lines: true, events: true, collaborators: true, primaryWaiter: true },
    });

    if (!order) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }
    if (!canUserAccessOrder(order, userId, role)) {
      throw new OrderServiceError("FORBIDDEN", "Access denied.", 403);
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

    // LINE_QUANTITY_CHANGED does not exist; using LINE_ADDED as a workaround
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
      include: { lines: true, events: true, collaborators: true, primaryWaiter: true },
    });

    return toOrderDto(updated);
  });
}

/**
 * Voids an active order line, requiring a reason.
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
      include: { lines: true, events: true, collaborators: true, primaryWaiter: true },
    });

    if (!order) {
      throw new OrderServiceError("NOT_FOUND", "Order not found.", 404);
    }
    if (!canUserAccessOrder(order, userId, role)) {
      throw new OrderServiceError("FORBIDDEN", "Access denied.", 403);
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
      include: { lines: true, events: true, collaborators: true, primaryWaiter: true },
    });

    return toOrderDto(updated);
  });
}
