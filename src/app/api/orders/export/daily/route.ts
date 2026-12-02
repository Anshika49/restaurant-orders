import { NextResponse } from "next/server";
import { getTodayIstDateString } from "@/lib/csv";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";
import { dailyExportQuerySchema } from "@/lib/orders/schemas";
import {
  exportDailyOrdersCsv,
  OrderServiceError,
} from "@/lib/orders/service";

export async function GET(request: Request) {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const dateParam = searchParams.get("date") || getTodayIstDateString();

  const parsed = dailyExportQuerySchema.safeParse({ date: dateParam });
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid export date." },
      { status: 400 }
    );
  }

  try {
    const csv = await exportDailyOrdersCsv(
      parsed.data.date,
      auth.user.id,
      auth.user.role
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="daily-orders-${parsed.data.date}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof OrderServiceError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("[GET /api/orders/export/daily]", err);
    return NextResponse.json(
      { error: "Failed to export daily orders CSV." },
      { status: 500 }
    );
  }
}
