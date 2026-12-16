import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { PurchasesClient } from "./PurchasesClient";

export default function PurchasesPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <PurchasesClient />
    </Suspense>
  );
}
