"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { PricingNav } from "@/components/pricing/PricingNav";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, LoadingCard, PageHeader, TableLoading } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, errorMessage, usePageTitle } from "@/lib/api";
import type { PricingGame, PricingGamesResponse } from "@/lib/types";
import { cn, formatBDT, formatDateTime } from "@/lib/utils";

interface RateDraft {
  exchangeRate: string;
  profitMargin: string;
  pricingMode: "AUTO" | "MANUAL";
  isPublished: boolean;
  isActive: boolean;
}

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function draftFromGame(game: PricingGame): RateDraft {
  return {
    exchangeRate: game.exchange_rate === null || game.exchange_rate === undefined ? "" : String(game.exchange_rate),
    profitMargin: game.profit_margin === null || game.profit_margin === undefined ? "" : String(game.profit_margin),
    pricingMode: game.pricing_mode === "MANUAL" ? "MANUAL" : "AUTO",
    isPublished: Boolean(game.is_published),
    isActive: Boolean(game.is_active),
  };
}

function isDirty(game: PricingGame, draft: RateDraft): boolean {
  const rate = parseOptionalNumber(draft.exchangeRate);
  const margin = parseOptionalNumber(draft.profitMargin);
  const rateChanged =
    (game.exchange_rate ?? null) === null ? rate !== null : rate === null || Math.abs(rate - Number(game.exchange_rate)) >= 0.00005;
  const marginChanged =
    (game.profit_margin ?? null) === null ? margin !== null : margin === null || Math.abs(margin - Number(game.profit_margin)) >= 0.005;
  return (
    rateChanged ||
    marginChanged ||
    draft.pricingMode !== (game.pricing_mode === "MANUAL" ? "MANUAL" : "AUTO") ||
    draft.isPublished !== Boolean(game.is_published) ||
    draft.isActive !== Boolean(game.is_active)
  );
}

function formatRate(rate: number | null): string {
  if (rate === null) return "";
  return new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(rate);
}

export function ExchangeRatesClient() {
  usePageTitle("Exchange Rates");
  const { toast } = useToast();

  const [response, setResponse] = useState<PricingGamesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, RateDraft>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await apiFetch<PricingGamesResponse>("/admin/pricing/games");
      setResponse(result);
      setError(null);
      const next: Record<string, RateDraft> = {};
      for (const game of result.data ?? []) next[game.id] = draftFromGame(game);
      setDrafts(next);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function updateDraft(gameId: string, patch: Partial<RateDraft>) {
    setDrafts((previous) => ({ ...previous, [gameId]: { ...previous[gameId], ...patch } }));
  }

  async function saveGame(game: PricingGame) {
    const draft = drafts[game.id] ?? draftFromGame(game);
    const rate = parseOptionalNumber(draft.exchangeRate);
    if (draft.exchangeRate.trim() !== "" && (rate === null || rate <= 0 || rate > 1_000_000)) {
      toast("Exchange rate must be greater than 0 and at most 1,000,000.", "error");
      return;
    }
    const margin = parseOptionalNumber(draft.profitMargin);
    if (draft.profitMargin.trim() !== "" && (margin === null || margin < 0 || margin > 1000)) {
      toast("Profit margin must be between 0 and 1,000 percent.", "error");
      return;
    }
    setBusyId(game.id);
    try {
      await apiFetch(`/admin/pricing/games/${game.id}/settings`, {
        method: "PATCH",
        json: {
          exchangeRate: rate,
          profitMargin: margin,
          pricingMode: draft.pricingMode,
          isPublished: draft.isPublished,
          isActive: draft.isActive,
        },
      });
      toast(`${game.name} pricing updated${game.stats?.auto ? ` — ${game.stats.auto} AUTO package${game.stats.auto === 1 ? "" : "s"} recalculated` : ""}.`);
      await load();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setBusyId(null);
    }
  }

  const games = response?.data ?? [];
  const supplier = response?.supplier ?? null;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Exchange Rates"
        subtitle="Per-game USD → BDT exchange rate, default profit margin and storefront status."
        actions={
          <>
            <Link href="/pricing" className="btn-secondary">
              <Icon name="tune" />
              All Games Pricing
            </Link>
            <button type="button" className="btn-secondary" onClick={() => void load()} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
          </>
        }
      />

      <PricingNav />

      {supplier && !supplier.configured ? (
        <div className="rounded border border-warning/40 bg-warning-container p-md font-body text-body-sm text-on-warning-container">
          RechargeGames API key is not configured on the server. Exchange rates and margins can still be saved and will apply on the next
          supplier sync.
        </div>
      ) : null}

      <div className="rounded border border-border bg-surface p-md font-body text-body-sm text-secondary-text">
        Every game keeps its own exchange rate and profit margin — there is no forced global value. Changing a rate or margin recalculates
        only <span className="font-label text-label-sm text-voltage-violet">Auto Calculate</span> packages; packages in{" "}
        <span className="font-label text-label-sm text-acid-lime">Manual Override</span> keep their locked selling price.
      </div>

      {error && !response ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : loading && !response ? (
        <LoadingCard rows={5} />
      ) : games.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="monitoring"
            title="No games to configure"
            description="Sync the supplier catalog or create a game first, then set its exchange rate here."
            action={
              <Link href="/pricing" className="btn-primary btn-sm">
                <Icon name="tune" />
                Go to pricing
              </Link>
            }
          />
        </div>
      ) : (
        <article className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Game</th>
                  <th>USD / USDT → BDT rate</th>
                  <th>Profit margin (%)</th>
                  <th>Default mode</th>
                  <th>Storefront</th>
                  <th>Example preview</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && games.length === 0 ? (
                  <TableLoading cols={7} rows={5} />
                ) : (
                  games.map((game) => {
                    const draft = drafts[game.id] ?? draftFromGame(game);
                    const dirty = isDirty(game, draft);
                    const busy = busyId === game.id;
                    const rate = parseOptionalNumber(draft.exchangeRate);
                    const margin = parseOptionalNumber(draft.profitMargin);
                    const cost = rate !== null && rate > 0 ? rate : null;
                    const sell = cost !== null && margin !== null ? cost * (1 + margin / 100) : null;
                    const autoCount = game.stats?.auto ?? 0;
                    const manualCount = game.stats?.manual ?? 0;

                    return (
                      <tr key={game.id}>
                        <td className="min-w-[180px]">
                          <p className="font-label text-label-md text-primary-text">{game.name}</p>
                          <p className="font-mono text-mono-sm text-secondary-text">{game.slug}</p>
                          <p className="mt-xs font-body text-body-sm text-secondary-text">
                            {game.supplier_synced_at ? `Synced ${formatDateTime(game.supplier_synced_at)}` : "Never synced"}
                          </p>
                        </td>
                        <td>
                          <input
                            type="number"
                            className="input w-[130px] text-right tabular-nums"
                            min="0.0001"
                            max="1000000"
                            step="0.0001"
                            inputMode="decimal"
                            placeholder="Not set"
                            aria-label={`USD to BDT exchange rate for ${game.name}`}
                            value={draft.exchangeRate}
                            onChange={(event) => updateDraft(game.id, { exchangeRate: event.target.value })}
                            disabled={busy}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            className="input w-[110px] text-right tabular-nums"
                            min="0"
                            max="1000"
                            step="0.01"
                            inputMode="decimal"
                            placeholder="Not set"
                            aria-label={`Profit margin for ${game.name}`}
                            value={draft.profitMargin}
                            onChange={(event) => updateDraft(game.id, { profitMargin: event.target.value })}
                            disabled={busy}
                          />
                        </td>
                        <td>
                          <select
                            className="select w-[140px]"
                            aria-label={`Default pricing mode for ${game.name}`}
                            value={draft.pricingMode}
                            onChange={(event) => updateDraft(game.id, { pricingMode: event.target.value as "AUTO" | "MANUAL" })}
                            disabled={busy}
                          >
                            <option value="AUTO">Auto Calculate</option>
                            <option value="MANUAL">Manual Override</option>
                          </select>
                        </td>
                        <td>
                          <div className="flex flex-col gap-xs">
                            <label className="inline-flex items-center gap-xs font-body text-body-sm text-primary-text cursor-pointer">
                              <input
                                type="checkbox"
                                className="accent-voltage-violet"
                                checked={draft.isActive}
                                onChange={(event) => updateDraft(game.id, { isActive: event.target.checked })}
                                disabled={busy}
                              />
                              {draft.isActive ? "Active" : "Inactive"}
                            </label>
                            <label className="inline-flex items-center gap-xs font-body text-body-sm text-primary-text cursor-pointer">
                              <input
                                type="checkbox"
                                className="accent-voltage-violet"
                                checked={draft.isPublished}
                                onChange={(event) => updateDraft(game.id, { isPublished: event.target.checked })}
                                disabled={busy}
                              />
                              {draft.isPublished ? "Published" : "Unpublished"}
                            </label>
                            <span className="font-body text-body-sm text-secondary-text">
                              {autoCount} auto · {manualCount} manual
                            </span>
                          </div>
                        </td>
                        <td className="tabular-nums">
                          {cost === null ? (
                            <span className="font-body text-body-sm text-secondary-text">Set a rate to preview</span>
                          ) : (
                            <>
                              <p className="font-body text-body-sm text-secondary-text">
                                $1.00 → {formatBDT(cost, { decimals: 2 })} cost
                              </p>
                              <p className={cn("font-label text-label-md", sell !== null ? "text-acid-lime" : "text-secondary-text")}>
                                {sell !== null ? `Auto sell ${formatBDT(sell, { decimals: 2 })}` : "Set margin to preview auto price"}
                              </p>
                              {margin !== null ? (
                                <p className="font-body text-body-sm text-secondary-text">
                                  +{formatRate(rate)} rate · {margin}% margin
                                </p>
                              ) : null}
                            </>
                          )}
                        </td>
                        <td>
                          <div className="flex items-center justify-end gap-xs">
                            {dirty ? <span className="badge badge-warning">Unsaved</span> : null}
                            <button
                              type="button"
                              className={cn("btn-sm", dirty ? "btn-primary" : "btn-secondary")}
                              onClick={() => void saveGame(game)}
                              disabled={!dirty || busy}
                            >
                              {busy ? "Saving…" : "Save"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </article>
      )}
    </div>
  );
}
