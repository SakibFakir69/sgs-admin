import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { OrdersClient } from "./OrdersClient";

export default function OrdersPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <OrdersClient />
    </Suspense>
  );
}
