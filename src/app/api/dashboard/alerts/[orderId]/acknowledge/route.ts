import { NextResponse } from "next/server";
import { acknowledgeSlowOrderAlert } from "@/lib/dashboard/service";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import { orderIdSchema } from "@/lib/orders/schemas";
import { OrderServiceError } from "@/lib/orders/service";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ orderId: string }> }
) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  const { orderId } = await params;
  const parsedId = orderIdSchema.safeParse(orderId);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  try {
    const result = await acknowledgeSlowOrderAlert(
      parsedId.data,
      auth.user.id,
      auth.user.role
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[POST /api/dashboard/alerts/[orderId]/acknowledge]", err);
    return NextResponse.json(
      { error: "Failed to acknowledge alert." },
      { status: 500 }
    );
  }
}
