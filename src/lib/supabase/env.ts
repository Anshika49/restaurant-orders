import { z } from "zod";

const supabaseEnvSchema = z.object({
  url: z
    .string()
    .trim()
    .url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL."),
  publishableKey: z
    .string()
    .trim()
    .min(
      1,
      "Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or legacy NEXT_PUBLIC_SUPABASE_ANON_KEY)."
    ),
});

export interface SupabasePublicEnv {
  url: string;
  publishableKey: string;
}

/**
 * Resolves and validates public Supabase environment variables.
 * Uses static process.env references so Next.js can inline them in client bundles.
 */
export function getSupabasePublicEnv(): SupabasePublicEnv {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";

  const parsed = supabaseEnvSchema.safeParse({ url, publishableKey });
  if (!parsed.success) {
    const message = parsed.error.issues.map((issue) => issue.message).join(" ");
    throw new Error(`Supabase configuration error: ${message}`);
  }

  return parsed.data;
}

export function hasSupabasePublicEnv(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";

  return supabaseEnvSchema.safeParse({ url, publishableKey: key }).success;
}
