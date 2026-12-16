"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  TableLoading,
} from "@/components/ui/Primitives";
import { apiFetch, buildQuery, useDebouncedValue, usePageTitle, useSearchParamState } from "@/lib/api";
import type { Paginated, SupportTicket } from "@/lib/types";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "open", label: "Open" },
  { key: "in_progress", label: "In progress" },
  { key: "resolved", label: "Resolved" },
  { key: "closed", label: "Closed" },
];

function statusClass(status: string) {
  if (status === "open") return "badge-warning";
  if (status === "in_progress") return "badge-info";
  if (status === "resolved") return "badge-success";
  return "badge-neutral";
}

export function SupportClient() {
  const searchParams = useSearchParams();
  usePageTitle("Support");

  const statusParam = searchParams.get("status") ?? "all";
  const status = STATUS_TABS.some((tab) => tab.key === statusParam) ? statusParam : "all";
  const [searchInput, setSearchInput] = useSearchParamState("search");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<Paginated<SupportTicket> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<Paginated<SupportTicket>>(
          `/admin/support${buildQuery({ status, search: search || undefined, page, limit: 20 })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load support tickets.");
      } finally {
        setLoading(false);
      }
    },
    [status, search, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [status, search]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  const tickets = result?.data ?? [];

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Support"
        subtitle="Respond to customer tickets, resolve issues and keep an eye on open conversations."
        actions={
          <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
            <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
            Refresh
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-xs">
        {STATUS_TABS.map((tab) => (
          <Link
            key={tab.key}
            href={tab.key === "all" ? "/support" : `/support?status=${tab.key}`}
            className={cn(
              "px-sm py-1.5 rounded-sm font-label text-label-md border transition-colors",
              status === tab.key
                ? "bg-violet-container text-on-violet-container border-voltage-violet"
                : "border-border text-secondary-text hover:text-primary-text bg-surface",
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <div className="card card-pad">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search subject, message, ticket ID or order ID…"
            className="input pl-9"
            aria-label="Search support tickets"
          />
        </div>
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Customer</th>
                  <th>Order</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={6} rows={6} />
                ) : tickets.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        icon="support_agent"
                        title="No support tickets found"
                        description={
                          search
                            ? "Try a different search term."
                            : "Customer support requests will appear here."
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  tickets.map((ticket) => (
                    <tr key={ticket.id}>
                      <td className="max-w-[300px]">
                        <p className="truncate font-label text-label-md text-primary-text">{ticket.subject}</p>
                        <p className="truncate font-body text-body-sm text-secondary-text">{ticket.message}</p>
                      </td>
                      <td>
                        <p className="font-label text-label-md text-primary-text">{ticket.users?.name || "Unnamed"}</p>
                        <p className="truncate font-body text-body-sm text-secondary-text max-w-[180px]">
                          {ticket.users?.email || "—"}
                        </p>
                      </td>
                      <td>
                        {ticket.orders ? (
                          <Link
                            href={`/orders/${ticket.orders.id}`}
                            className="font-mono text-mono-sm text-acid-lime hover:underline"
                          >
                            {ticket.orders.order_number}
                          </Link>
                        ) : (
                          <span className="text-secondary-text">—</span>
                        )}
                      </td>
                      <td>
                        <span className={cn("badge capitalize", statusClass(ticket.status))}>
                          {ticket.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">{formatDateTime(ticket.created_at)}</td>
                      <td>
                        <Link href={`/support/${ticket.id}`} className="btn-secondary btn-sm">
                          {ticket.status === "open" || ticket.status === "in_progress" ? "Respond" : "View"}
                        </Link>
                      </td>
                    </tr>
                  ))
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

      {result ? (
        <p className="font-body text-body-sm text-secondary-text">
          {formatNumber(result.pagination.total)} ticket{result.pagination.total === 1 ? "" : "s"} in this view.
        </p>
      ) : null}
    </div>
  );
}
