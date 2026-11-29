import { cache } from "react";
import { redirect } from "next/navigation";
import { Role } from "@/generated/prisma/enums";
import { getPrisma } from "@/lib/prisma";
import { hasSupabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export type AuthVerificationResult =
  | {
      status: "authenticated";
      user: AuthenticatedUser;
    }
  | {
      status: "unauthenticated";
    }
  | {
      status: "not_provisioned";
      authUserId: string;
      authEmail: string | null;
    }
  | {
      status: "invalid_role";
      authUserId: string;
      authEmail: string | null;
    }
  | {
      status: "error";
      message: string;
    };

const VALID_ROLES = new Set<Role>([Role.MANAGER, Role.WAITER]);

function isValidRole(role: unknown): role is Role {
  return typeof role === "string" && VALID_ROLES.has(role as Role);
}

/**
 * Verifies the current request's Supabase Auth identity on the server and loads
 * the matching staff profile and role from the public `users` table.
 * Never trusts any user ID, email, or role supplied by the browser.
 */
export const getServerAuthContext = cache(
  async (): Promise<AuthVerificationResult> => {
    if (!hasSupabasePublicEnv()) {
      return {
        status: "error",
        message:
          "Supabase environment variables are not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY).",
      };
    }

    let authUser: { id: string; email?: string | null } | null = null;

    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        return { status: "unauthenticated" };
      }
      authUser = data.user;
    } catch {
      return {
        status: "error",
        message:
          "Unable to verify your authentication session right now. Please try signing in again.",
      };
    }

    try {
      const prisma = getPrisma();
      const profile = await prisma.user.findUnique({
        where: { id: authUser.id },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      });

      if (!profile) {
        return {
          status: "not_provisioned",
          authUserId: authUser.id,
          authEmail: authUser.email ?? null,
        };
      }

      if (!isValidRole(profile.role)) {
        return {
          status: "invalid_role",
          authUserId: authUser.id,
          authEmail: authUser.email ?? null,
        };
      }

      return {
        status: "authenticated",
        user: {
          id: profile.id,
          email: profile.email,
          name: profile.name,
          role: profile.role,
        },
      };
    } catch {
      return {
        status: "error",
        message:
          "Unable to load your staff profile from the database. Confirm DATABASE_URL is configured and the database schema is migrated.",
      };
    }
  }
);

/**
 * Requires an authenticated, provisioned staff user on the server.
 * Redirects unauthenticated callers to /login and denies unprovisioned accounts.
 */
export async function requireAuthenticatedUser(): Promise<AuthenticatedUser> {
  const result = await getServerAuthContext();

  if (result.status === "unauthenticated") {
    redirect("/login");
  }

  if (result.status !== "authenticated") {
    throw new Error("Authenticated user does not have a valid staff profile.");
  }

  return result.user;
}

/**
 * Requires an authenticated staff user whose server-verified role is in allowedRoles.
 */
export async function requireRole(
  allowedRoles: readonly Role[]
): Promise<AuthenticatedUser> {
  const user = await requireAuthenticatedUser();
  if (!allowedRoles.includes(user.role)) {
    throw new Error("Insufficient permissions for this operation.");
  }
  return user;
}
