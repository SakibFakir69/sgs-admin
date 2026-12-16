import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { GamesClient } from "./GamesClient";

export default function GamesPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <GamesClient />
    </Suspense>
  );
}
