import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { GamePricingClient } from "./GamePricingClient";

export default function PricingPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <GamePricingClient />
    </Suspense>
  );
}
