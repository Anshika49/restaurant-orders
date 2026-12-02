import { z } from "zod";
import { parseInrToPaise } from "@/lib/currency";

const menuItemNameSchema = z
  .string()
  .trim()
  .min(1, "Item name is required.")
  .max(120, "Item name must be 120 characters or fewer.");

const priceInrSchema = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    const parsed = parseInrToPaise(value);
    if (!parsed.ok) {
      ctx.addIssue({
        code: "custom",
        message: parsed.error,
      });
      return z.NEVER;
    }
    return parsed.pricePaise;
  });

export const menuItemIdSchema = z
  .string()
  .uuid("Invalid menu item identifier.");

export const createMenuItemSchema = z.object({
  name: menuItemNameSchema,
  pricePaise: priceInrSchema,
  isAvailable: z.boolean().optional().default(true),
});

export const patchMenuItemSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update"),
    name: menuItemNameSchema,
    pricePaise: priceInrSchema,
  }),
  z.object({
    action: z.literal("set_availability"),
    isAvailable: z.boolean(),
  }),
  z.object({
    action: z.literal("archive"),
  }),
  z.object({
    action: z.literal("restore"),
  }),
]);

export const bulkMenuActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_price"),
    itemIds: z
      .array(z.string().uuid("Invalid menu item identifier."))
      .min(1, "Select at least one menu item.")
      .max(100, "Cannot process more than 100 menu items at once.")
      .optional(),
    priceInr: z.union([z.string(), z.number()]).optional(),
    items: z
      .array(
        z.object({
          id: z.string().uuid("Invalid menu item identifier."),
          priceInr: z.union([z.string(), z.number()]),
        })
      )
      .min(1, "Select at least one menu item.")
      .max(100, "Cannot process more than 100 menu items at once.")
      .optional(),
  }),
  z.object({
    action: z.literal("set_availability"),
    itemIds: z
      .array(z.string().uuid("Invalid menu item identifier."))
      .min(1, "Select at least one menu item.")
      .max(100, "Cannot process more than 100 menu items at once."),
    isAvailable: z.boolean(),
  }),
]);

export type CreateMenuItemPayload = z.input<typeof createMenuItemSchema>;
export type PatchMenuItemPayload = z.input<typeof patchMenuItemSchema>;
export type BulkMenuActionPayload = z.input<typeof bulkMenuActionSchema>;
