import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AppShell } from "@/components/shell/AppShell";
import { getSessionContext } from "@/lib/server-api";

function FullScreenLoader({ label = "Verifying admin access…" }: { label?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-md bg-midnight-ink text-primary-text">
      <div className="w-10 h-10 rounded-md border border-voltage-violet bg-violet-container flex items-center justify-center">
        <span className="w-5 h-5 rounded-full border-2 border-acid-lime border-t-transparent animate-spin" />
      </div>
      <p className="font-body text-body-sm text-secondary-text">{label}</p>
    </div>
  );
}

async function AuthenticatedShell({ children }: { children: ReactNode }) {
  const result = await getSessionContext();

  if (result.status === "unauthenticated") {
    redirect("/login");
  }
  if (result.status === "forbidden") {
    redirect("/login?error=forbidden");
  }
  if (result.status === "unavailable") {
    return (
      <div className="min-h-screen flex items-center justify-center p-lg bg-midnight-ink">
        <div className="card card-pad max-w-[448px] w-full flex flex-col gap-md text-center items-center">
          <div className="w-11 h-11 rounded bg-danger-container border border-danger/30 flex items-center justify-center text-on-danger-container">
            <span className="text-title-lg">!</span>
          </div>
          <div>
            <h1 className="font-headline text-headline-sm text-primary-text">Admin API unavailable</h1>
            <p className="mt-xs font-body text-body-sm text-secondary-text">{result.message}</p>
          </div>
          <Link href="/" className="btn-secondary">
            Try again
          </Link>
        </div>
      </div>
    );
  }

  return <AppShell profile={result.profile}>{children}</AppShell>;
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<FullScreenLoader />}>
      <AuthenticatedShell>{children}</AuthenticatedShell>
    </Suspense>
  );
}
