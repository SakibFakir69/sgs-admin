"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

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
import type { Game, Package, Paginated, ProfitReport } from "@/lib/types";
import {
  cn,
  formatBDT,
  formatInputDate,
  formatNumber,
  toCsv,
} from "@/lib/utils";

type TabKey = "day" | "game" | "package";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "day", label: "By day" },
  { key: "game", label: "By game" },
  { key: "package", label: "By package" },
];

function defaultRange() {
  const to = new Date();
  const from = new Date(to.getTime() - 29 * 24 * 60 * 60 * 1000);
  return { from: formatInputDate(from.toISOString()), to: formatInputDate(to.toISOString()) };
}

export function ReportsClient() {
  usePageTitle("Reports");

  const [range, setRange] = useState(defaultRange);
  const [gameId, setGameId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [report, setReport] = useState<ProfitReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("day");

  const [games, setGames] = useState<Game[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);

  useEffect(() => {
    apiFetch<Game[]>("/admin/games")
      .then((data) => setGames(Array.isArray(data) ? data : []))
      .catch(() => undefined);
    apiFetch<Paginated<Package>>("/admin/packages?limit=100")
      .then((data) => setPackages(data?.data ?? []))
      .catch(() => undefined);
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<ProfitReport>(
          `/admin/reports/profit${buildQuery({
            from: range.from || undefined,
            to: range.to || undefined,
            gameId: gameId || undefined,
            packageId: packageId || undefined,
          })}`,
        );
        setReport(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load the profit report.");
      } finally {
        setLoading(false);
      }
    },
    [range.from, range.to, gameId, packageId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  const packageOptions = useMemo(() => {
    const list = gameId ? packages.filter((pkg) => pkg.game_id === gameId) : packages;
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [packages, gameId]);

  function changeGame(next: string) {
    setGameId(next);
    if (next && packageId) {
      const pkg = packages.find((item) => item.id === packageId);
      if (pkg && pkg.game_id !== next) setPackageId("");
    }
  }

  const chartData = useMemo(() => {
    if (!report) return [];
    return report.byDay.map((row) => ({
      label: row.date.slice(5),
      primary: row.revenue,
      secondary: row.profit,
    }));
  }, [report]);

  function exportCsv() {
    if (!report) return;
    const rows = report.byDay.map((row) => ({
      date: row.date,
      deliveredOrders: row.deliveredOrders,
      revenue: row.revenue,
      cost: row.cost,
      profit: row.profit,
      margin: row.margin,
      averageProfit: row.averageProfit,
      uncostedOrders: row.uncostedOrders,
      uncostedRevenue: row.uncostedRevenue,
    }));
    const csv = toCsv(rows, [
      { key: "date", label: "Date" },
      { key: "deliveredOrders", label: "Delivered orders" },
      { key: "revenue", label: "Revenue (BDT)" },
      { key: "cost", label: "Cost (BDT)" },
      { key: "profit", label: "Profit (BDT)" },
      { key: "margin", label: "Margin (%)" },
      { key: "averageProfit", label: "Average profit (BDT)" },
      { key: "uncostedOrders", label: "Uncosted orders" },
      { key: "uncostedRevenue", label: "Uncosted revenue (BDT)" },
    ]);
    downloadCsv(`profit-report-${range.from}-to-${range.to}.csv`, csv);
  }

  const summary = report?.summary;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Reports"
        subtitle="Profitability of delivered orders by day, game and package."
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

      <div className="card card-pad grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto] gap-sm md:items-end">
        <div>
          <label className="field-label" htmlFor="report-from">From</label>
          <input
            id="report-from"
            type="date"
            className="input"
            value={range.from}
            max={range.to || undefined}
            onChange={(event) => setRange((prev) => ({ ...prev, from: event.target.value }))}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="report-to">To</label>
          <input
            id="report-to"
            type="date"
            className="input"
            value={range.to}
            min={range.from || undefined}
            onChange={(event) => setRange((prev) => ({ ...prev, to: event.target.value }))}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="report-game">Game</label>
          <select
            id="report-game"
            className="select"
            value={gameId}
            onChange={(event) => changeGame(event.target.value)}
          >
            <option value="">All games</option>
            {games.map((game) => (
              <option key={game.id} value={game.id}>{game.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="report-package">Package</label>
          <select
            id="report-package"
            className="select"
            value={packageId}
            onChange={(event) => setPackageId(event.target.value)}
          >
            <option value="">All packages</option>
            {packageOptions.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>{pkg.name}</option>
            ))}
          </select>
        </div>
        <button type="button" className="btn-primary h-10" onClick={() => void load()} disabled={loading}>
          <Icon name="filter_list" />
          Apply
        </button>
      </div>

      {error && !report ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          <section className="grid grid-cols-2 xl:grid-cols-5 gap-md">
            <StatCard
              label="Delivered orders"
              value={summary ? formatNumber(summary.deliveredOrders) : "—"}
              icon="local_shipping"
              accent="violet"
              loading={loading && !report}
            />
            <StatCard
              label="Revenue"
              value={summary ? formatBDT(summary.revenue, { compact: true }) : "—"}
              icon="payments"
              accent="info"
              loading={loading && !report}
            />
            <StatCard
              label="Cost of goods"
              value={summary ? formatBDT(summary.cost, { compact: true }) : "—"}
              icon="inventory_2"
              accent="warning"
              loading={loading && !report}
            />
            <StatCard
              label="Profit"
              value={summary ? formatBDT(summary.profit, { compact: true }) : "—"}
              icon="trending_up"
              accent="lime"
              hint={summary ? `${summary.margin.toFixed(1)}% margin` : undefined}
              loading={loading && !report}
            />
            <StatCard
              label="Average profit / order"
              value={summary ? formatBDT(summary.averageProfit, { compact: true }) : "—"}
              icon="monitoring"
              accent="violet"
              loading={loading && !report}
            />
          </section>

          {report?.warning ? (
            <div className="rounded border border-warning/40 bg-warning-container p-sm flex items-start gap-sm">
              <Icon name="warning" className="text-on-warning-container shrink-0" />
              <p className="font-body text-body-sm text-on-warning-container">{report.warning}</p>
            </div>
          ) : null}

          <article className="card card-pad flex flex-col gap-md">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <div>
                <h2 className="section-title">Revenue &amp; profit trend</h2>
                <p className="section-subtitle">
                  {report
                    ? `${formatNumber(report.byDay.length)} day${report.byDay.length === 1 ? "" : "s"} with delivered orders`
                    : "Daily performance for the selected range."}
                </p>
              </div>
            </div>
            <AreaChart
              data={chartData}
              primaryLabel="Revenue"
              secondaryLabel="Profit"
              height={260}
              format={(value) => formatBDT(value)}
              emptyMessage="No delivered orders in this range."
            />
          </article>

          <div className="flex flex-wrap items-center gap-xs border-b border-border">
            {TABS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={cn(
                  "px-md py-sm font-label text-label-md border-b-2 transition-colors cursor-pointer",
                  tab === item.key
                    ? "border-voltage-violet text-primary-text"
                    : "border-transparent text-secondary-text hover:text-primary-text",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="table-shell">
            <div className="overflow-x-auto">
              {tab === "day" ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th className="text-right">Orders</th>
                      <th className="text-right">Revenue</th>
                      <th className="text-right">Cost</th>
                      <th className="text-right">Profit</th>
                      <th className="text-right">Margin</th>
                      <th className="text-right">Uncosted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && !report ? (
                      <TableLoading cols={7} rows={6} />
                    ) : !report || report.byDay.length === 0 ? (
                      <tr>
                        <td colSpan={7}>
                          <EmptyState icon="analytics" title="No data" description="Delivered orders will appear here once they are completed." />
                        </td>
                      </tr>
                    ) : (
                      report.byDay.map((row) => (
                        <tr key={row.date}>
                          <td className="whitespace-nowrap font-mono text-mono-sm text-primary-text">{row.date}</td>
                          <td className="text-right tabular-nums">{formatNumber(row.deliveredOrders)}</td>
                          <td className="text-right tabular-nums">{formatBDT(row.revenue)}</td>
                          <td className="text-right tabular-nums text-secondary-text">{formatBDT(row.cost)}</td>
                          <td className="text-right tabular-nums text-acid-lime">{formatBDT(row.profit)}</td>
                          <td className="text-right tabular-nums">{row.margin.toFixed(1)}%</td>
                          <td className="text-right tabular-nums">
                            {row.uncostedOrders > 0 ? (
                              <span className="badge-warning">{row.uncostedOrders}</span>
                            ) : (
                              <span className="text-secondary-text">0</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : tab === "game" ? (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Game</th>
                      <th className="text-right">Orders</th>
                      <th className="text-right">Revenue</th>
                      <th className="text-right">Cost</th>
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
                          <EmptyState icon="sports_esports" title="No game data" description="No delivered orders matched this range." />
                        </td>
                      </tr>
                    ) : (
                      report.byGame.map((row) => (
                        <tr key={row.gameId ?? "none"}>
                          <td className="font-label text-label-md text-primary-text">{row.gameName}</td>
                          <td className="text-right tabular-nums">{formatNumber(row.deliveredOrders)}</td>
                          <td className="text-right tabular-nums">{formatBDT(row.revenue)}</td>
                          <td className="text-right tabular-nums text-secondary-text">{formatBDT(row.cost)}</td>
                          <td className="text-right tabular-nums text-acid-lime">{formatBDT(row.profit)}</td>
                          <td className="text-right tabular-nums">{row.margin.toFixed(1)}%</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Package</th>
                      <th>Game</th>
                      <th className="text-right">Orders</th>
                      <th className="text-right">Revenue</th>
                      <th className="text-right">Profit</th>
                      <th className="text-right">Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && !report ? (
                      <TableLoading cols={6} rows={5} />
                    ) : !report || report.byPackage.length === 0 ? (
                      <tr>
                        <td colSpan={6}>
                          <EmptyState icon="diamond" title="No package data" description="No delivered orders matched this range." />
                        </td>
                      </tr>
                    ) : (
                      report.byPackage.map((row) => (
                        <tr key={row.packageId ?? "none"}>
                          <td className="font-label text-label-md text-primary-text">{row.packageName}</td>
                          <td className="text-secondary-text">{row.gameName ?? "—"}</td>
                          <td className="text-right tabular-nums">{formatNumber(row.deliveredOrders)}</td>
                          <td className="text-right tabular-nums">{formatBDT(row.revenue)}</td>
                          <td className="text-right tabular-nums text-acid-lime">{formatBDT(row.profit)}</td>
                          <td className="text-right tabular-nums">{row.margin.toFixed(1)}%</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          <p className="font-body text-body-sm text-secondary-text">
            Need operating expenses and net profit?{" "}
            <Link href="/finance/profit-loss" className="text-acid-lime hover:underline">
              Open the profit &amp; loss statement
            </Link>
            .
          </p>
        </>
      )}
    </div>
  );
}
