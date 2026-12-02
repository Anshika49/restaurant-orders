import { NextResponse } from "next/server";
import { getTodayIstDateString } from "@/lib/csv";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import { orderFilterSchema } from "@/lib/orders/schemas";
import {
  exportFilteredOrdersCsv,
  OrderServiceError,
} from "@/lib/orders/service";

export async function GET(request: Request) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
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
          parsedFilters.error.issues[0]?.message ?? "Invalid export filters.",
      },
      { status: 400 }
    );
  }

  try {
    const csv = await exportFilteredOrdersCsv(
      auth.user.id,
      auth.user.role,
      parsedFilters.data
    );
    const todayIst = getTodayIstDateString();

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="orders-filtered-${todayIst}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[GET /api/orders/export]", err);
    return NextResponse.json(
      { error: "Failed to export filtered orders CSV." },
      { status: 500 }
    );
  }
}
