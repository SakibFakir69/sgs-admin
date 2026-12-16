import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { CustomersClient } from "./CustomersClient";

export default function CustomersPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <CustomersClient />
    </Suspense>
  );
}
