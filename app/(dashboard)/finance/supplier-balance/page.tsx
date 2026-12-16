import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { SupplierBalanceClient } from "./SupplierBalanceClient";

export default function SupplierBalancePage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <SupplierBalanceClient />
    </Suspense>
  );
}
