import { NextResponse } from "next/server";
import { listSlowOrderAlerts } from "@/lib/dashboard/service";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";

export async function GET() {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  try {
    const alerts = await listSlowOrderAlerts(auth.user.id, auth.user.role);
    return NextResponse.json({
      alerts,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[GET /api/dashboard/alerts]", err);
    return NextResponse.json(
      { error: "Failed to load slow-order alerts." },
      { status: 500 }
    );
  }
}
