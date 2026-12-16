import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { InvestmentsClient } from "./InvestmentsClient";

export default function InvestmentsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <InvestmentsClient />
    </Suspense>
  );
}
