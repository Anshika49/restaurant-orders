import { UtensilsCrossed } from "lucide-react";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-stone-50 px-4 py-12 dark:bg-stone-950">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-stone-200 bg-white p-8 shadow-sm dark:border-stone-800 dark:bg-stone-900">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            <UtensilsCrossed className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900 dark:text-stone-50">
            Restaurant Orders
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            Sign in with your assigned staff email and password.
          </p>
        </div>

        <LoginForm />

        <p className="border-t border-stone-200 pt-4 text-center text-xs text-stone-500 dark:border-stone-800 dark:text-stone-400">
          Access is restricted to provisioned managers and waitstaff. Contact
          your restaurant manager if you need an account.
        </p>
      </div>
    </main>
  );
}
