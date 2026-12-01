import { NextResponse } from "next/server";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import { orderIdSchema, userIdSchema } from "@/lib/orders/schemas";
import {
  removeOrderCollaborator,
  OrderServiceError,
} from "@/lib/orders/service";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; userId: string }> }
) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  const { id, userId } = await params;
  const parsedId = orderIdSchema.safeParse(id);
  if (!parsedId.success) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  const parsedUserId = userIdSchema.safeParse(userId);
  if (!parsedUserId.success) {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }

  try {
    const order = await removeOrderCollaborator(
      parsedId.data,
      parsedUserId.data,
      auth.user.id,
      auth.user.role
    );
    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[DELETE /api/orders/[id]/collaborators/[userId]]", err);
    return NextResponse.json(
      { error: "Failed to remove collaborator." },
      { status: 500 }
    );
  }
}
