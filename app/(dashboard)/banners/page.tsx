import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { BannersClient } from "./BannersClient";

export default function BannersPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <BannersClient />
    </Suspense>
  );
}
