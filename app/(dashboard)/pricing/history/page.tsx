import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { PricingHistoryClient } from "./PricingHistoryClient";

export default function PricingHistoryPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <PricingHistoryClient />
    </Suspense>
  );
}
