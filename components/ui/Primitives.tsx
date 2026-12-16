import type { ReactNode } from "react";
import Link from "next/link";

import { Icon, type IconName } from "./Icon";
import { classForStatus, cn, formatNumber, orderStatusLabel, type OrderStatus } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  badge,
  actions,
}: {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="flex flex-col md:flex-row md:items-center justify-between gap-md">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-sm">
          <h1 className="page-title">{title}</h1>
          {badge}
        </div>
        {subtitle ? <p className="page-subtitle max-w-[672px] text-balance">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-sm shrink-0">{actions}</div> : null}
    </section>
  );
}

const accentMap: Record<string, { icon: string; value?: string }> = {
  violet: { icon: "text-voltage-violet" },
  lime: { icon: "text-acid-lime", value: "text-acid-lime" },
  info: { icon: "text-info" },
  warning: { icon: "text-warning" },
  danger: { icon: "text-danger" },
};

export function StatCard({
  label,
  value,
  icon,
  accent = "violet",
  trend,
  trendTone,
  hint,
  loading,
}: {
  label: string;
  value: ReactNode;
  icon: IconName;
  accent?: keyof typeof accentMap;
  trend?: string;
  trendTone?: "success" | "warning" | "danger" | "neutral";
  hint?: ReactNode;
  loading?: boolean;
}) {
  const toneClasses: Record<string, string> = {
    success: "bg-success-container text-on-success-container",
    warning: "bg-warning-container text-on-warning-container",
    danger: "bg-danger-container text-on-danger-container",
    neutral: "bg-elevated-surface text-secondary-text",
  };
  const a = accentMap[accent] ?? accentMap.violet;
  if (loading) {
    return (
      <article className="card card-pad flex flex-col gap-sm">
        <div className="skeleton h-4 w-24" />
        <div className="skeleton h-8 w-40" />
        <div className="skeleton h-3 w-32" />
      </article>
    );
  }
  return (
    <article className="card card-pad flex flex-col gap-sm min-w-0">
      <header className="flex items-center justify-between gap-sm">
        <h2 className="font-label text-label-md text-secondary-text">{label}</h2>
        <Icon name={icon} className={cn("text-title-lg", a.icon)} />
      </header>
      <div className="flex flex-wrap items-baseline justify-between gap-sm">
        <p className={cn("font-display text-display-sm tabular-nums truncate", a.value ?? "text-primary-text")}>{value}</p>
        {trend ? (
          <span className={cn("badge tabular-nums", toneClasses[trendTone ?? "success"])}>{trend}</span>
        ) : null}
      </div>
      {hint ? <p className="font-body text-body-sm text-secondary-text tabular-nums">{hint}</p> : null}
    </article>
  );
}

export function StatusBadge({ status, method, dot = true }: { status: string; method?: string; dot?: boolean }) {
  const tone = classForStatus(status as OrderStatus);
  return (
    <span className={cn("inline-flex items-center gap-xs px-sm py-xs rounded-sm border font-label text-label-sm whitespace-nowrap", tone)}>
      {dot ? <span className="w-1.5 h-1.5 rounded-full bg-current opacity-80" aria-hidden="true" /> : null}
      <span>{orderStatusLabel(status, method)}</span>
    </span>
  );
}

export function Pagination({
  page,
  limit,
  total,
  onPageChange,
}: {
  page: number;
  limit: number;
  total: number;
  onPageChange: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  if (total === 0) return null;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-sm px-md py-sm border-t border-border">
      <p className="font-body text-body-sm text-secondary-text tabular-nums">
        Showing {formatNumber(from)}–{formatNumber(to)} of {formatNumber(total)}
      </p>
      <div className="flex items-center gap-xs">
        <button type="button" className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </button>
        <span className="px-sm font-label text-label-md text-secondary-text tabular-nums">
          Page {page} / {totalPages}
        </span>
        <button type="button" className="btn-secondary btn-sm" disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}

export function EmptyState({
  icon = "inbox",
  title,
  description,
  action,
}: {
  icon?: IconName;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center gap-sm py-xl px-md">
      <div className="w-11 h-11 rounded bg-elevated-surface border border-border flex items-center justify-center text-secondary-text">
        <Icon name={icon} className="text-title-lg" />
      </div>
      <h3 className="font-title text-title-lg text-primary-text">{title}</h3>
      {description ? <p className="font-body text-body-sm text-secondary-text max-w-[384px]">{description}</p> : null}
      {action ? <div className="mt-sm">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
  backHref,
  backLabel,
}: {
  message: string;
  onRetry?: () => void;
  backHref?: string;
  backLabel?: string;
}) {
  const notFound = /not found/i.test(message);
  return (
    <div className="card card-pad flex flex-col items-center text-center gap-sm py-xl">
      <div className="w-11 h-11 rounded bg-danger-container border border-danger/30 flex items-center justify-center text-on-danger-container">
        <Icon name={notFound ? "search" : "warning"} className="text-title-lg" />
      </div>
      <h3 className="font-title text-title-lg text-primary-text">
        {notFound ? "Not found" : "Something went wrong"}
      </h3>
      <p className="font-body text-body-sm text-secondary-text max-w-[448px]">{message}</p>
      {onRetry || backHref ? (
        <div className="flex flex-wrap items-center justify-center gap-sm mt-sm">
          {backHref ? (
            <Link href={backHref} className="btn-secondary btn-sm">
              <Icon name="arrow_back" />
              {backLabel ?? "Go back"}
            </Link>
          ) : null}
          {onRetry ? (
            <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
              <Icon name="refresh" />
              Try again
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function LoadingCard({ rows = 4 }: { rows?: number }) {
  return (
    <div className="card card-pad flex flex-col gap-md">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-md">
          <div className="skeleton h-9 w-9 rounded" />
          <div className="flex-1 flex flex-col gap-xs">
            <div className="skeleton h-3 w-1/3" />
            <div className="skeleton h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableLoading({ cols = 6, rows = 6 }: { cols?: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r}>
          {Array.from({ length: cols }).map((_, c) => (
            <td key={c} className="px-md py-sm">
              <div className="skeleton h-4" style={{ width: `${50 + ((r + c) % 4) * 12}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
