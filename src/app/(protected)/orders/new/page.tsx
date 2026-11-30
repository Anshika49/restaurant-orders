import { Suspense } from "react";
import { requireAuthenticatedUser } from "@/lib/auth/server";
import { listOrderableMenuItems } from "@/lib/menu/service";
import { CreateOrderForm } from "@/components/orders/create-order-form";

async function NewOrderContent() {
  await requireAuthenticatedUser();
  const orderableItems = await listOrderableMenuItems();

  return <CreateOrderForm orderableItems={orderableItems} />;
}

export default function NewOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500 shadow-xs dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
          Loading menu…
        </div>
      }
    >
      <NewOrderContent />
    </Suspense>
  );
}
