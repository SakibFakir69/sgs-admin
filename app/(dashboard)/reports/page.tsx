import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { ReportsClient } from "./ReportsClient";

export default function ReportsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <ReportsClient />
    </Suspense>
  );
}
