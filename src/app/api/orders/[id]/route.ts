import { NextResponse } from "next/server";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import { orderIdSchema } from "@/lib/orders/schemas";
import { getOrder, OrderServiceError } from "@/lib/orders/service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const parsed = orderIdSchema.safeParse(id);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  try {
    const order = await getOrder(parsed.data, auth.user.id, auth.user.role);
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[GET /api/orders/[id]]", err);
    return NextResponse.json(
      { error: "Failed to load order." },
      { status: 500 }
    );
  }
}
