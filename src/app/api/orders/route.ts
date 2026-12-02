import { NextResponse } from "next/server";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import { createOrderSchema, orderFilterSchema } from "@/lib/orders/schemas";
import {
  listOrders,
  listArchivedOrders,
  listJoinableOrders,
  createOrder,
  OrderServiceError,
} from "@/lib/orders/service";

export async function GET(request: Request) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope");

  try {
    if (scope === "archived") {
      const orders = await listArchivedOrders(auth.user.role);
      return NextResponse.json({ orders });
    }
    if (scope === "joinable") {
      const orders = await listJoinableOrders(auth.user.id, auth.user.role);
      return NextResponse.json({ orders });
    }

    const rawFilters = {
      search: searchParams.get("search") || undefined,
      tableNumber: searchParams.get("tableNumber") || undefined,
      status: searchParams.get("status") || undefined,
      primaryWaiterId: searchParams.get("primaryWaiterId") || undefined,
      dateFrom: searchParams.get("dateFrom") || undefined,
      dateTo: searchParams.get("dateTo") || undefined,
    };

    const parsedFilters = orderFilterSchema.safeParse(rawFilters);
    if (!parsedFilters.success) {
      return NextResponse.json(
        {
          error:
            parsedFilters.error.issues[0]?.message ?? "Invalid order filters.",
        },
        { status: 400 }
      );
    }

    const orders = await listOrders(
      auth.user.id,
      auth.user.role,
      parsedFilters.data
    );
    return NextResponse.json({ orders });
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[GET /api/orders]", err);
    return NextResponse.json(
      { error: "Failed to load orders." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const headerKey = request.headers.get("idempotency-key")?.trim();
  const payloadWithKey =
    body && typeof body === "object" && !Array.isArray(body)
      ? {
          ...(body as Record<string, unknown>),
          ...(headerKey && !("idempotencyKey" in body)
            ? { idempotencyKey: headerKey }
            : {}),
        }
      : body;

  const parsed = createOrderSchema.safeParse(payloadWithKey);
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
    const result = await createOrder(parsed.data, auth.user.id);
    return NextResponse.json(
      { order: result.order, idempotentReplay: result.idempotentReplay },
      { status: result.idempotentReplay ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[POST /api/orders]", err);
    return NextResponse.json(
      { error: "Failed to create order." },
      { status: 500 }
    );
  }
}
