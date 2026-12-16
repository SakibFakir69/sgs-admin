"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { createClient } from "@/lib/supabase/client";

const configuredApiUrl = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");

// Never fall back to localhost in a production build: that would make every
// visitor's browser call its own machine instead of the API.
export const API_URL =
  configuredApiUrl || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5000");

export const API_NOT_CONFIGURED_MESSAGE =
  "This deployment has no API URL. Set NEXT_PUBLIC_API_URL to the public NestJS API origin and redeploy.";

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status = 0, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

function extractErrorMessage(data: unknown, status: number): string {
  if (data && typeof data === "object") {
    const payload = data as { message?: unknown; error?: unknown };
    if (Array.isArray(payload.message)) {
      return payload.message.map(String).join(". ");
    }
    if (typeof payload.message === "string" && payload.message.trim()) {
      return payload.message;
    }
    if (typeof payload.error === "string" && payload.error.trim()) {
      return payload.error;
    }
  }
  if (status === 403) return "You do not have permission to perform this action.";
  if (status === 404) return "The requested resource was not found.";
  if (status >= 500) return "The server ran into a problem. Please try again.";
  return `Request failed (${status})`;
}

async function getAccessToken(refresh = false): Promise<string | null> {
  const supabase = createClient();
  if (refresh) {
    const { data } = await supabase.auth.refreshSession();
    return data.session?.access_token ?? null;
  }
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  json?: unknown;
  body?: BodyInit | null;
  skipAuth?: boolean;
}

export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { json, headers: rawHeaders, skipAuth, ...rest } = options;

  if (!/^https?:\/\//.test(path) && !API_URL) {
    throw new ApiError(API_NOT_CONFIGURED_MESSAGE, 0);
  }

  const url = /^https?:\/\//.test(path) ? path : `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;

  const run = async (token: string | null): Promise<Response> => {
    const headers = new Headers(rawHeaders);
    if (json !== undefined) {
      headers.set("Content-Type", "application/json");
    }
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    const body = json !== undefined ? JSON.stringify(json) : options.body;
    return fetch(url, {
      ...rest,
      headers,
      body: body ?? undefined,
      cache: "no-store",
    });
  };

  let token = skipAuth ? null : await getAccessToken();
  let response: Response;
  try {
    response = await run(token);
    if (response.status === 401 && !skipAuth) {
      token = await getAccessToken(true);
      if (token) {
        response = await run(token);
      }
    }
  } catch {
    throw new ApiError("Unable to reach the API server. Check that the server is running and try again.", 0);
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !skipAuth) {
      try {
        await createClient().auth.signOut();
      } catch {
        // ignore
      }
      if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
        window.location.assign("/login?error=session");
      }
    }
    throw new ApiError(extractErrorMessage(data, response.status), response.status, data);
  }

  return data as T;
}

export function buildQuery(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string") return error;
  return "Something went wrong.";
}

export function useResource<T>(loader: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loaderRef = useRef(loader);
  useEffect(() => {
    loaderRef.current = loader;
  });

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await loaderRef.current();
      setData(result);
      return result;
    } catch (err) {
      setError(errorMessage(err));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    loaderRef
      .current()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, reload: load, setData };
}

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · Seven Game Shop Admin`;
  }, [title]);
}

export function useDebouncedValue<T>(value: T, delay = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/**
 * Local input state that stays in sync with a URL search param. Global search
 * results and quick actions deep link into list pages (`?search=...`), so the
 * filter must follow the URL even when only the query string changes.
 */
export function useSearchParamState(name: string) {
  const searchParams = useSearchParams();
  const value = searchParams.get(name) ?? "";
  const [state, setState] = useState(value);

  useEffect(() => {
    setState(value);
  }, [value]);

  return [state, setState] as const;
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
