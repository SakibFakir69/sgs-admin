"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";

import { BrandMark, Icon } from "@/components/ui/Icon";
import { API_URL } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";
import { safeRedirectPath } from "@/lib/safe-redirect";

const ERROR_COPY: Record<string, string> = {
  forbidden: "This account does not have admin access. Only active admin and super admin accounts can enter this console.",
  session: "Your session expired. Please sign in again.",
  callback: "Google sign-in could not be completed. Please try again.",
  cancelled: "Google sign-in was cancelled.",
  unavailable: "The admin API server is unreachable. Make sure the NestJS server is running, then try again.",
  credentials: "Invalid email or password.",
};

function safeNext(next: string | null): string {
  const path = safeRedirectPath(next);
  return path.startsWith("/login") ? "/" : path;
}

export function LoginForm() {
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const nextParam = searchParams.get("next");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    errorParam ? ERROR_COPY[errorParam] ?? "Sign-in failed. Please try again." : null,
  );
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  useEffect(() => {
    if (errorParam === "forbidden") {
      const supabase = createClient();
      supabase.auth
        .getUser()
        .then(({ data }) => {
          if (data.user?.email) setSignedInEmail(data.user.email);
        })
        .catch(() => undefined);
    }
  }, [errorParam]);

  async function verifyAdminAndEnter(accessToken: string) {
    let response: Response;
    try {
      response = await fetch(`${API_URL}/users/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
    } catch {
      return { ok: false as const, error: ERROR_COPY.unavailable };
    }

    if (response.status === 401) {
      return { ok: false as const, error: ERROR_COPY.session };
    }
    if (!response.ok) {
      return { ok: false as const, error: ERROR_COPY.forbidden };
    }

    const profile = (await response.json().catch(() => null)) as {
      role?: string;
      status?: string;
      is_deleted?: boolean;
    } | null;

    if (
      !profile ||
      (profile.role !== "admin" && profile.role !== "super_admin") ||
      profile.status !== "active" ||
      profile.is_deleted === true
    ) {
      return { ok: false as const, error: ERROR_COPY.forbidden };
    }
    return { ok: true as const };
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setLoading(true);
    const supabase = createClient();
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError || !data.session) {
        setError(ERROR_COPY.credentials);
        return;
      }

      const verification = await verifyAdminAndEnter(data.session.access_token);
      if (!verification.ok) {
        await supabase.auth.signOut();
        setError(verification.error);
        return;
      }

      window.location.assign(safeNext(nextParam));
    } catch {
      setError("Sign-in failed unexpectedly. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const next = safeNext(nextParam);
      const redirectTo = `${window.location.origin}/auth/callback${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo, queryParams: { prompt: "select_account" } },
      });
      if (oauthError) {
        setError(ERROR_COPY.callback);
        setGoogleLoading(false);
      }
    } catch {
      setError(ERROR_COPY.callback);
      setGoogleLoading(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    setSignedInEmail(null);
    setError(null);
    window.location.assign("/login");
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden border-r border-border bg-surface p-xl">
        <div
          className="pointer-events-none absolute inset-0 opacity-80"
          style={{
            background:
              "radial-gradient(700px 420px at 15% 10%, rgba(139,92,246,0.25), transparent 60%), radial-gradient(560px 380px at 85% 85%, rgba(180,244,97,0.14), transparent 55%)",
          }}
        />
        <div className="relative flex items-center gap-sm">
          <BrandMark size={40} />
          <div>
            <p className="font-title text-title-md text-primary-text">Seven Game Shop</p>
            <p className="font-label text-label-sm text-secondary-text">Admin Console</p>
          </div>
        </div>
        <div className="relative max-w-[576px]">
          <span className="badge-lime mb-md">
            <Icon name="shield" />
            Restricted access
          </span>
          <h1 className="font-display text-[40px] leading-[48px] tracking-[-1px] text-primary-text">
            Run the storefront with clarity and control.
          </h1>
          <p className="mt-md font-body text-body-lg text-secondary-text">
            Orders, payments, supplier purchases, finance, and customer care — all in one operations
            console for admins and super admins.
          </p>
          <div className="mt-xl grid grid-cols-3 gap-sm">
            {[
              { icon: "bolt", label: "Live order flow" },
              { icon: "account_balance_wallet", label: "Finance ledger" },
              { icon: "admin_panel_settings", label: "Role-based access" },
            ].map((item) => (
              <div key={item.label} className="rounded-md border border-border bg-midnight-ink/60 p-md">
                <Icon name={item.icon as "bolt"} className="text-title-lg text-acid-lime" />
                <p className="mt-sm font-label text-label-md text-secondary-text">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
        <p className="relative font-body text-body-sm text-muted-text">
          Only active admin and super admin accounts can sign in.
        </p>
      </aside>

      <main className="flex items-center justify-center p-lg sm:p-xl bg-midnight-ink">
        <div className="w-full max-w-[448px]">
          <div className="lg:hidden flex items-center gap-sm mb-lg">
            <BrandMark size={36} />
            <div>
              <p className="font-title text-title-md text-primary-text">Seven Game Shop</p>
              <p className="font-label text-label-sm text-secondary-text">Admin Console</p>
            </div>
          </div>

          <div className="card p-lg sm:p-xl flex flex-col gap-lg">
            <div>
              <h2 className="font-headline text-headline-lg text-primary-text">Sign in to Admin</h2>
              <p className="mt-xs font-body text-body-sm text-secondary-text">
                Use an admin account provisioned for this store.
              </p>
            </div>

            {error ? (
              <div
                role="alert"
                className="rounded border border-danger/40 bg-danger-container/70 p-md flex items-start gap-sm text-on-danger-container font-body text-body-sm"
              >
                <Icon name="warning" className="text-title-lg shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p>{error}</p>
                  {signedInEmail ? (
                    <div className="mt-sm flex flex-wrap items-center gap-sm">
                      <span className="text-label-md opacity-90">Signed in as {signedInEmail}</span>
                      <button type="button" className="btn-secondary btn-sm" onClick={handleSignOut}>
                        Sign out
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            <form className="flex flex-col gap-md" onSubmit={handleSubmit} noValidate>
              <div>
                <label className="field-label" htmlFor="email">
                  Email address
                </label>
                <div className="relative">
                  <Icon
                    name="mail"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none"
                  />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="admin@sevengameshop.com"
                    className="input pl-9"
                    disabled={loading || googleLoading}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="password">
                  Password
                </label>
                <div className="relative">
                  <Icon
                    name="lock"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none"
                  />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••"
                    className="input pl-9 pr-10"
                    disabled={loading || googleLoading}
                    required
                  />
                  <button
                    type="button"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded text-secondary-text hover:text-primary-text"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <Icon name={showPassword ? "visibility_off" : "visibility"} className="text-title-md" />
                  </button>
                </div>
              </div>

              <button type="submit" className="btn-primary w-full py-sm" disabled={loading || googleLoading}>
                {loading ? (
                  <>
                    <Icon name="refresh" className="animate-spin" />
                    Signing in…
                  </>
                ) : (
                  <>
                    <Icon name="lock" />
                    Sign in
                  </>
                )}
              </button>
            </form>

            <div className="flex items-center gap-sm">
              <span className="h-px flex-1 bg-border" />
              <span className="font-label text-label-sm text-muted-text uppercase tracking-wider">or</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <button
              type="button"
              className="btn-secondary w-full py-sm"
              onClick={handleGoogle}
              disabled={loading || googleLoading}
            >
              {googleLoading ? (
                <>
                  <Icon name="refresh" className="animate-spin" />
                  Redirecting to Google…
                </>
              ) : (
                <>
                  <Icon name="account_balance" />
                  Continue with Google
                </>
              )}
            </button>
          </div>

          <p className="mt-md text-center font-body text-body-sm text-muted-text">
            Access is limited to admin and super admin roles.
          </p>
        </div>
      </main>
    </div>
  );
}
