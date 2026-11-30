import type { MenuItem } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/prisma";

export interface MenuItemDto {
  id: string;
  name: string;
  pricePaise: number;
  isAvailable: boolean;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export class MenuServiceError extends Error {
  readonly code: "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT";
  readonly status: number;

  constructor(
    code: "BAD_REQUEST" | "NOT_FOUND" | "CONFLICT",
    message: string,
    status: number
  ) {
    super(message);
    this.name = "MenuServiceError";
    this.code = code;
    this.status = status;
  }
}

function toMenuItemDto(item: MenuItem): MenuItemDto {
  return {
    id: item.id,
    name: item.name,
    pricePaise: item.pricePaise,
    isAvailable: item.isAvailable,
    archivedAt: item.archivedAt ? item.archivedAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

/**
 * Returns non-archived menu items ordered with available items first and
 * unavailable items at the bottom, sorted alphabetically within each group.
 */
export async function listActiveMenuItems(): Promise<MenuItemDto[]> {
  const prisma = getPrisma();
  const items = await prisma.menuItem.findMany({
    where: { archivedAt: null },
    orderBy: [{ isAvailable: "desc" }, { name: "asc" }],
  });
  return items.map(toMenuItemDto);
}

/**
 * Returns archived menu items ordered by most recently archived first.
 */
export async function listArchivedMenuItems(): Promise<MenuItemDto[]> {
  const prisma = getPrisma();
  const items = await prisma.menuItem.findMany({
    where: { archivedAt: { not: null } },
    orderBy: [{ archivedAt: "desc" }, { name: "asc" }],
  });
  return items.map(toMenuItemDto);
}

/**
 * Returns only non-archived, available items eligible for new order lines.
 */
export async function listOrderableMenuItems(): Promise<MenuItemDto[]> {
  const prisma = getPrisma();
  const items = await prisma.menuItem.findMany({
    where: { archivedAt: null, isAvailable: true },
    orderBy: [{ name: "asc" }],
  });
  return items.map(toMenuItemDto);
}

export function isMenuItemOrderable(
  item: Pick<MenuItemDto, "archivedAt" | "isAvailable">
): boolean {
  return item.archivedAt === null && item.isAvailable;
}

export async function createMenuItem(input: {
  name: string;
  pricePaise: number;
  isAvailable?: boolean;
}): Promise<MenuItemDto> {
  const prisma = getPrisma();
  const trimmedName = input.name.trim();

  if (!trimmedName) {
    throw new MenuServiceError(
      "BAD_REQUEST",
      "Item name is required.",
      400
    );
  }

  if (!Number.isInteger(input.pricePaise) || input.pricePaise <= 0) {
    throw new MenuServiceError(
      "BAD_REQUEST",
      "Price must be a positive integer in paise.",
      400
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    return tx.menuItem.create({
      data: {
        name: trimmedName,
        pricePaise: input.pricePaise,
        isAvailable: input.isAvailable ?? true,
      },
    });
  });

  return toMenuItemDto(created);
}

export async function updateMenuItem(
  id: string,
  input: { name: string; pricePaise: number }
): Promise<MenuItemDto> {
  const prisma = getPrisma();
  const trimmedName = input.name.trim();

  if (!trimmedName) {
    throw new MenuServiceError(
      "BAD_REQUEST",
      "Item name is required.",
      400
    );
  }

  if (!Number.isInteger(input.pricePaise) || input.pricePaise <= 0) {
    throw new MenuServiceError(
      "BAD_REQUEST",
      "Price must be a positive integer in paise.",
      400
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.menuItem.findUnique({ where: { id } });
    if (!existing) {
      throw new MenuServiceError("NOT_FOUND", "Menu item not found.", 404);
    }
    if (existing.archivedAt !== null) {
      throw new MenuServiceError(
        "CONFLICT",
        "Archived menu items cannot be edited. Restore the item first.",
        409
      );
    }

    return tx.menuItem.update({
      where: { id },
      data: {
        name: trimmedName,
        pricePaise: input.pricePaise,
      },
    });
  });

  return toMenuItemDto(updated);
}

export async function setMenuItemAvailability(
  id: string,
  isAvailable: boolean
): Promise<MenuItemDto> {
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.menuItem.findUnique({ where: { id } });
    if (!existing) {
      throw new MenuServiceError("NOT_FOUND", "Menu item not found.", 404);
    }
    if (existing.archivedAt !== null) {
      throw new MenuServiceError(
        "CONFLICT",
        "Archived menu items cannot change availability. Restore the item first.",
        409
      );
    }

    return tx.menuItem.update({
      where: { id },
      data: { isAvailable },
    });
  });

  return toMenuItemDto(updated);
}

export async function archiveMenuItem(id: string): Promise<MenuItemDto> {
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.menuItem.findUnique({ where: { id } });
    if (!existing) {
      throw new MenuServiceError("NOT_FOUND", "Menu item not found.", 404);
    }
    if (existing.archivedAt !== null) {
      throw new MenuServiceError(
        "CONFLICT",
        "Menu item is already archived.",
        409
      );
    }

    return tx.menuItem.update({
      where: { id },
      data: { archivedAt: new Date() },
    });
  });

  return toMenuItemDto(updated);
}

export async function restoreMenuItem(id: string): Promise<MenuItemDto> {
  const prisma = getPrisma();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.menuItem.findUnique({ where: { id } });
    if (!existing) {
      throw new MenuServiceError("NOT_FOUND", "Menu item not found.", 404);
    }
    if (existing.archivedAt === null) {
      throw new MenuServiceError(
        "CONFLICT",
        "Menu item is not archived.",
        409
      );
    }

    return tx.menuItem.update({
      where: { id },
      data: { archivedAt: null },
    });
  });

  return toMenuItemDto(updated);
}
