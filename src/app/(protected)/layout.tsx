import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { AccountProvisioningError } from "@/components/auth/account-provisioning-error";
import { AppShell } from "@/components/layout/app-shell";
import { getServerAuthContext } from "@/lib/auth/server";

async function ProtectedLayoutGate({ children }: { children: ReactNode }) {
  const authResult = await getServerAuthContext();

  if (authResult.status === "unauthenticated") {
    redirect("/login");
  }

  if (authResult.status === "not_provisioned") {
    return (
      <AccountProvisioningError
        title="Account not provisioned"
        email={authResult.authEmail}
        description="Your Supabase account signed in successfully, but no matching staff profile exists yet. An account must be provisioned in the users table by a restaurant manager before you can access the dashboard."
      />
    );
  }

  if (authResult.status === "invalid_role") {
    return (
      <AccountProvisioningError
        title="Invalid staff role"
        email={authResult.authEmail}
        description="Your profile does not have a valid MANAGER or WAITER role configured. Contact your restaurant manager to update your access."
      />
    );
  }

  if (authResult.status === "error") {
    return (
      <AccountProvisioningError
        title="Unable to verify staff account"
        description={authResult.message}
      />
    );
  }

  return <AppShell user={authResult.user}>{children}</AppShell>;
}

function LayoutLoadingFallback() {
  return (
    <div className="flex min-h-screen flex-1 items-center justify-center bg-stone-50 text-sm text-stone-500 dark:bg-stone-950 dark:text-stone-400">
      Verifying session...
    </div>
  );
}

export default function ProtectedLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LayoutLoadingFallback />}>
      <ProtectedLayoutGate>{children}</ProtectedLayoutGate>
    </Suspense>
  );
}
