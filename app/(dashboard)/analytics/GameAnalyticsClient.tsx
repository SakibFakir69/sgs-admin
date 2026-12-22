"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { AreaChart } from "@/components/ui/Charts";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  StatCard,
  TableLoading,
} from "@/components/ui/Primitives";
import { apiFetch, buildQuery, usePageTitle } from "@/lib/api";
import type { Game, GameAnalytics } from "@/lib/types";
import { cn, formatBDT, formatNumber } from "@/lib/utils";

const DAY_OPTIONS = [7, 15, 30] as const;
type Metric = "sales" | "orders";

function dayLabel(date: string) {
  const parsed = new Date(`${date}T00:00:00`);
  return Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function GameAnalyticsClient() {
  usePageTitle("Game Analytics");

  const [days, setDays] = useState<(typeof DAY_OPTIONS)[number]>(7);
  const [gameId, setGameId] = useState("");
  const [metric, setMetric] = useState<Metric>("sales");
  const [games, setGames] = useState<Game[]>([]);
  const [report, setReport] = useState<GameAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<Game[]>("/admin/games")
      .then((data) => setGames(Array.isArray(data) ? data : []))
      .catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<GameAnalytics>(
        `/admin/analytics/games${buildQuery({ days, gameId: gameId || undefined })}`,
      );
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load analytics.");
    } finally {
      setLoading(false);
    }
  }, [days, gameId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load();
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  const chartData = useMemo(
    () =>
      (report?.daily ?? []).map((point) =>
        metric === "sales"
          ? { label: dayLabel(point.date), primary: point.sales, secondary: point.profit }
          : { label: dayLabel(point.date), primary: point.orders, secondary: point.units },
      ),
    [report, metric],
  );

  const selectedName = gameId ? (games.find((game) => game.id === gameId)?.name ?? "This game") : "All games";
  const totals = report?.totals;
  const maxGameSales = Math.max(1, ...(report?.games ?? []).map((game) => game.sales));
  const bestDay = useMemo(() => {
    const list = report?.daily ?? [];
    return list.reduce<(typeof list)[number] | null>(
      (best, day) => (day.sales > 0 && (!best || day.sales > best.sales) ? day : best),
      null,
    );
  }, [report]);

  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="Game Analytics"
        subtitle="Delivered sales per game over the last days, and which products sell most."
      />

      <section className="card card-pad flex flex-wrap items-end gap-md">
        <div className="flex flex-col gap-xs">
          <span className="field-label">Period</span>
          <div role="group" aria-label="Period" className="flex gap-xs">
            {DAY_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={days === option}
                onClick={() => setDays(option)}
                className={cn(
                  "rounded border px-md py-xs font-label text-label-md transition-colors cursor-pointer",
                  days === option
                    ? "border-voltage-violet bg-voltage-violet/15 text-primary-text"
                    : "border-border text-secondary-text hover:text-primary-text",
                )}
              >
                {option} days
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-[200px]">
          <label className="field-label" htmlFor="analytics-game">Game</label>
          <select
            id="analytics-game"
            className="select"
            value={gameId}
            onChange={(event) => setGameId(event.target.value)}
          >
            <option value="">All games</option>
            {games.map((game) => (
              <option key={game.id} value={game.id}>{game.name}</option>
            ))}
          </select>
        </div>
        {report ? (
          <p className="ml-auto font-body text-body-sm text-secondary-text">
            {dayLabel(report.from)} – {dayLabel(report.to)} (Bangladesh time)
          </p>
        ) : null}
      </section>

      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <>
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-md">
            <StatCard
              label="Sales"
              value={totals ? formatBDT(totals.sales, { compact: true }) : "—"}
              icon="payments"
              accent="violet"
              hint={selectedName}
              loading={loading && !report}
            />
            <StatCard
              label="Profit"
              value={totals ? formatBDT(totals.profit, { compact: true }) : "—"}
              icon="trending_up"
              accent="lime"
              loading={loading && !report}
            />
            <StatCard
              label="Orders delivered"
              value={totals ? formatNumber(totals.orders) : "—"}
              icon="shopping_bag"
              accent="info"
              hint={totals ? `${formatNumber(totals.units)} items` : undefined}
              loading={loading && !report}
            />
            <StatCard
              label="Best day"
              value={bestDay ? formatBDT(bestDay.sales, { compact: true }) : "—"}
              icon="star"
              accent="warning"
              hint={bestDay ? dayLabel(bestDay.date) : "No sales yet"}
              loading={loading && !report}
            />
          </section>

          <article className="card card-pad flex flex-col gap-md">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <div>
                <h2 className="section-title">{selectedName}: day by day</h2>
                <p className="section-subtitle">Last {days} days, one point per day.</p>
              </div>
              <div role="group" aria-label="Chart shows" className="flex gap-xs">
                {(
                  [
                    ["sales", "Sales & profit"],
                    ["orders", "Orders & items"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={metric === key}
                    onClick={() => setMetric(key)}
                    className={cn(
                      "rounded border px-sm py-xs font-label text-label-sm transition-colors cursor-pointer",
                      metric === key
                        ? "border-voltage-violet bg-voltage-violet/15 text-primary-text"
                        : "border-border text-secondary-text hover:text-primary-text",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {loading && !report ? (
              <div className="skeleton h-[260px] w-full" />
            ) : (
              <AreaChart
                data={chartData}
                primaryLabel={metric === "sales" ? "Sales" : "Orders"}
                secondaryLabel={metric === "sales" ? "Profit" : "Items"}
                height={260}
                format={metric === "sales" ? (value) => formatBDT(value) : (value) => formatNumber(Math.round(value))}
                emptyMessage="No delivered orders in these days."
              />
            )}
          </article>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-lg">
            <article className="table-shell">
              <div className="card-pad pb-0">
                <h2 className="section-title">Games ranked by sales</h2>
                <p className="section-subtitle">Every game, last {days} days, with its best-selling product.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Game</th>
                      <th>Top product</th>
                      <th className="text-right">Orders</th>
                      <th className="text-right">Sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && !report ? (
                      <TableLoading cols={4} rows={5} />
                    ) : !report || report.games.length === 0 ? (
                      <tr>
                        <td colSpan={4}>
                          <EmptyState icon="sports_esports" title="No sales yet" description="Delivered orders will show up here." />
                        </td>
                      </tr>
                    ) : (
                      report.games.map((game) => (
                        <tr
                          key={game.gameId ?? game.name}
                          className={cn(game.gameId && game.gameId === gameId && "bg-voltage-violet/10")}
                        >
                          <td>
                            <button
                              type="button"
                              disabled={!game.gameId}
                              onClick={() => game.gameId && setGameId(game.gameId === gameId ? "" : game.gameId)}
                              className="flex w-full min-w-[140px] flex-col gap-1 text-left cursor-pointer disabled:cursor-default"
                              title="Show this game in the chart"
                            >
                              <span className="font-label text-label-md text-primary-text">{game.name}</span>
                              <span className="h-1.5 w-full rounded-full bg-elevated-surface overflow-hidden">
                                <span
                                  className="block h-full rounded-full bg-voltage-violet"
                                  style={{ width: `${Math.max(3, (game.sales / maxGameSales) * 100)}%` }}
                                />
                              </span>
                            </button>
                          </td>
                          <td>
                            {game.topProduct ? (
                              <span className="flex flex-col">
                                <span className="text-primary-text">{game.topProduct.name}</span>
                                <span className="text-body-sm text-secondary-text">
                                  {formatNumber(game.topProduct.units)} sold
                                </span>
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="text-right tabular-nums">{formatNumber(game.orders)}</td>
                          <td className="text-right tabular-nums">{formatBDT(game.sales)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="table-shell">
              <div className="card-pad pb-0">
                <h2 className="section-title">Best-selling products</h2>
                <p className="section-subtitle">{selectedName}, top 10 by items sold.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Product</th>
                      <th className="text-right">Sold</th>
                      <th className="text-right">Sales</th>
                      <th className="text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading && !report ? (
                      <TableLoading cols={5} rows={5} />
                    ) : !report || report.products.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <EmptyState icon="diamond" title="No products sold" description="Nothing delivered in these days." />
                        </td>
                      </tr>
                    ) : (
                      report.products.map((product, index) => (
                        <tr key={`${product.packageId ?? product.name}-${index}`}>
                          <td className="tabular-nums text-secondary-text">{index + 1}</td>
                          <td>
                            <span className="flex flex-col">
                              <span className="text-primary-text">{product.name}</span>
                              {!gameId ? (
                                <span className="text-body-sm text-secondary-text">{product.gameName}</span>
                              ) : null}
                            </span>
                          </td>
                          <td className="text-right tabular-nums">{formatNumber(product.units)}</td>
                          <td className="text-right tabular-nums">{formatBDT(product.sales)}</td>
                          <td className="text-right tabular-nums">{formatBDT(product.profit)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </article>
          </div>
        </>
      )}
    </div>
  );
}
