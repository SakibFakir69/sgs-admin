import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { SupportDetailClient } from "./SupportDetailClient";

export default function SupportDetailPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <SupportDetailClient />
    </Suspense>
  );
}
