import { NextResponse } from "next/server";
import {
  extractMenuFieldErrors,
  requireManagerApiAuth,
} from "@/lib/menu/api-auth";
import { menuItemIdSchema, patchMenuItemSchema } from "@/lib/menu/schemas";
import {
  archiveMenuItem,
  MenuServiceError,
  restoreMenuItem,
  setMenuItemAvailability,
  updateMenuItem,
} from "@/lib/menu/service";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requireManagerApiAuth(
    "Only managers can modify menu items."
  );
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const idCheck = menuItemIdSchema.safeParse(id);
  if (!idCheck.success) {
    return NextResponse.json(
      { error: "Invalid menu item identifier." },
      { status: 400 }
    );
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

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 }
    );
  }

  const record = body as Record<string, unknown>;
  const normalizedPayload =
    record.action === "update"
      ? {
          action: "update",
          name: record.name,
          pricePaise: record.priceInr,
        }
      : record;

  const parsed = patchMenuItemSchema.safeParse(normalizedPayload);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid menu update payload.",
        fieldErrors: extractMenuFieldErrors(parsed.error),
      },
      { status: 400 }
    );
  }

  try {
    let item;
    switch (parsed.data.action) {
      case "update":
        item = await updateMenuItem(idCheck.data, {
          name: parsed.data.name,
          pricePaise: parsed.data.pricePaise,
        });
        break;
      case "set_availability":
        item = await setMenuItemAvailability(
          idCheck.data,
          parsed.data.isAvailable
        );
        break;
      case "archive":
        item = await archiveMenuItem(idCheck.data);
        break;
      case "restore":
        item = await restoreMenuItem(idCheck.data);
        break;
    }

    return NextResponse.json({ item });
  } catch (error) {
    if (error instanceof MenuServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: "Unable to update menu item right now." },
      { status: 500 }
    );
  }
}
