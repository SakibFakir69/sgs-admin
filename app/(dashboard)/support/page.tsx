import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { SupportClient } from "./SupportClient";

export default function SupportPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <SupportClient />
    </Suspense>
  );
}
