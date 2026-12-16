import "server-only";

import { io } from "next/cache";

import type { AdminProfile } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";

export type SessionContextResult =
  | { status: "unauthenticated" }
  | { status: "forbidden"; email?: string | null }
  | { status: "unavailable"; message: string }
  | { status: "ok"; profile: AdminProfile; accessToken: string; email: string };

function apiBase(): string | null {
  const configured = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL;
  if (configured) return configured.replace(/\/+$/, "");
  // Never default to localhost in a production build.
  return process.env.NODE_ENV === "production" ? null : "http://localhost:5000";
}

export function isAdminRole(role: unknown): role is "admin" | "super_admin" {
  return role === "admin" || role === "super_admin";
}

export async function getSessionContext(): Promise<SessionContextResult> {
  // Exclude the whole session check from prerendering: Supabase reads the
  // current time while loading a session, which is request-time data.
  await io();

  const base = apiBase();
  if (!base) {
    return {
      status: "unavailable",
      message:
        "This deployment has no API URL. Set NEXT_PUBLIC_API_URL (or API_URL) to the public NestJS API origin and redeploy.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { status: "unauthenticated" };

  const {
    data: { session },
  } = await supabase.auth.getSession();
  const accessToken = session?.access_token;
  if (!accessToken) return { status: "unauthenticated" };

  let response: Response;
  try {
    response = await fetch(`${base}/users/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
  } catch {
    return {
      status: "unavailable",
      message: "The admin API server is unreachable. Make sure the NestJS server is running.",
    };
  }

  if (response.status === 401) return { status: "unauthenticated" };
  if (response.status === 403 || response.status === 404) {
    return { status: "forbidden", email: user.email };
  }
  if (!response.ok) {
    return {
      status: "unavailable",
      message: `The admin API returned an unexpected error (${response.status}).`,
    };
  }

  let profile: AdminProfile;
  try {
    profile = (await response.json()) as AdminProfile;
  } catch {
    return { status: "unavailable", message: "The admin API returned an invalid response." };
  }

  if (
    !isAdminRole(profile.role) ||
    profile.status !== "active" ||
    (profile as AdminProfile & { is_deleted?: boolean }).is_deleted === true
  ) {
    return { status: "forbidden", email: profile.email ?? user.email };
  }

  return {
    status: "ok",
    profile,
    accessToken,
    email: profile.email ?? user.email ?? "",
  };
}
