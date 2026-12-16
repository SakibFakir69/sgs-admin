import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { NotificationsClient } from "./NotificationsClient";

export default function NotificationsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <NotificationsClient />
    </Suspense>
  );
}
