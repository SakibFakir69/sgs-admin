import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { ReviewsClient } from "./ReviewsClient";

export default function ReviewsPage() {
  return (
    <Suspense fallback={<LoadingCard rows={8} />}>
      <ReviewsClient />
    </Suspense>
  );
}
