import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { OrderDetailClient } from "./OrderDetailClient";

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <OrderDetailClient />
    </Suspense>
  );
}
