import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { AllGamesPricingClient } from "./AllGamesPricingClient";

export default function PricingPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <AllGamesPricingClient />
    </Suspense>
  );
}
