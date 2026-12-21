import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { SupplierAccountClient } from "./SupplierAccountClient";

export default function SupplierAccountPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <SupplierAccountClient />
    </Suspense>
  );
}
