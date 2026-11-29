import { ShieldAlert } from "lucide-react";
import { LogoutButton } from "@/components/auth/logout-button";

interface AccountProvisioningErrorProps {
  title: string;
  description: string;
  email?: string | null;
}

export function AccountProvisioningError({
  title,
  description,
  email,
}: AccountProvisioningErrorProps) {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-stone-50 px-4 py-12 dark:bg-stone-950">
      <div className="w-full max-w-lg space-y-5 rounded-2xl border border-amber-200 bg-white p-8 shadow-sm dark:border-amber-900/60 dark:bg-stone-900">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-semibold text-stone-900 dark:text-stone-50">
              {title}
            </h1>
            {email && (
              <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
                Signed in as {email}
              </p>
            )}
          </div>
        </div>

        <p className="text-sm leading-relaxed text-stone-600 dark:text-stone-300">
          {description}
        </p>

        <div className="rounded-lg border border-stone-200 bg-stone-50 p-4 text-xs leading-relaxed text-stone-600 dark:border-stone-800 dark:bg-stone-950 dark:text-stone-400">
          Dashboard access requires both an active Supabase Auth account and a
          matching profile record in the application{" "}
          <code className="rounded bg-stone-200/70 px-1 py-0.5 font-mono dark:bg-stone-800">
            users
          </code>{" "}
          table with a valid{" "}
          <code className="rounded bg-stone-200/70 px-1 py-0.5 font-mono dark:bg-stone-800">
            MANAGER
          </code>{" "}
          or{" "}
          <code className="rounded bg-stone-200/70 px-1 py-0.5 font-mono dark:bg-stone-800">
            WAITER
          </code>{" "}
          role.
        </div>

        <div className="flex justify-end pt-1">
          <LogoutButton />
        </div>
      </div>
    </main>
  );
}
