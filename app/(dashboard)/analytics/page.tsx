import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { GameAnalyticsClient } from "./GameAnalyticsClient";

export default function GameAnalyticsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <GameAnalyticsClient />
    </Suspense>
  );
}
