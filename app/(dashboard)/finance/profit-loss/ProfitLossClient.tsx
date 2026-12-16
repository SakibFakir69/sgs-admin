"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { AreaChart } from "@/components/ui/Charts";
import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  StatCard,
  TableLoading,
} from "@/components/ui/Primitives";
import { apiFetch, buildQuery, downloadCsv, usePageTitle } from "@/lib/api";
import type { ProfitLossResponse } from "@/lib/types";
import {
  cn,
  formatBDT,
  formatDate,
  formatInputDate,
  formatNumber,
  toCsv,
} from "@/lib/utils";

function defaultRange() {
  const to = new Date();
  const from = new Date(to.getTime() - 29 * 24 * 60 * 60 * 1000);
  return { from: formatInputDate(from.toISOString()), to: formatInputDate(to.toISOString()) };
}

const QUICK_RANGES = [
  { key: "7d", label: "7 days", days: 7 },
  { key: "30d", label: "30 days", days: 30 },
  { key: "90d", label: "90 days", days: 90 },
];

export function ProfitLossClient() {
  usePageTitle("Profit & loss");

  const [range, setRange] = useState(defaultRange);
  const [report, setReport] = useState<ProfitLossResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<ProfitLossResponse>(
          `/admin/finance/profit-loss${buildQuery({
            from: range.from || undefined,
            to: range.to || undefined,
          })}`,
        );
        setReport(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load the profit & loss statement.");
      } finally {
        setLoading(false);
      }
    },
    [range.from, range.to],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  function applyQuickRange(days: number) {
    const to = new Date();
    const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
    setRange({ from: formatInputDate(from.toISOString()), to: formatInputDate(to.toISOString()) });
  }

  const chartData = useMemo(() => {
    if (!report) return [];
    return report.series.map((row) => ({
      label: row.date.slice(5),
      primary: row.revenue,
      secondary: row.netProfit,
    }));
  }, [report]);

  function exportCsv() {
    if (!report) return;
    const csv = toCsv(
      report.series.map((row) => ({
        date: row.date,
        revenue: row.revenue,
        cogs: row.cogs,
        grossProfit: row.grossProfit,
        expenses: row.expenses,
        netProfit: row.netProfit,
      })),
      [
        { key: "date", label: "Date" },
        { key: "revenue", label: "Revenue" },
        { key: "cogs", label: "COGS" },
        { key: "grossProfit", label: "Gross profit" },
        { key: "expenses", label: "Expenses" },
        { key: "netProfit", label: "Net profit" },
      ],
    );
    downloadCsv(`profit-loss-${range.from}-to-${range.to}.csv`, csv);
  }

  const summary = report?.summary;
  const margin = summary?.netMargin ?? 0;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Profit & loss"
        subtitle="Revenue, cost of goods, operating expenses and net profit for the selected period."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-secondary" onClick={exportCsv} disabled={!report}>
              <Icon name="download" />
              Export CSV
            </button>
          </>
        }
      />

      <div className="card card-pad flex flex-col gap-sm">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-sm md:items-end">
          <div>
            <label className="field-label" htmlFor="pl-from">From</label>
            <input
              id="pl-from"
              type="date"
              className="input"
              value={range.from}
              max={range.to || undefined}
              onChange={(event) => setRange((prev) => ({ ...prev, from: event.target.value }))}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="pl-to">To</label>
            <input
              id="pl-to"
              type="date"
              className="input"
              value={range.to}
              min={range.from || undefined}
              onChange={(event) => setRange((prev) => ({ ...prev, to: event.target.value }))}
            />
          </div>
          <button type="button" className="btn-primary h-10" onClick={() => void load()} disabled={loading}>
            <Icon name="filter_list" />
            Apply
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-xs">
          <span className="font-label text-label-sm text-secondary-text">Quick range:</span>
          {QUICK_RANGES.map((item) => (
            <button
              key={item.key}
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => applyQuickRange(item.days)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && !report ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          <section className="grid grid-cols-2 xl:grid-cols-5 gap-md">
            <StatCard
              label="Revenue"
              value={summary ? formatBDT(summary.revenue, { compact: true }) : "—"}
              icon="payments"
              accent="info"
              hint={summary ? `${formatNumber(summary.deliveredOrders)} delivered orders` : undefined}
              loading={loading && !report}
            />
            <StatCard
              label="Cost of goods"
              value={summary ? formatBDT(summary.cogs, { compact: true }) : "—"}
              icon="inventory_2"
              accent="warning"
              loading={loading && !report}
            />
            <StatCard
              label="Gross profit"
              value={summary ? formatBDT(summary.grossProfit, { compact: true }) : "—"}
              icon="trending_up"
              accent="violet"
              hint={summary ? `${summary.grossMargin.toFixed(1)}% margin` : undefined}
              loading={loading && !report}
            />
            <StatCard
              label="Operating expenses"
              value={summary ? formatBDT(summary.expenses, { compact: true }) : "—"}
              icon="receipt_long"
              accent="warning"
              loading={loading && !report}
            />
            <StatCard
              label="Net profit"
              value={summary ? formatBDT(summary.netProfit, { compact: true }) : "—"}
              icon="monitoring"
              accent={summary && summary.netProfit < 0 ? "danger" : "lime"}
              hint={summary ? `${margin.toFixed(1)}% net margin` : undefined}
              loading={loading && !report}
            />
          </section>

          {summary && summary.uncostedOrders > 0 ? (
            <div className="rounded border border-warning/40 bg-warning-container p-sm flex items-start gap-sm">
              <Icon name="warning" className="text-on-warning-container shrink-0" />
              <p className="font-body text-body-sm text-on-warning-container">
                {summary.uncostedOrders} delivered order{summary.uncostedOrders === 1 ? "" : "s"} have no recorded cost,
                so their full amount is counted as profit. Add cost prices for a more accurate statement.
              </p>
            </div>
          ) : null}

          <article className="card card-pad flex flex-col gap-md">
            <div>
              <h2 className="section-title">Revenue vs net profit</h2>
              <p className="section-subtitle">
                {report
                  ? `${formatDate(report.range.from)} – ${formatDate(report.range.to)}`
                  : "Daily movement for the selected period."}
              </p>
            </div>
            <AreaChart
              data={chartData}
              primaryLabel="Revenue"
              secondaryLabel="Net profit"
              height={260}
              format={(value) => formatBDT(value)}
              emptyMessage="No financial activity in this range."
            />
          </article>

          <div className="grid grid-cols-1 xl:grid-cols-[1fr_1.4fr] gap-md">
            <article className="card card-pad flex flex-col gap-sm">
              <div>
                <h2 className="section-title">Expense breakdown</h2>
                <p className="section-subtitle">Where operating money went.</p>
              </div>
              {loading && !report ? (
                <div className="flex flex-col gap-sm">
                  <div className="skeleton h-4 w-2/3" />
                  <div className="skeleton h-4 w-1/2" />
                  <div className="skeleton h-4 w-3/4" />
                </div>
              ) : !report || report.expenseBreakdown.length === 0 ? (
                <EmptyState icon="receipt_long" title="No expenses" description="No operating expenses were recorded in this period." />
              ) : (
                <ul className="flex flex-col gap-sm">
                  {report.expenseBreakdown.map((row) => {
                    const max = report.expenseBreakdown[0]?.amount || 1;
                    return (
                      <li key={row.category} className="flex flex-col gap-xs">
                        <div className="flex items-center justify-between gap-sm">
                          <span className="font-label text-label-md text-primary-text">{row.category}</span>
                          <span className="font-label text-label-md text-secondary-text tabular-nums">{formatBDT(row.amount)}</span>
                        </div>
                        <div className="h-2 rounded-full bg-elevated-surface overflow-hidden">
                          <div
                            className="h-full rounded-full bg-voltage-violet"
                            style={{ width: `${Math.max(3, (row.amount / max) * 100)}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>

            <div className="table-shell">
              <div className="px-md py-sm border-b border-border">
                <h2 className="section-title">Profit by game</h2>
                <p className="section-subtitle">Contribution after cost of goods.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Game</th>
                      <th className="text-right">Orders</th>
                      <th className="text-right">Revenue</th>
                      <th className="text-right">COGS</th>
                      <th className="text-right">Profit</th>
                      <th className="text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && !report ? (
                      <TableLoading cols={6} rows={5} />
                    ) : !report || report.byGame.length === 0 ? (
                      <tr>
                        <td colSpan={6}>
                          <EmptyState icon="sports_esports" title="No game data" description="Delivered orders with a game will appear here." />
                        </td>
                      </tr>
                    ) : (
                      report.byGame.map((row) => (
                        <tr key={row.gameId}>
                          <td className="font-label text-label-md text-primary-text">{row.gameName}</td>
                          <td className="text-right tabular-nums">{formatNumber(row.orders)}</td>
                          <td className="text-right tabular-nums">{formatBDT(row.revenue)}</td>
                          <td className="text-right tabular-nums text-secondary-text">{formatBDT(row.cogs)}</td>
                          <td className={cn("text-right tabular-nums font-label text-label-md", row.profit < 0 ? "text-on-danger-container" : "text-acid-lime")}>
                            {formatBDT(row.profit)}
                          </td>
                          <td className="text-right tabular-nums">{row.margin.toFixed(1)}%</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="table-shell">
            <div className="px-md py-sm border-b border-border">
              <h2 className="section-title">Daily statement</h2>
              <p className="section-subtitle">Revenue, COGS, expenses and net profit per day.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="text-right">Revenue</th>
                    <th className="text-right">COGS</th>
                    <th className="text-right">Gross profit</th>
                    <th className="text-right">Expenses</th>
                    <th className="text-right">Net profit</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && !report ? (
                    <TableLoading cols={6} rows={6} />
                  ) : !report || report.series.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        <EmptyState icon="analytics" title="No data" description="There was no revenue or expenses in this period." />
                      </td>
                    </tr>
                  ) : (
                    report.series.map((row) => (
                      <tr key={row.date}>
                        <td className="whitespace-nowrap font-mono text-mono-sm text-primary-text">{row.date}</td>
                        <td className="text-right tabular-nums">{formatBDT(row.revenue)}</td>
                        <td className="text-right tabular-nums text-secondary-text">{formatBDT(row.cogs)}</td>
                        <td className="text-right tabular-nums">{formatBDT(row.grossProfit)}</td>
                        <td className="text-right tabular-nums text-secondary-text">{formatBDT(row.expenses)}</td>
                        <td className={cn("text-right tabular-nums font-label text-label-md", row.netProfit < 0 ? "text-on-danger-container" : "text-acid-lime")}>
                          {formatBDT(row.netProfit)}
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
    </div>
  );
}
