import { NextResponse, type NextRequest } from "next/server";

import { safeRedirectPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";

/**
 * Where to send the admin after sign-in. A configured SITE_URL wins, so a
 * spoofed X-Forwarded-Host cannot choose the host. Without it, the forwarded
 * host is used only behind Vercel, which sets that header itself.
 */
function getRedirectOrigin(request: NextRequest) {
  const configured = process.env.SITE_URL ?? process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall through to the request origin.
    }
  }
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (process.env.VERCEL && forwardedHost) {
    const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
    return `${forwardedProto}://${forwardedHost}`;
  }
  return new URL(request.url).origin;
}

function safeNext(next: string | null): string {
  const path = safeRedirectPath(next);
  return path.startsWith("/login") ? "/" : path;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const oauthError = searchParams.get("error");
  const next = searchParams.get("next");
  const baseOrigin = getRedirectOrigin(request);

  const loginRedirect = (errorCode: string) => {
    const url = new URL("/login", baseOrigin);
    url.searchParams.set("error", errorCode);
    return NextResponse.redirect(url);
  };

  if (oauthError) {
    return loginRedirect(oauthError === "access_denied" ? "cancelled" : "callback");
  }
  if (!code) {
    return loginRedirect("callback");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session) {
    return loginRedirect("callback");
  }

  const apiUrl = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");
  try {
    const response = await fetch(`${apiUrl}/users/me`, {
      headers: { Authorization: `Bearer ${data.session.access_token}` },
      cache: "no-store",
    });

    if (!response.ok) {
      await supabase.auth.signOut().catch(() => undefined);
      return loginRedirect(response.status === 401 ? "session" : "forbidden");
    }

    const profile = (await response.json()) as {
      role?: string;
      status?: string;
      is_deleted?: boolean;
    };
    const allowed =
      (profile.role === "admin" || profile.role === "super_admin") &&
      profile.status === "active" &&
      profile.is_deleted !== true;

    if (!allowed) {
      await supabase.auth.signOut().catch(() => undefined);
      return loginRedirect("forbidden");
    }
  } catch {
    await supabase.auth.signOut().catch(() => undefined);
    return loginRedirect("unavailable");
  }

  return NextResponse.redirect(new URL(safeNext(next), baseOrigin));
}
