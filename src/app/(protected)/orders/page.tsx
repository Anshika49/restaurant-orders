import { Suspense } from "react";
import { requireAuthenticatedUser } from "@/lib/auth/server";
import { listOrders } from "@/lib/orders/service";
import { OrdersList } from "@/components/orders/orders-list";

async function OrdersContent() {
  const user = await requireAuthenticatedUser();
  const orders = await listOrders(user.id, user.role);

  return <OrdersList role={user.role} initialOrders={orders} />;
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
