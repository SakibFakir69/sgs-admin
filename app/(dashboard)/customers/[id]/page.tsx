import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { CustomerDetailClient } from "./CustomerDetailClient";

export default function CustomerDetailPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <CustomerDetailClient />
    </Suspense>
  );
}
