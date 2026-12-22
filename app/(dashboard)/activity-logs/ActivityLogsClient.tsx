"use client";

import { useCallback, useEffect, useState } from "react";

import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  StatCard,
  TableLoading,
} from "@/components/ui/Primitives";
import { apiFetch, buildQuery, useDebouncedValue, usePageTitle } from "@/lib/api";
import type { ActivityLogsResponse } from "@/lib/types";
import { cn, formatDateTime, formatNumber, roleLabel, timeAgo } from "@/lib/utils";

const ENTITY_TYPES = [
  "orders",
  "games",
  "packages",
  "payments",
  "customers",
  "support",
  "coupons",
  "notifications",
  "banners",
  "settings",
  "users",
  "finance",
  "reports",
] as const;

function entityBadge(entity: string | null) {
  switch (entity) {
    case "orders":
      return "badge-violet";
    case "payments":
    case "finance":
      return "badge-warning";
    case "customers":
    case "users":
      return "badge-info";
    case "support":
      return "badge-lime";
    default:
      return "badge-neutral";
  }
}

function actionTone(action: string) {
  if (/delete|remove|reject|fail|void|suspend/i.test(action)) return "text-on-danger-container";
  if (/create|add|approve|confirm|deliver|activate/i.test(action)) return "text-acid-lime";
  if (/update|patch|edit|settings/i.test(action)) return "text-on-info-container";
  return "text-primary-text";
}

export function ActivityLogsClient() {
  usePageTitle("Activity logs");

  const [searchInput, setSearchInput] = useState("");
  const [entityType, setEntityType] = useState("all");
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<ActivityLogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<ActivityLogsResponse>(
          `/admin/activity-logs${buildQuery({
            search: search || undefined,
            entityType: entityType === "all" ? undefined : entityType,
            action: action.trim() || undefined,
            from: from || undefined,
            to: to || undefined,
            page,
            limit: 30,
          })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load activity logs.");
      } finally {
        setLoading(false);
      }
    },
    [search, entityType, action, from, to, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, entityType, action, from, to]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  const logs = result?.data ?? [];
  const stats = result?.stats;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Activity logs"
        subtitle="Audit trail of every action performed by admins in the console."
        badge={
          <span className="badge-neutral" title="Retention policy">
            <Icon name="schedule" />
            30-day retention
          </span>
        }
        actions={
          <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
            <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
            Refresh
          </button>
        }
      />

      <p className="flex items-center gap-xs -mt-sm font-body text-body-sm text-secondary-text">
        <Icon name="info" className="text-info shrink-0" />
        Logs older than 30 days are deleted automatically.
      </p>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-md">
        <StatCard label="Last 24 hours" value={stats ? formatNumber(stats.last24h) : "—"} icon="history" accent="violet" loading={loading && !result} />
        <StatCard label="Last 7 days" value={stats ? formatNumber(stats.last7d) : "—"} icon="calendar_today" accent="info" loading={loading && !result} />
        <StatCard label="Active actors" value={stats ? formatNumber(stats.activeActors) : "—"} icon="group" accent="lime" loading={loading && !result} />
      </section>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_160px_160px_150px_150px] gap-sm">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search description, actor or entity…"
            className="input pl-9"
            aria-label="Search activity"
          />
        </div>
        <select className="select" value={entityType} onChange={(event) => setEntityType(event.target.value)} aria-label="Filter by entity">
          <option value="all">All entities</option>
          {ENTITY_TYPES.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <input
          className="input"
          value={action}
          onChange={(event) => setAction(event.target.value)}
          placeholder="Action filter"
          maxLength={200}
          aria-label="Filter by action"
        />
        <input type="date" className="input" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="From date" />
        <input type="date" className="input" value={to} onChange={(event) => setTo(event.target.value)} aria-label="To date" />
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Description</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={6} rows={8} />
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        icon="history"
                        title="No activity found"
                        description={search || entityType !== "all" || action ? "Try a different search or filter." : "Admin actions will be recorded here as they happen."}
                      />
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => {
                    const metadataKeys = Object.keys(log.metadata ?? {});
                    const isOpen = expanded === log.id;
                    return (
                      <tr key={log.id} className="align-top">
                        <td className="whitespace-nowrap">
                          <p className="font-label text-label-md text-primary-text">{formatDateTime(log.created_at)}</p>
                          <p className="font-body text-body-sm text-secondary-text">{timeAgo(log.created_at)}</p>
                        </td>
                        <td className="max-w-[200px]">
                          <p className="truncate font-label text-label-md text-primary-text">
                            {log.actor_name || "System"}
                          </p>
                          <p className="truncate font-body text-body-sm text-secondary-text">
                            {log.actor_email || "—"}
                          </p>
                          {log.actor_role ? (
                            <span className={cn("badge mt-xs", log.actor_role === "super_admin" ? "badge-lime" : "badge-violet")}>
                              {roleLabel(log.actor_role)}
                            </span>
                          ) : null}
                        </td>
                        <td>
                          <span className={cn("font-mono text-mono-sm", actionTone(log.action))}>{log.action}</span>
                        </td>
                        <td>
                          {log.entity_type ? (
                            <span className={cn("badge capitalize", entityBadge(log.entity_type))}>{log.entity_type}</span>
                          ) : (
                            <span className="text-secondary-text">—</span>
                          )}
                          {log.entity_id ? (
                            <p className="mt-xs font-mono text-mono-sm text-secondary-text">{log.entity_id.slice(0, 8)}…</p>
                          ) : null}
                        </td>
                        <td className="max-w-[320px]">
                          <p className="font-body text-body-sm text-primary-text whitespace-pre-line">
                            {log.description || "—"}
                          </p>
                        </td>
                        <td>
                          {metadataKeys.length > 0 ? (
                            <button
                              type="button"
                              className="btn-icon w-8 h-8"
                              onClick={() => setExpanded(isOpen ? null : log.id)}
                              aria-label={isOpen ? "Hide metadata" : "Show metadata"}
                              aria-expanded={isOpen}
                            >
                              <Icon name={isOpen ? "expand_less" : "expand_more"} />
                            </button>
                          ) : null}
                          {isOpen ? (
                            <div className="mt-sm w-64 rounded border border-border bg-midnight-ink p-sm">
                              <pre className="whitespace-pre-wrap break-all font-mono text-[11px] text-secondary-text">
                                {JSON.stringify(log.metadata, null, 2)}
                              </pre>
                              {log.ip ? (
                                <p className="mt-xs font-mono text-mono-sm text-secondary-text">IP: {log.ip}</p>
                              ) : null}
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {result ? (
            <Pagination
              page={result.pagination.page}
              limit={result.pagination.limit}
              total={result.pagination.total}
              onPageChange={(next) => {
                if (next >= 1) setPage(next);
              }}
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
