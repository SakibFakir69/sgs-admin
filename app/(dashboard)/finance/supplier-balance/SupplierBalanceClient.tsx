"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, PageHeader, StatCard, TableLoading } from "@/components/ui/Primitives";
import { downloadCsv, usePageTitle } from "@/lib/api";
import { rtkErrorMessage, useGetSupplierBalanceQuery, useGetSupplierSpendQuery } from "@/lib/redux/api";
import type { SupplierSpendMonth } from "@/lib/types";
import { cn, formatBDT, formatDate, formatDateTime, formatNumber, toCsv } from "@/lib/utils";

type SortKey = "totalAmount" | "purchases" | "supplier";

function usdt(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return `${new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value))} USDT`;
}

function monthLabel(month: string, short = false): string {
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return month;
  return new Intl.DateTimeFormat("en-GB", { month: short ? "short" : "long", year: short ? "2-digit" : "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

export function SupplierBalanceClient() {
  usePageTitle("Supplier spend");

  const {
    data: spend,
    error: spendQueryError,
    isLoading: spendLoading,
    isFetching: spendFetching,
    refetch: refetchSpend,
  } = useGetSupplierSpendQuery(undefined, { refetchOnMountOrArgChange: 60 });
  const { data, error: queryError, isFetching: loading, refetch } = useGetSupplierBalanceQuery();
  const spendError = spendQueryError ? rtkErrorMessage(spendQueryError, "Unable to load RechargeGames spending.") : null;
  const error = queryError ? rtkErrorMessage(queryError, "Unable to load supplier purchases.") : null;
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("totalAmount");

  useEffect(() => {
    const handler = () => {
      void refetch();
      void refetchSpend();
    };
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [refetch, refetchSpend]);

  const rows = useMemo(() => {
    const list = data?.data ?? [];
    const term = search.trim().toLowerCase();
    return list
      .filter((row) => !term || row.supplier.toLowerCase().includes(term))
      .sort((a, b) => {
        if (sortKey === "supplier") return a.supplier.localeCompare(b.supplier);
        return b[sortKey] - a[sortKey];
      });
  }, [data, search, sortKey]);

  const months = useMemo(() => spend?.months ?? [], [spend]);
  const chartMonths = useMemo(() => [...months].reverse(), [months]);

  function exportCsv() {
    const csv = toCsv(
      months.map((row) => ({ ...row })),
      [
        { key: "month", label: "Month" },
        { key: "orders", label: "Orders" },
        { key: "delivered", label: "Delivered" },
        { key: "failed", label: "Failed" },
        { key: "cost_usdt", label: "Cost (USDT)" },
        { key: "cost_bdt", label: "Cost (BDT)" },
        { key: "revenue_bdt", label: "Revenue (BDT)" },
        { key: "profit_bdt", label: "Profit (BDT)" },
      ],
    );
    downloadCsv("rechargegames-spend.csv", csv);
  }

  const wallet = spend?.wallet;
  const month = spend?.this_month;
  const busy = loading || spendFetching;
  const totals = data?.totals;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Supplier spend"
        subtitle="What RechargeGames top-ups cost you each month, your wallet balance, and manual supplier purchases."
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void refetch();
                void refetchSpend();
              }}
              disabled={busy}
            >
              <Icon name="refresh" className={busy ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-secondary" onClick={exportCsv} disabled={months.length === 0}>
              <Icon name="download" />
              Export
            </button>
            <Link href="/pricing/supplier-account" className="btn-primary">
              <Icon name="account_balance_wallet" />
              Supplier orders
            </Link>
          </>
        }
      />

      {spendError && !spend ? (
        <ErrorState message={spendError} onRetry={() => void refetchSpend()} />
      ) : (
        <>
          {wallet && !wallet.configured ? (
            <div role="alert" className="flex items-start gap-sm rounded border border-warning/40 bg-warning-container px-md py-sm font-body text-body-sm text-on-warning-container">
              <Icon name="warning" className="text-title-md shrink-0 mt-[2px]" />
              <p>The RechargeGames API key is not configured on the server, so the wallet balance cannot be read.</p>
            </div>
          ) : wallet?.low ? (
            <div role="alert" className="flex items-start gap-sm rounded border border-danger/40 bg-danger-container px-md py-sm font-body text-body-sm text-on-danger-container">
              <Icon name="error" className="text-title-md shrink-0 mt-[2px]" />
              <p>
                Wallet balance is low ({usdt(wallet.balance_usdt)}, limit {usdt(wallet.low_limit_usdt)}). Top up RechargeGames
                soon or new orders may fail at the supplier.
              </p>
            </div>
          ) : null}
          {wallet?.error ? (
            <p className="font-body text-body-sm text-warning -mt-sm">Wallet check failed: {wallet.error}</p>
          ) : null}
          {spend && spend.usdt_rate === null ? (
            <p className="font-body text-body-sm text-warning -mt-sm">
              No USDT → BDT rate is set, so taka amounts may be missing.{" "}
              <Link href="/settings#supplier-pricing" className="underline">
                Set it in Settings
              </Link>
              .
            </p>
          ) : null}

          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-md">
            <StatCard
              label="Wallet balance"
              value={wallet?.balance_usdt === null || wallet?.balance_usdt === undefined ? "—" : usdt(wallet.balance_usdt)}
              icon="account_balance_wallet"
              accent={wallet?.low ? "danger" : "lime"}
              hint={
                wallet?.balance_bdt !== null && wallet?.balance_bdt !== undefined
                  ? `≈ ${formatBDT(wallet.balance_bdt)}${wallet.checked_at ? ` · checked ${formatDateTime(wallet.checked_at)}` : ""}`
                  : spend?.usdt_rate
                    ? `Rate ${formatBDT(spend.usdt_rate, { decimals: 2 })} / USDT`
                    : undefined
              }
              loading={spendLoading}
            />
            <StatCard
              label="Cost this month"
              value={month ? formatBDT(month.cost_bdt) : "—"}
              icon="payments"
              accent="warning"
              hint={month ? usdt(month.cost_usdt) : undefined}
              loading={spendLoading}
            />
            <StatCard
              label="Revenue this month"
              value={month ? formatBDT(month.revenue_bdt) : "—"}
              icon="trending_up"
              accent="info"
              hint={month ? `${formatNumber(month.orders)} supplier orders` : undefined}
              loading={spendLoading}
            />
            <StatCard
              label="Profit this month"
              value={month ? formatBDT(month.profit_bdt) : "—"}
              icon="savings"
              accent={month && month.profit_bdt < 0 ? "danger" : "lime"}
              hint={
                month ? `${formatNumber(month.delivered)} delivered · ${formatNumber(month.failed)} failed` : undefined
              }
              loading={spendLoading}
            />
          </section>

          <section className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-md items-start">
            <article className="card card-pad flex flex-col gap-md min-w-0">
              <header className="flex flex-wrap items-center justify-between gap-sm">
                <div>
                  <h2 className="section-title">Monthly cost vs. profit</h2>
                  <p className="section-subtitle">Last 12 months of RechargeGames orders, in taka.</p>
                </div>
                <div className="flex items-center gap-md font-body text-body-sm text-secondary-text">
                  <span className="flex items-center gap-xs">
                    <span className="w-2.5 h-2.5 rounded-sm bg-voltage-violet" aria-hidden="true" /> Cost
                  </span>
                  <span className="flex items-center gap-xs">
                    <span className="w-2.5 h-2.5 rounded-sm bg-acid-lime" aria-hidden="true" /> Profit
                  </span>
                </div>
              </header>
              {spendLoading ? <div className="skeleton h-[220px] w-full" /> : <MonthBars months={chartMonths} />}
            </article>

            <article className="card card-pad flex flex-col gap-sm min-w-0">
              <header>
                <h2 className="section-title">Recent wallet top-ups</h2>
                <p className="section-subtitle">Money added to your RechargeGames wallet.</p>
              </header>
              {spendLoading ? (
                Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-10 w-full" />)
              ) : !spend?.topups.length ? (
                <p className="font-body text-body-sm text-secondary-text py-md">No top-ups found.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {spend.topups.slice(0, 10).map((topup, index) => (
                    <li key={`${topup.at ?? "x"}-${index}`} className="py-sm flex items-center justify-between gap-sm">
                      <div className="min-w-0">
                        <p className="font-body text-body-sm text-primary-text truncate">{topup.note || "Top-up"}</p>
                        <p className="font-body text-body-sm text-secondary-text">{formatDateTime(topup.at)}</p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="font-label text-label-md text-acid-lime">+{usdt(topup.amount_usdt)}</p>
                        {spend.usdt_rate ? (
                          <p className="font-body text-body-sm text-secondary-text">
                            ≈ {formatBDT(topup.amount_usdt * spend.usdt_rate)}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </section>

          <div className="table-shell">
            <header className="px-md py-md border-b border-border">
              <h2 className="section-title">Per month</h2>
              <p className="section-subtitle">Supplier orders, cost and what you earned from them.</p>
            </header>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="text-right">Orders</th>
                    <th className="text-right">Delivered</th>
                    <th className="text-right">Failed</th>
                    <th className="text-right">Cost (USDT)</th>
                    <th className="text-right">Cost (BDT)</th>
                    <th className="text-right">Revenue</th>
                    <th className="text-right">Profit</th>
                  </tr>
                </thead>
                <tbody>
                  {spendLoading ? (
                    <TableLoading cols={8} rows={6} />
                  ) : months.length === 0 ? (
                    <tr>
                      <td colSpan={8}>
                        <EmptyState icon="receipt_long" title="No supplier orders yet" description="Monthly RechargeGames spending will appear here." />
                      </td>
                    </tr>
                  ) : (
                    months.map((row, index) => (
                      <tr key={row.month}>
                        <td className="whitespace-nowrap font-label text-label-md text-primary-text">
                          {monthLabel(row.month)}
                          {index === 0 && row.month === spend?.this_month.month ? (
                            <span className="ml-xs badge-violet">This month</span>
                          ) : null}
                        </td>
                        <td className="text-right tabular-nums">{formatNumber(row.orders)}</td>
                        <td className="text-right tabular-nums">{formatNumber(row.delivered)}</td>
                        <td className={cn("text-right tabular-nums", row.failed > 0 && "text-danger")}>{formatNumber(row.failed)}</td>
                        <td className="text-right tabular-nums text-secondary-text">{usdt(row.cost_usdt)}</td>
                        <td className="text-right tabular-nums">{formatBDT(row.cost_bdt)}</td>
                        <td className="text-right tabular-nums">{formatBDT(row.revenue_bdt)}</td>
                        <td className={cn("text-right tabular-nums font-label text-label-md", row.profit_bdt < 0 ? "text-danger" : "text-acid-lime")}>
                          {formatBDT(row.profit_bdt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* --------------------------------------------- manual purchases */}
      <section className="flex flex-col gap-md">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-sm">
          <div>
            <h2 className="section-title">Manual purchases by supplier</h2>
            <p className="section-subtitle">Purchases you recorded by hand, e.g. Shell or UniPin cards.</p>
          </div>
          <Link href="/finance/purchases" className="btn-secondary btn-sm self-start sm:self-auto">
            <Icon name="add_shopping_cart" />
            Purchases
          </Link>
        </header>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-md">
          <StatCard label="Suppliers" value={totals ? formatNumber(totals.suppliers) : "—"} icon="store" accent="violet" loading={loading && !data} />
          <StatCard label="Purchases" value={totals ? formatNumber(totals.purchases) : "—"} icon="receipt_long" accent="info" loading={loading && !data} />
          <StatCard label="Total spend" value={totals ? formatBDT(totals.totalAmount, { compact: true }) : "—"} icon="payments" accent="warning" loading={loading && !data} />
          <StatCard label="This month" value={totals ? formatBDT(totals.thisMonth, { compact: true }) : "—"} icon="calendar_today" accent="lime" loading={loading && !data} />
        </div>

        <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_200px] gap-sm">
          <div className="relative">
            <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search supplier…"
              className="input pl-9"
              aria-label="Search suppliers"
            />
          </div>
          <select className="select" value={sortKey} onChange={(event) => setSortKey(event.target.value as SortKey)} aria-label="Sort suppliers">
            <option value="totalAmount">Sort by total spent</option>
            <option value="purchases">Sort by purchases</option>
            <option value="supplier">Sort by name</option>
          </select>
        </div>

        {error && !data ? (
          <ErrorState message={error} onRetry={() => void refetch()} />
        ) : (
          <div className="table-shell">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Supplier</th>
                    <th className="text-right">Purchases</th>
                    <th className="text-right">Total spent</th>
                    <th>Last purchase</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && !data ? (
                    <TableLoading cols={4} rows={4} />
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <EmptyState
                          icon="store"
                          title={search ? "No suppliers match this search" : "No manual purchases yet"}
                          description="Record purchases from suppliers like Shell or UniPin to see totals here."
                        />
                      </td>
                    </tr>
                  ) : (
                    rows.map((row) => (
                      <tr key={row.supplier}>
                        <td className="font-label text-label-md text-primary-text">{row.supplier}</td>
                        <td className="text-right tabular-nums">{formatNumber(row.purchases)}</td>
                        <td className="text-right tabular-nums font-label text-label-md text-primary-text">{formatBDT(row.totalAmount)}</td>
                        <td className="whitespace-nowrap text-secondary-text">{row.lastPurchaseAt ? formatDate(row.lastPurchaseAt) : "—"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/** Simple grouped vertical bar chart: cost and profit per month (oldest → newest). */
function MonthBars({ months }: { months: SupplierSpendMonth[] }) {
  const max = Math.max(1, ...months.map((m) => Math.max(m.cost_bdt, m.profit_bdt)));
  if (months.length === 0 || months.every((m) => m.cost_bdt === 0 && m.profit_bdt === 0)) {
    return <p className="font-body text-body-sm text-secondary-text py-xl text-center">No spending recorded yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <div className="flex items-end gap-sm h-[220px] min-w-[480px]" role="img" aria-label="Monthly supplier cost and profit chart">
        {months.map((m) => (
          <div key={m.month} className="group flex-1 h-full flex flex-col justify-end items-center gap-xs min-w-0">
            <div className="relative flex-1 w-full flex items-end justify-center gap-[3px]">
              <div
                className="w-1/3 max-w-[18px] rounded-t-sm bg-voltage-violet/85 group-hover:bg-voltage-violet transition-[height] duration-300"
                style={{ height: `${Math.max(m.cost_bdt > 0 ? 2 : 0, (m.cost_bdt / max) * 100)}%` }}
                title={`Cost ${formatBDT(m.cost_bdt)}`}
              />
              <div
                className={cn(
                  "w-1/3 max-w-[18px] rounded-t-sm transition-[height] duration-300",
                  m.profit_bdt < 0 ? "bg-danger/80" : "bg-acid-lime/85 group-hover:bg-acid-lime",
                )}
                style={{ height: `${Math.max(m.profit_bdt !== 0 ? 2 : 0, (Math.abs(m.profit_bdt) / max) * 100)}%` }}
                title={`Profit ${formatBDT(m.profit_bdt)}`}
              />
              <div className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full hidden group-hover:block z-10 whitespace-nowrap rounded border border-border bg-elevated-surface px-sm py-xs shadow-xl font-body text-body-sm tabular-nums">
                <p className="font-label text-label-sm text-secondary-text">{monthLabel(m.month)}</p>
                <p className="text-primary-text">Cost {formatBDT(m.cost_bdt)}</p>
                <p className={m.profit_bdt < 0 ? "text-danger" : "text-acid-lime"}>Profit {formatBDT(m.profit_bdt)}</p>
              </div>
            </div>
            <span className="font-label text-label-sm text-secondary-text whitespace-nowrap">{monthLabel(m.month, true)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
