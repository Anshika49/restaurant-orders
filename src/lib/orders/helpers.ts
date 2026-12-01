import {
  OrderLineStatus,
  OrderStatus,
  Role,
} from "@/generated/prisma/enums";

export interface StaffMemberDto {
  id: string;
  name: string;
  role: Role;
}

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

const ALLOWED_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> =
  {
    [OrderStatus.PLACED]: [OrderStatus.ACCEPTED, OrderStatus.CANCELLED],
    [OrderStatus.ACCEPTED]: [OrderStatus.PREPARING, OrderStatus.CANCELLED],
    [OrderStatus.PREPARING]: [OrderStatus.READY],
    [OrderStatus.READY]: [OrderStatus.SERVED],
    [OrderStatus.SERVED]: [],
    [OrderStatus.CANCELLED]: [],
  };

export function getAllowedNextStatuses(
  status: OrderStatus
): readonly OrderStatus[] {
  return ALLOWED_STATUS_TRANSITIONS[status] ?? [];
}

export function canTransitionOrderStatus(
  current: OrderStatus,
  next: OrderStatus
): boolean {
  return getAllowedNextStatuses(current).includes(next);
}

/** Calculates total paise for ACTIVE (non-voided) lines only. */
export function calculateOrderTotal(
  lines: Pick<OrderLineDto, "status" | "unitPricePaise" | "quantity">[]
): number {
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
