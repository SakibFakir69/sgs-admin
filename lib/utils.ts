export type Role = "super_admin" | "admin";

export const ORDER_STATUSES = [
  "pending",
  "submitted",
  "confirmed",
  "delivered",
  "rejected",
  "failed",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ["bKash", "Nagad", "Rocket", "Bank"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export function formatBDT(value: number, options?: { compact?: boolean; decimals?: number }): string {
  const n = Number(value) || 0;
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  if (options?.compact) {
    if (abs >= 10000000) return `${sign}৳${(abs / 10000000).toFixed(2)}Cr`;
    if (abs >= 100000) return `${sign}৳${(abs / 100000).toFixed(2)}L`;
    if (abs >= 1000) return `${sign}৳${(abs / 1000).toFixed(1)}K`;
  }
  const digits = options?.decimals ?? 0;
  return `${sign}৳${new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(abs)}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-IN").format(Number(value) || 0);
}

export function formatPercent(value: number, decimals = 1): string {
  const n = Number(value) || 0;
  return `${n > 0 ? "+" : ""}${n.toFixed(decimals)}%`;
}

const DHAKA_TZ = "Asia/Dhaka";

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TZ,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")} ${get("month")}, ${get("hour")}:${get("minute")}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function formatInputDate(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value).getTime();
  if (Number.isNaN(d)) return "—";
  const diff = Math.max(0, Date.now() - d);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min${mins === 1 ? "" : "s"} ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return formatDate(value);
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function roleLabel(role: string): string {
  return role === "super_admin" ? "Super Admin" : "Admin";
}

export function classForStatus(status: OrderStatus): string {
  switch (status) {
    case "delivered":
      return "bg-success-container text-on-success-container border-success/30";
    case "confirmed":
      return "bg-info-container text-on-info-container border-info/30";
    case "submitted":
      return "bg-warning-container text-on-warning-container border-warning/30";
    case "rejected":
      return "bg-danger-container text-on-danger-container border-danger/30";
    case "failed":
      return "bg-elevated-surface text-on-danger-container border-danger/20";
    default:
      return "bg-elevated-surface text-secondary-text border-border";
  }
}

export function orderStatusLabel(status: string, paymentMethod?: string): string {
  const map: Record<string, string> = {
    pending: "Pending",
    submitted: "Submitted",
    confirmed: "Confirmed",
    delivered: "Delivered",
    rejected: "Rejected",
    failed: "Failed",
  };
  const base = map[status] ?? status;
  if (paymentMethod && ["submitted", "confirmed", "rejected"].includes(status)) {
    return `${base} (${paymentMethod})`;
  }
  return base;
}

export function orderCodeToDisplay(code: string): string {
  return code.startsWith("#") ? code : `#${code}`;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function toCsv(rows: Array<Record<string, unknown>>, columns: Array<{ key: string; label: string }>): string {
  const header = columns.map((c) => csvEscape(c.label)).join(",");
  const body = rows.map((row) => columns.map((c) => csvEscape(row[c.key])).join(",")).join("\n");
  return `${header}\n${body}`;
}

export type RangeKey = "daily" | "weekly" | "monthly" | "custom" | "7d" | "30d" | "90d" | "month" | "all";

export interface ResolvedRange {
  key: string;
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  label: string;
}

export function resolveRange(key: string | null | undefined, fromParam?: string | null, toParam?: string | null): ResolvedRange {
  const now = new Date();
  const to = now;
  let start: Date;
  let previousStart: Date;
  let previousEnd: Date;
  let normalized = key || "monthly";
  let label = "Last 30 days";

  if (normalized === "daily") {
    start = new Date(to.getTime() - 24 * 60 * 60 * 1000);
    label = "Last 24 hours";
  } else if (normalized === "weekly" || normalized === "7d") {
    start = new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);
    normalized = key === "7d" ? "7d" : "weekly";
    label = "Last 7 days";
  } else if (normalized === "90d") {
    start = new Date(to.getTime() - 90 * 24 * 60 * 60 * 1000);
    label = "Last 90 days";
  } else if (normalized === "month") {
    start = new Date(to.getFullYear(), to.getMonth(), 1);
    label = "This month";
  } else if (normalized === "all") {
    start = new Date(2020, 0, 1);
    label = "All time";
  } else if (normalized === "custom" && fromParam && toParam) {
    const f = new Date(`${fromParam}T00:00:00`);
    const t = new Date(`${toParam}T23:59:59`);
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime()) && f <= t) {
      start = f;
      const span = t.getTime() - f.getTime();
      const toDate = t;
      previousEnd = new Date(f.getTime() - 1);
      previousStart = new Date(previousEnd.getTime() - span);
      return {
        key: "custom",
        from: f.toISOString(),
        to: toDate.toISOString(),
        previousFrom: previousStart.toISOString(),
        previousTo: previousEnd.toISOString(),
        label: `${formatDate(f.toISOString())} – ${formatDate(t.toISOString())}`,
      };
    }
    normalized = "monthly";
    start = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    label = "Last 30 days";
  } else {
    normalized = "monthly";
    start = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    label = "Last 30 days";
  }

  const span = to.getTime() - start.getTime();
  previousEnd = new Date(start.getTime() - 1);
  previousStart = new Date(previousEnd.getTime() - span);

  return {
    key: normalized,
    from: start.toISOString(),
    to: to.toISOString(),
    previousFrom: previousStart.toISOString(),
    previousTo: previousEnd.toISOString(),
    label,
  };
}

export function growthPercent(current: number, previous: number): number | null {
  if (!previous) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

export function clampNumber(value: unknown, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function parseId(value: string | undefined): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export const CATEGORIES = ["Ads", "Hosting", "Staff", "Software", "Logistics", "Utilities", "Other"] as const;
export const PAYMENT_ACCOUNTS = ["bKash", "Nagad", "Rocket", "Bank", "Cash"] as const;
