"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loginSchema } from "@/lib/auth/schemas";
import { hasSupabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export interface LoginActionState {
  error: string | null;
  fieldErrors?: {
    email?: string;
    password?: string;
  };
}

export async function loginAction(
  _prevState: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  const rawEmail = formData.get("email");
  const rawPassword = formData.get("password");

  const parsed = loginSchema.safeParse({
    email: typeof rawEmail === "string" ? rawEmail : "",
    password: typeof rawPassword === "string" ? rawPassword : "",
  });

  if (!parsed.success) {
    const fieldErrors: LoginActionState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      if (issue.path[0] === "email" && !fieldErrors.email) {
        fieldErrors.email = issue.message;
      }
      if (issue.path[0] === "password" && !fieldErrors.password) {
        fieldErrors.password = issue.message;
      }
    }
    return {
      error: "Please correct the highlighted fields and try again.",
      fieldErrors,
    };
  }

  if (!hasSupabasePublicEnv()) {
    return {
      error:
        "Authentication is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in your environment.",
    };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error) {
      if (
        error.status === 400 ||
        error.code === "invalid_credentials" ||
        error.message.toLowerCase().includes("invalid login credentials")
      ) {
        return {
          error: "Invalid email or password. Please check your credentials and try again.",
        };
      }

      return {
        error: "Unable to sign in right now. Please try again shortly.",
      };
    }
  } catch {
    return {
      error: "Unable to reach the authentication service. Please try again shortly.",
    };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  if (hasSupabasePublicEnv()) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
    
    }
  }

  revalidatePath("/", "layout");
  redirect("/login");
}
