import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { PaymentsClient } from "./PaymentsClient";

export default function PaymentsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <PaymentsClient />
    </Suspense>
  );
}
