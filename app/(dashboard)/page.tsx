import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { OverviewClient } from "./OverviewClient";

export default function OverviewPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <OverviewClient />
    </Suspense>
  );
}
