import { NextResponse } from "next/server";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import { bulkOrderStatusSchema } from "@/lib/orders/schemas";
import {
  bulkUpdateOrderStatus,
  OrderServiceError,
} from "@/lib/orders/service";

export async function POST(request: Request) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = bulkOrderStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid bulk update payload.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422 }
    );
  }

  try {
    const result = await bulkUpdateOrderStatus(
      parsed.data.orderIds,
      parsed.data.status,
      parsed.data.reason,
      auth.user.id,
      auth.user.role
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[POST /api/orders/bulk]", err);
    return NextResponse.json(
      { error: "Failed to process bulk order status update." },
      { status: 500 }
    );
  }
}
