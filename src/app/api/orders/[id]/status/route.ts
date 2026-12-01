import { NextResponse } from "next/server";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import {
  orderIdSchema,
  updateOrderStatusSchema,
} from "@/lib/orders/schemas";
import { updateOrderStatus, OrderServiceError } from "@/lib/orders/service";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const parsedId = orderIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateOrderStatusSchema.safeParse(body);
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
    const order = await updateOrderStatus(
      parsedId.data,
      parsed.data.status,
      parsed.data.reason,
      auth.user.id,
      auth.user.role
    );
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[PATCH /api/orders/[id]/status]", err);
    return NextResponse.json(
      { error: "Failed to update order status." },
      { status: 500 }
    );
  }
}
