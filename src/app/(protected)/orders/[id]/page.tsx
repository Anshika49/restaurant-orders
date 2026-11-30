import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireAuthenticatedUser } from "@/lib/auth/server";
import { getOrder } from "@/lib/orders/service";
import { listOrderableMenuItems } from "@/lib/menu/service";
import { OrderDetail } from "@/components/orders/order-detail";

interface OrderDetailPageProps {
  params: Promise<{ id: string }>;
}

async function OrderDetailContent({ params }: OrderDetailPageProps) {
  const user = await requireAuthenticatedUser();
  const { id } = await params;

  const [order, orderableItems] = await Promise.all([
    getOrder(id, user.id, user.role),
    listOrderableMenuItems(),
  ]);

  if (!order) {
    notFound();
  }

  return (
    <OrderDetail
      initialOrder={order}
      role={user.role}
      userId={user.id}
      orderableItems={orderableItems}
    />
  );
}

export default function OrderDetailPage({ params }: OrderDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500 shadow-xs dark:border-stone-800 dark:bg-stone-900 dark:text-stone-400">
          Loading order…
        </div>
      }
    >
      <OrderDetailContent params={params} />
    </Suspense>
  );
}
