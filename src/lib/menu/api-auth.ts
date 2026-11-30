import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import { Role } from "@/generated/prisma/enums";
import { getServerAuthContext, type AuthenticatedUser } from "@/lib/auth/server";

type ApiAuthSuccess = { ok: true; user: AuthenticatedUser };
type ApiAuthFailure = { ok: false; response: NextResponse };

export async function requireStaffApiAuth(): Promise<
  ApiAuthSuccess | ApiAuthFailure
> {
  const authResult = await getServerAuthContext();

  if (authResult.status === "unauthenticated") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      ),
    };
  }

  if (
    authResult.status === "not_provisioned" ||
    authResult.status === "invalid_role"
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Your account is not provisioned for staff access." },
        { status: 403 }
      ),
    };
  }

  if (authResult.status === "error") {
    return {
      ok: false,
      response: NextResponse.json({ error: authResult.message }, { status: 500 }),
    };
  }

  return { ok: true, user: authResult.user };
}

export async function requireManagerApiAuth(
  forbiddenMessage: string
): Promise<ApiAuthSuccess | ApiAuthFailure> {
  const staffAuth = await requireStaffApiAuth();
  if (!staffAuth.ok) {
    return staffAuth;
  }

  if (staffAuth.user.role !== Role.MANAGER) {
    return {
      ok: false,
      response: NextResponse.json({ error: forbiddenMessage }, { status: 403 }),
    };
  }

  return staffAuth;
}

export function extractMenuFieldErrors(
  error: ZodError
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const rawKey = issue.path[0];
    const key = rawKey === "pricePaise" ? "priceInr" : String(rawKey ?? "form");
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}
