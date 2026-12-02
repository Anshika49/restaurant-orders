import type { MenuItem } from "@/generated/prisma/client";
import { parseInrToPaise } from "@/lib/currency";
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

// ─── Phase 7: Bulk Menu Operations ────────────────────────────────────────────

export interface BulkMenuResultItem {
  itemId: string;
  itemName: string;
  status: "updated" | "rejected";
  message: string;
  item?: MenuItemDto;
}

export interface BulkMenuResult {
  updatedCount: number;
  rejectedCount: number;
  results: BulkMenuResultItem[];
}

/**
 * Bulk updates menu item prices with per-item validation and partial success.
 * Archived or missing items, or items with invalid/negative prices, are rejected
 * individually without blocking valid items.
 */
export async function bulkSetMenuPrices(
  entries: { id: string; priceInr: string | number | undefined }[]
): Promise<BulkMenuResult> {
  const prisma = getPrisma();
  const seen = new Set<string>();
  const uniqueEntries = entries.filter((e) => {
    if (seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });

  const existingItems = await prisma.menuItem.findMany({
    where: { id: { in: uniqueEntries.map((e) => e.id) } },
  });
  const itemMap = new Map(existingItems.map((item) => [item.id, item]));

  const results: BulkMenuResultItem[] = [];
  let updatedCount = 0;
  let rejectedCount = 0;

  for (const entry of uniqueEntries) {
    const existing = itemMap.get(entry.id);
    if (!existing) {
      rejectedCount += 1;
      results.push({
        itemId: entry.id,
        itemName: "Unknown item",
        status: "rejected",
        message: "Menu item not found.",
      });
      continue;
    }

    if (existing.archivedAt !== null) {
      rejectedCount += 1;
      results.push({
        itemId: existing.id,
        itemName: existing.name,
        status: "rejected",
        message: "Archived menu items cannot be modified.",
      });
      continue;
    }

    const parsedPrice =
      entry.priceInr === undefined
        ? ({ ok: false, error: "Price in INR is required." } as const)
        : parseInrToPaise(entry.priceInr);

    if (!parsedPrice.ok) {
      rejectedCount += 1;
      results.push({
        itemId: existing.id,
        itemName: existing.name,
        status: "rejected",
        message: parsedPrice.error,
      });
      continue;
    }

    try {
      const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.menuItem.updateMany({
          where: { id: existing.id, archivedAt: null },
          data: { pricePaise: parsedPrice.pricePaise },
        });
        if (result.count === 0) {
          throw new MenuServiceError(
            "CONFLICT",
            "Archived menu items cannot be modified.",
            409
          );
        }
        return tx.menuItem.findUniqueOrThrow({ where: { id: existing.id } });
      });

      updatedCount += 1;
      results.push({
        itemId: updated.id,
        itemName: updated.name,
        status: "updated",
        message: "Updated successfully",
        item: toMenuItemDto(updated),
      });
    } catch (err) {
      rejectedCount += 1;
      results.push({
        itemId: existing.id,
        itemName: existing.name,
        status: "rejected",
        message:
          err instanceof MenuServiceError
            ? err.message
            : "Unable to update price.",
      });
    }
  }

  return { updatedCount, rejectedCount, results };
}

/**
 * Bulk updates menu item availability with per-item validation and partial success.
 * Archived or missing items are rejected individually without blocking valid items.
 */
export async function bulkSetMenuAvailability(
  itemIds: string[],
  isAvailable: boolean
): Promise<BulkMenuResult> {
  const prisma = getPrisma();
  const uniqueIds = Array.from(new Set(itemIds));

  const existingItems = await prisma.menuItem.findMany({
    where: { id: { in: uniqueIds } },
  });
  const itemMap = new Map(existingItems.map((item) => [item.id, item]));

  const results: BulkMenuResultItem[] = [];
  let updatedCount = 0;
  let rejectedCount = 0;

  for (const id of uniqueIds) {
    const existing = itemMap.get(id);
    if (!existing) {
      rejectedCount += 1;
      results.push({
        itemId: id,
        itemName: "Unknown item",
        status: "rejected",
        message: "Menu item not found.",
      });
      continue;
    }

    if (existing.archivedAt !== null) {
      rejectedCount += 1;
      results.push({
        itemId: existing.id,
        itemName: existing.name,
        status: "rejected",
        message: "Archived menu items cannot change availability.",
      });
      continue;
    }

    try {
      const updated = await prisma.$transaction(async (tx) => {
        const result = await tx.menuItem.updateMany({
          where: { id: existing.id, archivedAt: null },
          data: { isAvailable },
        });
        if (result.count === 0) {
          throw new MenuServiceError(
            "CONFLICT",
            "Archived menu items cannot change availability.",
            409
          );
        }
        return tx.menuItem.findUniqueOrThrow({ where: { id: existing.id } });
      });

      updatedCount += 1;
      results.push({
        itemId: updated.id,
        itemName: updated.name,
        status: "updated",
        message: isAvailable
          ? "Marked available successfully"
          : "Marked unavailable successfully",
        item: toMenuItemDto(updated),
      });
    } catch (err) {
      rejectedCount += 1;
      results.push({
        itemId: existing.id,
        itemName: existing.name,
        status: "rejected",
        message:
          err instanceof MenuServiceError
            ? err.message
            : "Unable to update availability.",
      });
    }
  }

  return { updatedCount, rejectedCount, results };
}
