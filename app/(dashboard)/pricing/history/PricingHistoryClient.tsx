"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, PageHeader, Pagination, TableLoading } from "@/components/ui/Primitives";
import { apiFetch, buildQuery, errorMessage, usePageTitle } from "@/lib/api";
import type {
  PricingGame,
  PricingGameDetail,
  PricingGamesResponse,
  PricingHistoryEntry,
  PricingHistoryResponse,
} from "@/lib/types";
import { cn, formatBDT, formatDateTime, formatNumber } from "@/lib/utils";

const ACTION_OPTIONS = [
  "game_imported",
  "game_published",
  "game_unpublished",
  "game_activated",
  "game_deactivated",
  "game_pricing_settings_updated",
  "game_settings_updated",
  "auto_price_recalculated",
  "package_discovered",
  "package_updated",
  "pricing_mode_changed",
  "selling_price_updated",
  "package_activated",
  "package_deactivated",
  "package_discontinued",
  "package_out_of_stock",
  "package_available_again",
  "supplier_price_updated",
  "supplier_sync_completed",
  "usdt_rate_updated",
];

const SOURCE_OPTIONS = [
  { value: "admin", label: "Admin" },
  { value: "supplier_sync", label: "Supplier sync" },
  { value: "system", label: "System" },
];

const PAGE_LIMIT = 25;

const FIELD_LABELS: Record<string, string> = {
  sellingPrice: "Selling price",
  price: "Cost price",
  supplierPrice: "Supplier price",
  usdtRate: "USDT → BDT rate",
  profitMargin: "Profit margin",
  pricingMode: "Pricing mode",
  isActive: "Active",
  isPublished: "Published",
  supplierAvailable: "Supplier available",
  supplierCurrency: "Supplier currency",
  name: "Name",
};

const PRICE_FIELDS = new Set(["sellingPrice", "price"]);

/** Legacy per-game exchange rates no longer exist; hide them from old entries. */
const HIDDEN_FIELDS = new Set(["exchangeRate", "exchange_rate"]);

function formatFieldValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (PRICE_FIELDS.has(key) && typeof value === "number") return formatBDT(value, { decimals: Number.isInteger(value) ? 0 : 2 });
  if (typeof value === "number") return String(Math.round(value * 10000) / 10000);
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function summarizeChanges(entry: PricingHistoryEntry): Array<{ label: string; text: string }> {
  const oldValues = entry.old_values ?? {};
  const newValues = entry.new_values ?? {};
  if (entry.action === "supplier_sync_completed") {
    const summary = newValues as Record<string, unknown>;
    const pieces = ["gamesCreated", "gamesLinked", "packagesCreated", "packagesUpdated", "packagesUnchanged", "packagesDiscontinued"]
      .filter((key) => Number(summary[key] ?? 0) > 0)
      .map((key) => `${FIELD_LABELS[key] ?? key.replace(/([A-Z])/g, " $1").trim()}: ${String(summary[key])}`);
    return pieces.length > 0 ? [{ label: "Sync summary", text: pieces.join(" · ") }] : [{ label: "Sync summary", text: "No catalog changes" }];
  }
  const keys = Array.from(new Set([...Object.keys(oldValues), ...Object.keys(newValues)]));
  const changes: Array<{ label: string; text: string }> = [];
  for (const key of keys) {
    if (!(key in newValues) || HIDDEN_FIELDS.has(key)) continue;
    const before = oldValues[key];
    const after = newValues[key];
    const beforeText = formatFieldValue(key, before);
    const afterText = formatFieldValue(key, after);
    if (beforeText === afterText) continue;
    const label = FIELD_LABELS[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
    if (key in oldValues && before !== null && before !== undefined) {
      changes.push({ label, text: `${beforeText} → ${afterText}` });
    } else {
      changes.push({ label, text: afterText });
    }
    if (changes.length >= 4) break;
  }
  return changes;
}

function actionTone(action: string): string {
  if (/(fail|error|deactivated|unpublished|discontinued|out_of_stock)/.test(action)) return "badge-warning";
  if (/(published|activated|available_again|completed|imported)/.test(action)) return "badge-success";
  if (/(price|pricing|settings|mode|recalculated)/.test(action)) return "badge-violet";
  return "badge-neutral";
}

function actionLabel(action: string): string {
  return action.replace(/_/g, " ").replace(/^./, (char) => char.toUpperCase());
}

export function PricingHistoryClient() {
  usePageTitle("Pricing History");
  const searchParams = useSearchParams();

  const [games, setGames] = useState<PricingGame[]>([]);
  const [gameFilter, setGameFilter] = useState(searchParams.get("gameId") ?? "");
  const [packageFilter, setPackageFilter] = useState(searchParams.get("packageId") ?? "");
  const [actionFilter, setActionFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<PricingHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [gamePackages, setGamePackages] = useState<PricingGameDetail["packages"]>([]);

  useEffect(() => {
    apiFetch<PricingGamesResponse>("/admin/pricing/games")
      .then((response) => setGames(response.data ?? []))
      .catch(() => setGames([]));
  }, []);

  useEffect(() => {
    if (!gameFilter) {
      setGamePackages([]);
      return;
    }
    let cancelled = false;
    apiFetch<PricingGameDetail>(`/admin/pricing/games/${gameFilter}`)
      .then((response) => {
        if (!cancelled) setGamePackages(response.packages ?? []);
      })
      .catch(() => {
        if (!cancelled) setGamePackages([]);
      });
    return () => {
      cancelled = true;
    };
  }, [gameFilter]);

  useEffect(() => {
    setPage(1);
  }, [gameFilter, packageFilter, actionFilter, sourceFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = buildQuery({
        gameId: gameFilter,
        packageId: packageFilter,
        action: actionFilter,
        source: sourceFilter,
        page,
        limit: PAGE_LIMIT,
      });
      const response = await apiFetch<PricingHistoryResponse>(`/admin/pricing/history${query}`);
      setResult(response);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [gameFilter, packageFilter, actionFilter, sourceFilter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const entries = useMemo(() => result?.data ?? [], [result]);
  const pagination = result?.pagination;
  const hasFilters = Boolean(gameFilter || packageFilter || actionFilter || sourceFilter);

  const actionSelectOptions = useMemo(() => {
    const set = new Set(ACTION_OPTIONS);
    for (const entry of entries) set.add(entry.action);
    return Array.from(set).sort();
  }, [entries]);

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Pricing History"
        subtitle="Audit trail of every pricing, margin, mode and visibility change — admin actions and supplier sync."
        actions={
          <button type="button" className="btn-secondary" onClick={() => void load()} disabled={loading}>
            <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
            Refresh
          </button>
        }
      />

      <div className="card card-pad grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto] gap-sm items-end">
        <div>
          <label className="field-label" htmlFor="history-game">
            Game
          </label>
          <select id="history-game" className="select" value={gameFilter} onChange={(event) => setGameFilter(event.target.value)}>
            <option value="">All games</option>
            {games.map((game) => (
              <option key={game.id} value={game.id}>
                {game.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="history-package">
            Package
          </label>
          <select
            id="history-package"
            className="select"
            value={packageFilter}
            onChange={(event) => setPackageFilter(event.target.value)}
            disabled={!gameFilter || gamePackages.length === 0}
          >
            <option value="">{gameFilter ? "All packages" : "Select a game first"}</option>
            {gamePackages.map((pkg) => (
              <option key={pkg.id} value={pkg.id}>
                {pkg.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="history-action">
            Action
          </label>
          <select id="history-action" className="select" value={actionFilter} onChange={(event) => setActionFilter(event.target.value)}>
            <option value="">All actions</option>
            {actionSelectOptions.map((action) => (
              <option key={action} value={action}>
                {actionLabel(action)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label" htmlFor="history-source">
            Source
          </label>
          <select id="history-source" className="select" value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value)}>
            <option value="">All sources</option>
            {SOURCE_OPTIONS.map((source) => (
              <option key={source.value} value={source.value}>
                {source.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          className="btn-ghost btn-sm"
          disabled={!hasFilters}
          onClick={() => {
            setGameFilter("");
            setPackageFilter("");
            setActionFilter("");
            setSourceFilter("");
          }}
        >
          Clear filters
        </button>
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
                  <th>Game / Package</th>
                  <th>Action</th>
                  <th>Source</th>
                  <th>Change</th>
                  <th>Actor</th>
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={6} rows={8} />
                ) : entries.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        icon="history"
                        title="No pricing history found"
                        description={
                          hasFilters
                            ? "Try clearing or adjusting the filters."
                            : "Price, margin, mode and visibility changes will appear here."
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  entries.map((entry) => {
                    const changes = summarizeChanges(entry);
                    const gameName = entry.games?.name ?? (entry.game_id ? games.find((game) => game.id === entry.game_id)?.name : null);
                    const packageName = entry.packages?.name ?? null;
                    const actor =
                      entry.users?.name || entry.users?.email || (entry.source === "supplier_sync" ? "Supplier sync" : entry.source === "system" ? "System" : "Admin");
                    return (
                      <tr key={entry.id}>
                        <td className="whitespace-nowrap tabular-nums text-secondary-text">{formatDateTime(entry.created_at)}</td>
                        <td>
                          <p className="font-label text-label-md text-primary-text">{gameName || "—"}</p>
                          {packageName ? <p className="font-body text-body-sm text-secondary-text">{packageName}</p> : null}
                        </td>
                        <td>
                          <span className={cn("badge", actionTone(entry.action))}>{actionLabel(entry.action)}</span>
                        </td>
                        <td className="whitespace-nowrap font-body text-body-sm text-secondary-text">
                          {entry.source.replace(/_/g, " ")}
                        </td>
                        <td className="min-w-[220px]">
                          {changes.length === 0 ? (
                            <span className="font-body text-body-sm text-secondary-text">—</span>
                          ) : (
                            <ul className="flex flex-col gap-xs">
                              {changes.map((change) => (
                                <li key={`${entry.id}-${change.label}`} className="font-body text-body-sm text-primary-text">
                                  <span className="text-secondary-text">{change.label}:</span> {change.text}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className="max-w-[180px] truncate font-body text-body-sm text-secondary-text" title={actor}>
                          {actor}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {pagination ? (
            <Pagination page={pagination.page} limit={pagination.limit} total={pagination.total} onPageChange={(next) => setPage(next)} />
          ) : null}
        </div>
      )}

      {result && (
        <p className="font-body text-body-sm text-secondary-text">
          {formatNumber(pagination?.total ?? 0)} history {pagination?.total === 1 ? "entry" : "entries"} recorded.
        </p>
      )}
    </div>
  );
}
