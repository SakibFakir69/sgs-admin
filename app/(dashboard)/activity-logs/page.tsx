import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { ActivityLogsClient } from "./ActivityLogsClient";

export default function ActivityLogsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <ActivityLogsClient />
    </Suspense>
  );
}
