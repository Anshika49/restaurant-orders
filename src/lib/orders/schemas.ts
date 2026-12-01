import { z } from "zod";
import { OrderStatus } from "@/generated/prisma/enums";

export const orderIdSchema = z.string().uuid("Invalid order ID.");

export const orderLineIdSchema = z.string().uuid("Invalid order line ID.");

export const userIdSchema = z.string().uuid("Invalid user ID.");

export const createOrderSchema = z
  .object({
    tableNumber: z
      .number({ error: "Table number must be a number." })
      .int("Table number must be a whole number.")
      .min(1, "Table number must be between 1 and 999.")
      .max(999, "Table number must be between 1 and 999."),
    lines: z
      .array(
        z.object({
          menuItemId: z.string().uuid("Invalid menu item ID."),
          quantity: z
            .number({ error: "Quantity must be a number." })
            .int("Quantity must be a whole number.")
            .min(1, "Quantity must be at least 1."),
        })
      )
      .min(1, "At least one item is required."),
    idempotencyKey: z
      .string()
      .trim()
      .min(8, "Invalid idempotency key.")
      .max(128, "Invalid idempotency key.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.lines.forEach((line, idx) => {
      if (seen.has(line.menuItemId)) {
        ctx.addIssue({
          code: "custom",
          message: "Duplicate menu item in order. Adjust the quantity instead.",
          path: ["lines", idx, "menuItemId"],
        });
      }
      seen.add(line.menuItemId);
    });
  });

export const addOrderLineSchema = z.object({
  menuItemId: z.string().uuid("Invalid menu item ID."),
  quantity: z
    .number({ error: "Quantity must be a number." })
    .int("Quantity must be a whole number.")
    .min(1, "Quantity must be at least 1."),
});

export const updateOrderLineSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_quantity"),
    lineId: z.string().uuid("Invalid line ID."),
    quantity: z
      .number({ error: "Quantity must be a number." })
      .int("Quantity must be a whole number.")
      .min(1, "Quantity must be at least 1."),
  }),
  z.object({
    action: z.literal("void_line"),
    lineId: z.string().uuid("Invalid line ID."),
    voidReason: z.string().trim().min(1, "A void reason is required.").max(500),
  }),
]);

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    OrderStatus.ACCEPTED,
    OrderStatus.PREPARING,
    OrderStatus.READY,
    OrderStatus.SERVED,
    OrderStatus.CANCELLED,
  ]),
  reason: z.string().trim().max(500).optional(),
});
