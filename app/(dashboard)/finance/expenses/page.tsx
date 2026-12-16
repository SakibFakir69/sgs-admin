import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { ExpensesClient } from "./ExpensesClient";

export default function ExpensesPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <ExpensesClient />
    </Suspense>
  );
}
