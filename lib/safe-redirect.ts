/**
 * Returns `value` only when it is a path on this site, otherwise `fallback`.
 * Browsers read `\` as `/` and drop tabs and newlines, so "/\evil.com" would
 * otherwise send a freshly signed-in admin to another site.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/"): string {
  if (!value) return fallback;
  if (
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return fallback;
  }

  try {
    const base = "http://redirect.local";
    const url = new URL(value, base);
    if (url.origin !== base) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
