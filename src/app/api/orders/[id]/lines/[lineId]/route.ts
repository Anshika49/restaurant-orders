import { NextResponse } from "next/server";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import {
  orderIdSchema,
  orderLineIdSchema,
  updateOrderLineSchema,
} from "@/lib/orders/schemas";
import {
  updateLineQuantity,
  voidOrderLine,
  OrderServiceError,
} from "@/lib/orders/service";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; lineId: string }> }
) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  const { id, lineId } = await params;

  const parsedId = orderIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  const parsedLineId = orderLineIdSchema.safeParse(lineId);
  if (!parsedLineId.success) {
    return NextResponse.json({ error: "Invalid line ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateOrderLineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validation failed.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422 }
    );
  }

  try {
    if (parsed.data.action === "update_quantity") {
      const order = await updateLineQuantity(
        parsedId.data,
        parsedLineId.data,
        parsed.data.quantity,
        auth.user.id,
        auth.user.id,
        auth.user.role
      );
      return NextResponse.json({ order });
    } else {
      const order = await voidOrderLine(
        parsedId.data,
        parsedLineId.data,
        parsed.data.voidReason,
        auth.user.id,
        auth.user.id,
        auth.user.role
      );
      return NextResponse.json({ order });
    }
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[PATCH /api/orders/[id]/lines/[lineId]]", err);
    return NextResponse.json(
      { error: "Failed to update order line." },
      { status: 500 }
    );
  }
}
