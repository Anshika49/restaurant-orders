import { NextResponse } from "next/server";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import { orderIdSchema } from "@/lib/orders/schemas";
import { restoreOrder, OrderServiceError } from "@/lib/orders/service";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const parsedId = orderIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  try {
    const order = await restoreOrder(
      parsedId.data,
      auth.user.id,
      auth.user.role
    );
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[POST /api/orders/[id]/restore]", err);
    return NextResponse.json(
      { error: "Failed to restore order." },
      { status: 500 }
    );
  }
}
