import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { PackagesClient } from "./PackagesClient";

export default function PackagesPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <PackagesClient />
    </Suspense>
  );
}
