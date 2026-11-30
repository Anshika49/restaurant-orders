import { NextResponse } from "next/server";
import { Role } from "@/generated/prisma/enums";
import {
  extractMenuFieldErrors,
  requireManagerApiAuth,
  requireStaffApiAuth,
} from "@/lib/menu/api-auth";
import { createMenuItemSchema } from "@/lib/menu/schemas";
import {
  createMenuItem,
  listActiveMenuItems,
  listArchivedMenuItems,
  MenuServiceError,
} from "@/lib/menu/service";

export async function GET() {
  const auth = await requireStaffApiAuth();
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const isManager = auth.user.role === Role.MANAGER;
    const [activeItems, archivedItems] = await Promise.all([
      listActiveMenuItems(),
      isManager ? listArchivedMenuItems() : Promise.resolve([]),
    ]);

    return NextResponse.json({
      activeItems,
      archivedItems,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load menu items right now." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireManagerApiAuth(
    "Only managers can add menu items."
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

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 }
    );
  }

  const record = body as Record<string, unknown>;
  const parsed = createMenuItemSchema.safeParse({
    name: record.name,
    pricePaise: record.priceInr,
    isAvailable: record.isAvailable,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid menu item data.",
        fieldErrors: extractMenuFieldErrors(parsed.error),
      },
      { status: 400 }
    );
  }

  try {
    const item = await createMenuItem(parsed.data);
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    if (error instanceof MenuServiceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: "Unable to create menu item right now." },
      { status: 500 }
    );
  }
}
