import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { PinsClient } from "./PinsClient";

export default function PinsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <PinsClient />
    </Suspense>
  );
}
