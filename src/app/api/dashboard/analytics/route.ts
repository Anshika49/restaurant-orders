import { NextResponse } from "next/server";
import { getDashboardAnalytics } from "@/lib/dashboard/service";
import { requireStaffApiAuth } from "@/lib/orders/api-auth";

export async function GET() {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) return auth.response;

  try {
    const analytics = await getDashboardAnalytics(auth.user.id, auth.user.role);
    return NextResponse.json({ analytics });
  } catch (err) {
    console.error("[GET /api/dashboard/analytics]", err);
    return NextResponse.json(
      { error: "Failed to load dashboard analytics." },
      { status: 500 }
    );
  }
}
