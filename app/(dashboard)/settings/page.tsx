import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { SettingsClient } from "./SettingsClient";

export default function SettingsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <SettingsClient />
    </Suspense>
  );
}
