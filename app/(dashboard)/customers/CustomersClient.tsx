"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, PageHeader, Pagination } from "@/components/ui/Primitives";
import { apiFetch, buildQuery, useDebouncedValue, usePageTitle, useSearchParamState } from "@/lib/api";
import type { Customer, Paginated } from "@/lib/types";
import { cn, formatDate, formatNumber } from "@/lib/utils";

export function CustomersClient() {
  usePageTitle("Customers");
  const [searchInput, setSearchInput] = useSearchParamState("search");
  const [status, setStatus] = useState("all");
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<Paginated<Customer> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<Paginated<Customer>>(
          `/admin/customers${buildQuery({
            search: search || undefined,
            status,
            includeDeleted: includeDeleted ? "true" : undefined,
            page,
            limit: 20,
          })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load customers.");
      } finally {
        setLoading(false);
      }
    },
    [search, status, includeDeleted, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, status, includeDeleted]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  const customers = result?.data ?? [];

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Customers"
        subtitle="Search customer accounts, review order history and manage account status."
        actions={
          <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
            <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
            Refresh
          </button>
        }
      />

      <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_180px_auto] gap-sm md:items-center">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search name, email or customer ID…"
            className="input pl-9"
            aria-label="Search customers"
          />
        </div>
        <select
          className="select"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter by status"
        >
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer md:px-sm">
          <input
            type="checkbox"
            checked={includeDeleted}
            onChange={(event) => setIncludeDeleted(event.target.checked)}
            className="accent-voltage-violet"
          />
          Include deleted
        </label>
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th>ID</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <tr>
                    <td colSpan={5} className="p-md">
                      <div className="flex flex-col gap-sm">
                        <div className="skeleton h-4 w-1/2" />
                        <div className="skeleton h-4 w-2/3" />
                        <div className="skeleton h-4 w-1/3" />
                      </div>
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={5}>
                      <EmptyState
                        icon="group"
                        title="No customers found"
                        description={
                          search || status !== "all" || includeDeleted
                            ? "Try a different search term or filter."
                            : "Customer accounts will appear here after sign up."
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  customers.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <p className="font-label text-label-md text-primary-text">{customer.name || "Unnamed customer"}</p>
                        <p className="font-body text-body-sm text-secondary-text break-all">{customer.email}</p>
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-xs">
                          <span
                            className={cn(
                              "badge",
                              customer.status === "active"
                                ? "badge-success"
                                : customer.status === "suspended"
                                  ? "badge-danger"
                                  : "badge-neutral",
                            )}
                          >
                            {customer.status}
                          </span>
                          {customer.is_deleted ? <span className="badge-danger">Deleted</span> : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">{formatDate(customer.created_at)}</td>
                      <td className="font-mono text-mono-sm text-secondary-text">{customer.id.slice(0, 8)}…</td>
                      <td>
                        <Link href={`/customers/${customer.id}`} className="btn-secondary btn-sm">
                          View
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
          {formatNumber(result.pagination.total)} customer{result.pagination.total === 1 ? "" : "s"} in this view.
        </p>
      ) : null}
    </div>
  );
}
