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
  StatusBadge,
  TableLoading,
} from "@/components/ui/Primitives";
import { apiFetch, buildQuery, useDebouncedValue, usePageTitle, useSearchParamState } from "@/lib/api";
import type { Order, Paginated } from "@/lib/types";
import { cn, formatBDT, formatDateTime, formatNumber } from "@/lib/utils";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "submitted", label: "Submitted" },
  { key: "confirmed", label: "Confirmed" },
  { key: "delivered", label: "Delivered" },
  { key: "rejected", label: "Rejected" },
  { key: "failed", label: "Failed" },
];

const METHODS = [
  { value: "", label: "All methods" },
  { value: "bkash", label: "bKash" },
  { value: "nagad", label: "Nagad" },
  { value: "bank", label: "Bank" },
];

const REFUND_FILTERS = [
  { value: "", label: "All refund states" },
  { value: "none", label: "No refund" },
  { value: "pending", label: "Refund pending" },
  { value: "refunded", label: "Refunded" },
];

export function OrdersClient() {
  const searchParams = useSearchParams();
  usePageTitle("Orders");

  const statusParam = searchParams.get("status") ?? "all";
  const status = STATUS_TABS.some((tab) => tab.key === statusParam) ? statusParam : "all";
  const [searchInput, setSearchInput] = useSearchParamState("search");
  const [method, setMethod] = useSearchParamState("method");
  const [refundStatus, setRefundStatus] = useSearchParamState("refundStatus");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<Paginated<Order> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<Paginated<Order>>(
          `/admin/orders${buildQuery({
            status,
            search: search || undefined,
            paymentMethod: method || undefined,
            refundStatus: refundStatus || undefined,
            page,
            limit: 20,
          })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load orders.");
      } finally {
        setLoading(false);
      }
    },
    [status, search, method, refundStatus, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [status, search, method, refundStatus]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  const statusHref = (key: string) => (key === "all" ? "/orders" : `/orders?status=${key}`);
  const orders = result?.data ?? [];
  const pagination = result?.pagination;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Orders"
        subtitle="Verify payments, confirm orders and deliver top-ups. Manual top-ups require payment verification before delivery."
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
            href={statusHref(tab.key)}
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

      <div className="card card-pad flex flex-col md:flex-row gap-sm md:items-center">
        <div className="relative flex-1">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search order number, player UID, TrxID or order ID…"
            className="input pl-9"
            aria-label="Search orders"
          />
        </div>
        <select
          value={method}
          onChange={(event) => setMethod(event.target.value)}
          className="select md:w-44"
          aria-label="Filter by payment method"
        >
          {METHODS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          value={refundStatus}
          onChange={(event) => setRefundStatus(event.target.value)}
          className="select md:w-44"
          aria-label="Filter by refund state"
        >
          {REFUND_FILTERS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {searchInput ? (
          <button type="button" className="btn-ghost btn-sm" onClick={() => setSearchInput("")}>
            Clear
          </button>
        ) : null}
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Product / Player</th>
                  <th>Payment</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={7} rows={6} />
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        icon="shopping_bag"
                        title="No orders found"
                        description={
                          search || method || refundStatus
                            ? "Try a different search term, payment method or refund filter."
                            : "Orders will appear here as customers check out."
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link
                          href={`/orders/${order.id}`}
                          className="font-mono text-mono-sm text-acid-lime hover:underline"
                        >
                          {order.order_number}
                        </Link>
                      </td>
                      <td className="max-w-[230px]">
                        <p className="truncate font-label text-label-md text-primary-text">{order.product_name}</p>
                        <p className="truncate font-mono text-mono-sm text-secondary-text">
                          {order.player_id ? `UID: ${order.player_id}` : "No player ID"}
                        </p>
                      </td>
                      <td>
                        <p className="font-label text-label-md text-primary-text capitalize">
                          {order.payment_method || "—"}
                        </p>
                        <p className="truncate font-mono text-mono-sm text-secondary-text">
                          {order.payment_id || "No TrxID"}
                        </p>
                      </td>
                      <td className="text-right">
                        <p className="font-label text-label-md text-primary-text tabular-nums">
                          {formatBDT(Number(order.amount) || 0)}
                        </p>
                        <p className="font-body text-body-sm text-secondary-text tabular-nums">
                          {order.profit === null || order.profit === undefined
                            ? "Profit n/a"
                            : `Profit ${formatBDT(Number(order.profit))}`}
                        </p>
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-xs">
                          <StatusBadge status={order.status} method={order.payment_method ?? undefined} />
                          {order.refund_status === "pending" ? (
                            <span className="badge badge-warning">Refund pending</span>
                          ) : order.refund_status === "refunded" ? (
                            <span className="badge badge-info">
                              Refunded
                              {order.refund_amount !== null && order.refund_amount !== undefined
                                ? ` ${formatBDT(Number(order.refund_amount))}`
                                : ""}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap font-body text-body-sm text-secondary-text">
                        {formatDateTime(order.created_at)}
                      </td>
                      <td>
                        <Link href={`/orders/${order.id}`} className="btn-secondary btn-sm">
                          Manage
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {pagination ? (
            <Pagination
              page={pagination.page}
              limit={pagination.limit}
              total={pagination.total}
              onPageChange={(next) => {
                if (next < 1) return;
                setPage(next);
              }}
            />
          ) : null}
        </div>
      )}

      {result ? (
        <p className="font-body text-body-sm text-secondary-text">
          {formatNumber(result.pagination.total)} order{result.pagination.total === 1 ? "" : "s"} in this view.
        </p>
      ) : null}
    </div>
  );
}
