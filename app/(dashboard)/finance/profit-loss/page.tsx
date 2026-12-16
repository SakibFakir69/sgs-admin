import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { ProfitLossClient } from "./ProfitLossClient";

export default function ProfitLossPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <ProfitLossClient />
    </Suspense>
  );
}
