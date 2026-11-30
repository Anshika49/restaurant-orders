import { Suspense } from "react";
import { MenuWorkspace } from "@/components/menu/menu-workspace";
import { Role } from "@/generated/prisma/enums";
import { getServerAuthContext } from "@/lib/auth/server";
import {
  listActiveMenuItems,
  listArchivedMenuItems,
  type MenuItemDto,
} from "@/lib/menu/service";

async function MenuPageContent() {
  const authResult = await getServerAuthContext();

  if (authResult.status !== "authenticated") {
    return null;
  }

  const isManager = authResult.user.role === Role.MANAGER;
  let initialActiveItems: MenuItemDto[] = [];
  let initialArchivedItems: MenuItemDto[] = [];
  let initialError: string | null = null;

  try {
    const [active, archived] = await Promise.all([
      listActiveMenuItems(),
      isManager ? listArchivedMenuItems() : Promise.resolve([]),
    ]);
    initialActiveItems = active;
    initialArchivedItems = archived;
  } catch {
    initialError =
      "Unable to load menu items from the database. Check your database connection and try refreshing.";
  }

  return (
    <MenuWorkspace
      role={authResult.user.role}
      initialActiveItems={initialActiveItems}
      initialArchivedItems={initialArchivedItems}
      initialError={initialError}
    />
  );
}

export default function MenuPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500 dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
          Loading menu...
        </div>
      }
    >
      <MenuPageContent />
    </Suspense>
  );
}
