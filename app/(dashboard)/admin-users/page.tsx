import { Suspense } from "react";

import { LoadingCard } from "@/components/ui/Primitives";
import { AdminUsersClient } from "./AdminUsersClient";

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<LoadingCard rows={6} />}>
      <AdminUsersClient />
    </Suspense>
  );
}
