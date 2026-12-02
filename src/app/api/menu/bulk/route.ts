import { NextResponse } from "next/server";
import { requireManagerApiAuth } from "@/lib/menu/api-auth";
import { bulkMenuActionSchema } from "@/lib/menu/schemas";
import {
  bulkSetMenuAvailability,
  bulkSetMenuPrices,
} from "@/lib/menu/service";

export async function POST(request: Request) {
  const auth = await requireManagerApiAuth(
    "Only managers can perform bulk menu updates."
  );
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = bulkMenuActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid bulk menu payload.",
      },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.action === "set_price") {
      const payload = parsed.data;
      const entries = payload.items
        ? payload.items
        : (payload.itemIds ?? []).map((id) => ({
            id,
            priceInr: payload.priceInr,
          }));

      if (entries.length === 0) {
        return NextResponse.json(
          { error: "Select at least one menu item." },
          { status: 400 }
        );
      }

      const result = await bulkSetMenuPrices(entries);
      return NextResponse.json(result);
    }

    const result = await bulkSetMenuAvailability(
      parsed.data.itemIds,
      parsed.data.isAvailable
    );
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Unable to process bulk menu update right now." },
      { status: 500 }
    );
  }
}
