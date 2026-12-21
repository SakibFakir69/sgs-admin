"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { PricingNav } from "@/components/pricing/PricingNav";
import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  StatCard,
  TableLoading,
} from "@/components/ui/Primitives";
import { apiFetch, errorMessage, usePageTitle } from "@/lib/api";
import type {
  SupplierAccountOrder,
  SupplierAccountOrdersResponse,
  SupplierCompareIssue,
  SupplierCompareResponse,
  SupplierIssueKind,
  SupplierWalletResponse,
} from "@/lib/types";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";

const ORDER_STATUSES = [
  { value: "", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "delivered", label: "Delivered" },
  { value: "failed", label: "Failed" },
];

const RANGES = [1, 3, 7, 14, 30];

const ISSUE_LABELS: Record<SupplierIssueKind, string> = {
  supplier_delivered: "Delivered at supplier",
  supplier_failed: "Failed at supplier",
  supplier_pending: "Supplier still working",
  supplier_partial: "Partly delivered",
  not_linked: "Not linked to shop",
  not_in_shop: "Not in shop",
  not_at_supplier: "Missing at supplier",
  submit_unknown: "Submit unanswered",
};

function issueTone(kind: SupplierIssueKind): string {
  if (kind === "supplier_delivered" || kind === "supplier_failed") return "badge-success";
  if (kind === "not_linked" || kind === "not_in_shop" || kind === "not_at_supplier") {
    return "badge-danger";
  }
  return "badge-warning";
}

function orderStatusTone(status: string): string {
  if (status === "delivered") return "badge-success";
  if (status === "failed") return "badge-danger";
  return "badge-warning";
}

function formatUsdt(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(value)} USDT`;
}

function ShopOrderLink({
  order,
}: {
  order: { id: string; order_number: string; status?: string } | null;
}) {
  if (!order) return <span className="text-muted-text">Not matched</span>;
  return (
    <Link href={`/orders/${order.id}`} className="font-mono text-mono-sm text-acid-lime hover:underline">
      #{order.order_number}
    </Link>
  );
}

export function SupplierAccountClient() {
  usePageTitle("Supplier Account");

  const [wallet, setWallet] = useState<SupplierWalletResponse | null>(null);
  const [walletLoading, setWalletLoading] = useState(true);
  const [walletError, setWalletError] = useState<string | null>(null);

  const [orders, setOrders] = useState<SupplierAccountOrder[]>([]);
  const [orderStatus, setOrderStatus] = useState("");
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [ordersLoaded, setOrdersLoaded] = useState(false);

  const [compare, setCompare] = useState<SupplierCompareResponse | null>(null);
  const [days, setDays] = useState(7);
  const [compareLoading, setCompareLoading] = useState(true);
  const [compareError, setCompareError] = useState<string | null>(null);

  const [refreshing, setRefreshing] = useState(false);

  const loadWallet = useCallback(async () => {
    setWalletLoading(true);
    try {
      const result = await apiFetch<SupplierWalletResponse>("/admin/supplier/wallet");
      setWallet(result);
      setWalletError(null);
    } catch (err) {
      setWalletError(errorMessage(err));
    } finally {
      setWalletLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const query = orderStatus ? `?status=${encodeURIComponent(orderStatus)}` : "";
      const result = await apiFetch<SupplierAccountOrdersResponse>(`/admin/supplier/orders${query}`);
      setOrders(Array.isArray(result?.data) ? result.data : []);
      setOrdersError(null);
    } catch (err) {
      setOrdersError(errorMessage(err));
    } finally {
      setOrdersLoading(false);
      setOrdersLoaded(true);
    }
  }, [orderStatus]);

  const loadCompare = useCallback(async () => {
    setCompareLoading(true);
    try {
      const result = await apiFetch<SupplierCompareResponse>(`/admin/supplier/compare?days=${days}`);
      setCompare(result);
      setCompareError(null);
    } catch (err) {
      setCompareError(errorMessage(err));
    } finally {
      setCompareLoading(false);
    }
  }, [days]);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.allSettled([loadWallet(), loadOrders(), loadCompare()]);
    setRefreshing(false);
  }, [loadWallet, loadOrders, loadCompare]);

  useEffect(() => {
    void loadWallet();
  }, [loadWallet]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    void loadCompare();
  }, [loadCompare]);

  useEffect(() => {
    const handler = () => void refreshAll();
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [refreshAll]);

  const issues: SupplierCompareIssue[] = compare?.issues ?? [];

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Supplier Account"
        subtitle="Read-only view of your RechargeGames wallet, supplier orders and places where the shop and supplier disagree."
        actions={
          <>
            <Link href="/pricing/supplier-catalog" className="btn-secondary">
              <Icon name="inventory_2" />
              Supplier Catalog
            </Link>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void refreshAll()}
              disabled={refreshing}
            >
              <Icon name="refresh" className={refreshing ? "animate-spin" : undefined} />
              Refresh
            </button>
          </>
        }
      />

      <PricingNav />

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard
          label="Wallet balance"
          value={wallet ? formatUsdt(wallet.balance_usdt) : "—"}
          icon="account_balance_wallet"
          accent={wallet?.low ? "danger" : "lime"}
          loading={walletLoading && !wallet}
        />
        <StatCard
          label="Low balance limit"
          value={wallet ? formatUsdt(wallet.low_limit_usdt) : "—"}
          icon="warning"
          accent="warning"
          loading={walletLoading && !wallet}
        />
        <StatCard
          label="Recent ledger entries"
          value={wallet ? formatNumber(wallet.history.length) : "—"}
          icon="receipt_long"
          accent="info"
          loading={walletLoading && !wallet}
        />
        <StatCard
          label="Differences checked"
          value={compare ? formatNumber(compare.checked) : "—"}
          icon="monitoring"
          accent={compare?.issues.length ? "danger" : "violet"}
          loading={compareLoading && !compare}
        />
      </section>

      {wallet?.low ? (
        <div
          role="alert"
          className="flex items-start gap-sm rounded border border-warning/40 bg-warning-container px-md py-sm font-body text-body-sm text-on-warning-container"
        >
          <Icon name="warning" className="text-title-md shrink-0 mt-0.5" />
          <span>
            RechargeGames balance is at or below the low-balance limit (
            {formatUsdt(wallet.low_limit_usdt)}). Top up the supplier wallet to avoid failed automatic orders.
          </span>
        </div>
      ) : null}

      <article className="card card-pad flex flex-col gap-md">
        <header className="flex flex-wrap items-start justify-between gap-sm">
          <div>
            <h2 className="section-title">Wallet history</h2>
            <p className="section-subtitle">
              {wallet?.checked_at
                ? `Snapshot taken ${formatDateTime(wallet.checked_at)}. Cached for up to one minute.`
                : "Latest charges and top-ups on the RechargeGames account."}
            </p>
          </div>
        </header>

        {walletError && !wallet ? (
          <ErrorState message={walletError} onRetry={() => void loadWallet()} />
        ) : (
          <div className="overflow-x-auto border border-border rounded">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Kind</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Balance after</th>
                  <th>Note</th>
                  <th>Shop order</th>
                </tr>
              </thead>
              <tbody>
                {walletLoading && !wallet ? (
                  <TableLoading cols={6} rows={4} />
                ) : !wallet || wallet.history.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        icon="account_balance_wallet"
                        title="No wallet activity"
                        description="Charges and top-ups from RechargeGames will appear here."
                      />
                    </td>
                  </tr>
                ) : (
                  wallet.history.map((entry, index) => (
                    <tr key={`${entry.at ?? "entry"}-${entry.supplier_order_id ?? index}`}>
                      <td className="whitespace-nowrap text-secondary-text">
                        {entry.at ? formatDateTime(entry.at) : "—"}
                      </td>
                      <td>
                        <span className="badge-neutral">
                          {entry.kind ? entry.kind.replace(/_/g, " ") : "entry"}
                        </span>
                      </td>
                      <td
                        className={cn(
                          "text-right tabular-nums font-label",
                          entry.amount_usdt < 0 ? "text-on-danger-container" : "text-on-success-container",
                        )}
                      >
                        {entry.amount_usdt > 0 ? "+" : ""}
                        {formatUsdt(entry.amount_usdt)}
                      </td>
                      <td className="text-right tabular-nums text-secondary-text">
                        {formatUsdt(entry.balance_after_usdt)}
                      </td>
                      <td className="max-w-[260px] truncate text-secondary-text" title={entry.note ?? undefined}>
                        {entry.note || "—"}
                      </td>
                      <td>
                        <ShopOrderLink order={entry.shop_order} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </article>

      <article className="card card-pad flex flex-col gap-md">
        <header className="flex flex-wrap items-start justify-between gap-sm">
          <div>
            <h2 className="section-title">Supplier orders</h2>
            <p className="section-subtitle">Orders exactly as RechargeGames sees them, newest first.</p>
          </div>
          <select
            className="select w-full sm:w-44"
            value={orderStatus}
            onChange={(event) => setOrderStatus(event.target.value)}
            aria-label="Filter supplier orders by status"
          >
            {ORDER_STATUSES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </header>

        {ordersError && orders.length === 0 ? (
          <ErrorState message={ordersError} onRetry={() => void loadOrders()} />
        ) : (
          <div className="overflow-x-auto border border-border rounded">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Supplier order</th>
                  <th>Status</th>
                  <th>Product</th>
                  <th className="text-right">Qty</th>
                  <th>Player</th>
                  <th className="text-right">Price</th>
                  <th>Shop order</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {ordersLoading && !ordersLoaded ? (
                  <TableLoading cols={8} rows={5} />
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        icon="receipt_long"
                        title={orderStatus ? "No supplier orders with this status" : "No supplier orders yet"}
                        description="Orders submitted to RechargeGames will appear here."
                      />
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.supplier_order_id}>
                      <td className="font-mono text-mono-sm text-primary-text whitespace-nowrap">
                        {order.supplier_order_id}
                      </td>
                      <td>
                        <span className={cn("badge", orderStatusTone(order.status))}>
                          {order.status.replace(/_/g, " ")}
                        </span>
                        {order.test ? <span className="badge-neutral ml-xs">test</span> : null}
                      </td>
                      <td className="max-w-[220px]">
                        <p className="truncate font-label text-label-md text-primary-text" title={order.product ?? undefined}>
                          {order.product || "—"}
                        </p>
                        {order.failure_reason ? (
                          <p className="truncate font-body text-body-sm text-on-danger-container" title={order.failure_reason}>
                            {order.failure_reason}
                          </p>
                        ) : null}
                      </td>
                      <td className="text-right tabular-nums">{order.quantity ?? "—"}</td>
                      <td className="font-mono text-mono-sm text-secondary-text whitespace-nowrap">
                        {order.player_id || "—"}
                        {order.server_id ? ` / ${order.server_id}` : ""}
                      </td>
                      <td className="text-right tabular-nums text-secondary-text whitespace-nowrap">
                        {formatUsdt(order.price_usdt)}
                      </td>
                      <td>
                        <ShopOrderLink order={order.shop_order} />
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">
                        {order.created_at ? formatDateTime(order.created_at) : "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </article>

      <article className="card card-pad flex flex-col gap-md">
        <header className="flex flex-wrap items-start justify-between gap-sm">
          <div>
            <h2 className="section-title">Shop vs supplier differences</h2>
            <p className="section-subtitle">
              {compare
                ? `${formatNumber(compare.checked)} order${compare.checked === 1 ? "" : "s"} checked in the last ${compare.days} day${
                    compare.days === 1 ? "" : "s"
                  }. Changes nothing; use the order page to act.`
                : "Find orders where the shop and supplier disagree."}
            </p>
          </div>
          <select
            className="select w-full sm:w-36"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
            aria-label="Days to compare"
          >
            {RANGES.map((value) => (
              <option key={value} value={value}>
                Last {value} day{value === 1 ? "" : "s"}
              </option>
            ))}
          </select>
        </header>

        {compare?.truncated ? (
          <div className="rounded border border-warning/40 bg-warning-container px-md py-sm font-body text-body-sm text-on-warning-container">
            There are more orders than one check covers. Only the newest 500 were compared.
          </div>
        ) : null}

        {compareError && !compare ? (
          <ErrorState message={compareError} onRetry={() => void loadCompare()} />
        ) : compareLoading && !compare ? (
          <LoadingRows label="Comparing shop and supplier orders…" />
        ) : issues.length === 0 ? (
          <EmptyState
            icon="check_circle"
            title="All checked orders agree"
            description="No differences between shop orders and the RechargeGames account in this window."
          />
        ) : (
          <ul className="flex flex-col gap-sm">
            {issues.map((issue, index) => (
              <li
                key={`${issue.kind}-${issue.shop_order?.id ?? issue.supplier_order_ids.join("-")}-${index}`}
                className="rounded border border-border bg-midnight-ink p-sm flex flex-col gap-xs"
              >
                <div className="flex flex-wrap items-center gap-sm">
                  <span className={cn("badge", issueTone(issue.kind))}>
                    {ISSUE_LABELS[issue.kind] ?? issue.kind.replace(/_/g, " ")}
                  </span>
                  <ShopOrderLink order={issue.shop_order} />
                  {issue.shop_order?.status ? (
                    <span className="font-body text-body-sm text-secondary-text">
                      shop: {issue.shop_order.status}
                    </span>
                  ) : null}
                </div>
                <p className="font-body text-body-sm text-primary-text">{issue.message}</p>
                {issue.supplier_order_ids.length > 0 ? (
                  <p className="font-mono text-mono-sm text-secondary-text break-all">
                    Supplier order{issue.supplier_order_ids.length === 1 ? "" : "s"}:{" "}
                    {issue.supplier_order_ids.join(", ")}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </article>
    </div>
  );
}

function LoadingRows({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-sm rounded border border-border bg-midnight-ink px-md py-lg font-body text-body-sm text-secondary-text" role="status">
      <Icon name="refresh" className="animate-spin text-title-md" />
      {label}
    </div>
  );
}
