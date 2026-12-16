import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { CouponsClient } from "./CouponsClient";

export default function CouponsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <CouponsClient />
    </Suspense>
  );
}
