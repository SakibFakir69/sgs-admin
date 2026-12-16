import { NextResponse, type NextRequest } from "next/server";

import { SupabaseConfigError } from "@/lib/supabase/env";
import { updateSession } from "@/lib/supabase/proxy";

const PUBLIC_PATHS = ["/login", "/auth/callback", "/access-denied"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/**
 * Render a readable page when the deployment is misconfigured instead of
 * letting the middleware throw. A thrown error here makes every route return a
 * bare "Internal Server Error", which says nothing about what is missing.
 */
function unavailableResponse(error: unknown) {
  const isConfigError = error instanceof SupabaseConfigError;
  const title = isConfigError ? "Console is not configured" : "Sign-in is unavailable";
  const detail = isConfigError
    ? `Add <code>${error.missing.join("</code> and <code>")}</code> to this deployment's environment variables, then redeploy.`
    : "Supabase Auth could not be reached. Check <code>NEXT_PUBLIC_SUPABASE_URL</code> and try again.";
  const hint = isConfigError
    ? "Locally this lives in <code>.env.local</code>. On Vercel: Project → Settings → Environment Variables → Production, Preview and Development."
    : "If the problem persists, confirm the Supabase project is running.";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${title} · Seven Game Shop Admin</title>
<style>
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:32px;background:#10111b;color:#e6e7ee;
font:15px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:560px;width:100%;background:#181a26;border:1px solid #2a2d3d;border-radius:16px;padding:28px}
h1{margin:0 0 12px;font-size:20px}
p{margin:0 0 12px;color:#b6b9c9}
code{background:#101220;border:1px solid #2a2d3d;border-radius:6px;padding:1px 6px;font-size:13px;color:#c8caf5}
footer{margin-top:20px;font-size:13px;color:#7c8098}
</style></head>
<body><main><h1>${title}</h1><p>${detail}</p><p>${hint}</p>
<footer>HTTP 503 · Seven Game Shop Admin</footer></main></body></html>`;

  return new NextResponse(html, {
    status: 503,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "retry-after": "60",
    },
  });
}

export async function proxy(request: NextRequest) {
  let session: Awaited<ReturnType<typeof updateSession>>;
  try {
    session = await updateSession(request);
  } catch (error) {
    return unavailableResponse(error);
  }

  const { response, user } = session;
  const { pathname, search } = request.nextUrl;

  // Keep the refreshed session cookies on every redirect we produce.
  const redirectWithCookies = (url: URL) => {
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) {
      redirect.cookies.set(cookie);
    }
    return redirect;
  };

  if (!isPublic(pathname) && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", `${pathname}${search}`);
    return redirectWithCookies(url);
  }

  if (pathname === "/login" && user && !request.nextUrl.searchParams.has("error")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return redirectWithCookies(url);
  }

  if (pathname === "/" && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return redirectWithCookies(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
