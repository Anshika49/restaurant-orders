import { Suspense } from "react";
import { Role } from "@/generated/prisma/enums";
import { requireAuthenticatedUser } from "@/lib/auth/server";
import { getTodayIstDateString } from "@/lib/csv";
import {
  listOrders,
  listArchivedOrders,
  listJoinableOrders,
  listOrderWaiters,
} from "@/lib/orders/service";
import { OrdersList } from "@/components/orders/orders-list";

async function OrdersContent() {
  const user = await requireAuthenticatedUser();
  const isManager = user.role === Role.MANAGER;
  const defaultDailyDate = getTodayIstDateString();

  const [orders, archivedOrders, joinableOrders, waiterOptions] =
    await Promise.all([
      listOrders(user.id, user.role),
      isManager ? listArchivedOrders(user.role) : Promise.resolve([]),
      !isManager ? listJoinableOrders(user.id, user.role) : Promise.resolve([]),
      listOrderWaiters(user.id, user.role),
    ]);

  return (
    <OrdersList
      role={user.role}
      initialOrders={orders}
      initialArchivedOrders={archivedOrders}
      initialJoinableOrders={joinableOrders}
      waiterOptions={waiterOptions}
      defaultDailyDate={defaultDailyDate}
    />
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500 shadow-xs dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
          Loading orders…
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}
