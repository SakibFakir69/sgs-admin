"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { PricingNav } from "@/components/pricing/PricingNav";
import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  LoadingCard,
  PageHeader,
  StatCard,
  TableLoading,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, errorMessage, usePageTitle } from "@/lib/api";
import type {
  PricingGame,
  PricingGameDetail,
  PricingGamesResponse,
  PricingHistoryEntry,
  PricingHistoryResponse,
  PricingPackage,
  SyncSummary,
} from "@/lib/types";
import { cn, formatBDT, formatDateTime } from "@/lib/utils";

interface SettingsFormState {
  exchangeRate: string;
  profitMargin: string;
  pricingMode: "AUTO" | "MANUAL";
  supplierId: string;
  supplierGameSlug: string;
  isPublished: boolean;
  isActive: boolean;
}

interface RowDraft {
  pricingMode: "AUTO" | "MANUAL";
  sellingPrice: string;
  isActive: boolean;
}

const EMPTY_SETTINGS: SettingsFormState = {
  exchangeRate: "",
  profitMargin: "",
  pricingMode: "AUTO",
  supplierId: "",
  supplierGameSlug: "",
  isPublished: false,
  isActive: false,
};

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatPrice(value: number): string {
  const rounded = round2(Number(value) || 0);
  return formatBDT(rounded, { decimals: Number.isInteger(rounded) ? 0 : 2 });
}

function formatSupplierAmount(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(Number(value) || 0);
}

function syncToast(summary: SyncSummary): string {
  const parts: string[] = [];
  if (summary.gamesCreated) parts.push(`${summary.gamesCreated} new game${summary.gamesCreated === 1 ? "" : "s"} imported (unpublished)`);
  if (summary.packagesCreated) parts.push(`${summary.packagesCreated} new package${summary.packagesCreated === 1 ? "" : "s"} (inactive)`);
  if (summary.packagesUpdated) parts.push(`${summary.packagesUpdated} updated`);
  if (summary.packagesDiscontinued) parts.push(`${summary.packagesDiscontinued} discontinued`);
  if (summary.errors.length) parts.push(`${summary.errors.length} warning${summary.errors.length === 1 ? "" : "s"}`);
  return parts.length > 0 ? `Supplier sync complete: ${parts.join(", ")}.` : "Supplier sync complete — catalog is up to date.";
}

function draftFromPackage(pkg: PricingPackage): RowDraft {
  return {
    pricingMode: pkg.pricing_mode === "MANUAL" ? "MANUAL" : "AUTO",
    sellingPrice: String(pkg.selling_price ?? pkg.suggested_selling_price ?? 0),
    isActive: Boolean(pkg.is_active),
  };
}

function isRowDirty(pkg: PricingPackage, draft: RowDraft): boolean {
  if (draft.pricingMode !== pkg.pricing_mode) return true;
  if (Boolean(draft.isActive) !== Boolean(pkg.is_active)) return true;
  if (draft.pricingMode === "MANUAL") {
    const selling = Number(draft.sellingPrice);
    if (!Number.isFinite(selling)) return true;
    return Math.abs(round2(selling) - Number(pkg.selling_price)) >= 0.005;
  }
  return false;
}

export function AllGamesPricingClient() {
  usePageTitle("Pricing Management");
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const initialGameParam = searchParams.get("game") ?? "";

  const [gamesState, setGamesState] = useState<PricingGamesResponse | null>(null);
  const [gamesLoading, setGamesLoading] = useState(true);
  const [gamesError, setGamesError] = useState<string | null>(null);
  const [gameId, setGameId] = useState(initialGameParam);
  const [reloadTick, setReloadTick] = useState(0);

  const [detail, setDetail] = useState<PricingGameDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [settings, setSettings] = useState<SettingsFormState>(EMPTY_SETTINGS);
  const [rows, setRows] = useState<Record<string, RowDraft>>({});
  const [savingSettings, setSavingSettings] = useState(false);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncSummary | null>(null);

  const [recentHistory, setRecentHistory] = useState<PricingHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadGames = useCallback(async (preferredId?: string) => {
    setGamesLoading(true);
    try {
      const response = await apiFetch<PricingGamesResponse>("/admin/pricing/games");
      const list = response.data ?? [];
      setGamesState(response);
      setGamesError(null);
      setGameId((previous) => {
        const wanted = preferredId ?? previous;
        if (wanted && list.some((game) => game.id === wanted)) return wanted;
        return list[0]?.id ?? "";
      });
      return response;
    } catch (err) {
      setGamesError(errorMessage(err));
      return null;
    } finally {
      setGamesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGames(initialGameParam || undefined);
  }, [loadGames, initialGameParam]);

  useEffect(() => {
    if (!gameId) {
      setDetail(null);
      setRows({});
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    apiFetch<PricingGameDetail>(`/admin/pricing/games/${gameId}`)
      .then((response) => {
        if (cancelled) return;
        setDetail(response);
        const game = response.game;
        setSettings({
          exchangeRate: game.exchange_rate === null || game.exchange_rate === undefined ? "" : String(game.exchange_rate),
          profitMargin: game.profit_margin === null || game.profit_margin === undefined ? "" : String(game.profit_margin),
          pricingMode: game.pricing_mode === "MANUAL" ? "MANUAL" : "AUTO",
          supplierId: game.supplier_id ?? "",
          supplierGameSlug: game.supplier_game_slug ?? "",
          isPublished: Boolean(game.is_published),
          isActive: Boolean(game.is_active),
        });
        const nextRows: Record<string, RowDraft> = {};
        for (const pkg of response.packages ?? []) nextRows[pkg.id] = draftFromPackage(pkg);
        setRows(nextRows);
      })
      .catch((err) => {
        if (cancelled) return;
        setDetail(null);
        setDetailError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gameId, reloadTick]);

  useEffect(() => {
    if (!gameId) {
      setRecentHistory([]);
      return;
    }
    let cancelled = false;
    setHistoryLoading(true);
    apiFetch<PricingHistoryResponse>(`/admin/pricing/history?gameId=${encodeURIComponent(gameId)}&limit=8`)
      .then((response) => {
        if (!cancelled) setRecentHistory(response.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setRecentHistory([]);
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [gameId, reloadTick]);

  const games = useMemo(() => gamesState?.data ?? [], [gamesState]);
  const supplier = gamesState?.supplier ?? null;
  const selectedGame = useMemo(() => games.find((game) => game.id === gameId) ?? null, [games, gameId]);
  const activeGame: PricingGame | null = detail?.game ?? selectedGame;
  const packages = detail?.packages ?? [];

  const settingsDirty = useMemo(() => {
    if (!detail) return false;
    const game = detail.game;
    const rate = parseOptionalNumber(settings.exchangeRate);
    const margin = parseOptionalNumber(settings.profitMargin);
    const rateChanged = (game.exchange_rate ?? null) === null ? rate !== null : rate === null || Math.abs(rate - Number(game.exchange_rate)) >= 0.00005;
    const marginChanged =
      (game.profit_margin ?? null) === null ? margin !== null : margin === null || Math.abs(margin - Number(game.profit_margin)) >= 0.005;
    return (
      rateChanged ||
      marginChanged ||
      settings.pricingMode !== (game.pricing_mode === "MANUAL" ? "MANUAL" : "AUTO") ||
      settings.supplierId !== (game.supplier_id ?? "") ||
      settings.supplierGameSlug.trim().toLowerCase() !== (game.supplier_game_slug ?? "") ||
      settings.isPublished !== Boolean(game.is_published) ||
      settings.isActive !== Boolean(game.is_active)
    );
  }, [detail, settings]);

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    const rate = parseOptionalNumber(settings.exchangeRate);
    if (settings.exchangeRate.trim() !== "" && (rate === null || rate <= 0 || rate > 1_000_000)) {
      toast("Exchange rate must be greater than 0 and at most 1,000,000.", "error");
      return;
    }
    const margin = parseOptionalNumber(settings.profitMargin);
    if (settings.profitMargin.trim() !== "" && (margin === null || margin < 0 || margin > 1000)) {
      toast("Profit margin must be between 0 and 1,000 percent.", "error");
      return;
    }
    const slug = settings.supplierGameSlug.trim().toLowerCase();
    if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      toast("Supplier game slug must use lowercase letters, numbers and hyphens.", "error");
      return;
    }
    setSavingSettings(true);
    try {
      await apiFetch(`/admin/pricing/games/${detail.game.id}/settings`, {
        method: "PATCH",
        json: {
          supplierId: settings.supplierId || null,
          supplierGameSlug: slug || null,
          exchangeRate: rate,
          profitMargin: margin,
          pricingMode: settings.pricingMode,
          isPublished: settings.isPublished,
          isActive: settings.isActive,
        },
      });
      toast("Game pricing settings saved.");
      await loadGames(detail.game.id);
      setReloadTick((tick) => tick + 1);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSavingSettings(false);
    }
  }

  async function syncGame() {
    if (!detail) return;
    setSyncing(true);
    try {
      const summary = await apiFetch<SyncSummary>(`/admin/pricing/games/${detail.game.id}/sync`, {
        method: "POST",
        json: {},
      });
      setSyncResult(summary);
      toast(syncToast(summary), summary.errors.length > 0 ? "error" : "success");
      await loadGames(detail.game.id);
      setReloadTick((tick) => tick + 1);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSyncing(false);
    }
  }

  async function syncAll() {
    setSyncingAll(true);
    try {
      const summary = await apiFetch<SyncSummary>("/admin/pricing/sync", { method: "POST", json: {} });
      setSyncResult(summary);
      toast(syncToast(summary), summary.errors.length > 0 ? "error" : "success");
      const response = await loadGames(gameId || undefined);
      if (response) setReloadTick((tick) => tick + 1);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSyncingAll(false);
    }
  }

  function updateRow(pkg: PricingPackage, patch: Partial<RowDraft>) {
    setRows((previous) => {
      const current = previous[pkg.id] ?? draftFromPackage(pkg);
      return { ...previous, [pkg.id]: { ...current, ...patch } };
    });
  }

  function changeMode(pkg: PricingPackage, nextMode: "AUTO" | "MANUAL") {
    const current = rows[pkg.id] ?? draftFromPackage(pkg);
    if (current.pricingMode === nextMode) return;
    if (nextMode === "MANUAL") {
      const lockPrice = pkg.suggested_selling_price ?? pkg.selling_price ?? 0;
      updateRow(pkg, { pricingMode: "MANUAL", sellingPrice: String(lockPrice) });
    } else {
      updateRow(pkg, { pricingMode: "AUTO" });
    }
  }

  async function saveRow(pkg: PricingPackage) {
    const draft = rows[pkg.id] ?? draftFromPackage(pkg);
    if (!isRowDirty(pkg, draft)) return;
    const payload: Record<string, unknown> = {};
    const modeChanged = draft.pricingMode !== pkg.pricing_mode;

    if (modeChanged) payload.pricingMode = draft.pricingMode;

    if (draft.pricingMode === "MANUAL") {
      const selling = Number(draft.sellingPrice);
      if (!Number.isFinite(selling) || selling < 0 || selling > 10_000_000) {
        toast("Enter a selling price between 0 and 10,000,000 BDT.", "error");
        return;
      }
      const sellingChanged = Math.abs(round2(selling) - Number(pkg.selling_price)) >= 0.005;
      if (modeChanged || sellingChanged) payload.sellingPrice = round2(selling);
    }

    if (Boolean(draft.isActive) !== Boolean(pkg.is_active)) {
      if (draft.isActive && !pkg.supplier_available) {
        toast("This supplier product is currently unavailable and cannot be activated.", "error");
        return;
      }
      if (draft.isActive) {
        const estimated = draft.pricingMode === "AUTO" ? Number(pkg.suggested_selling_price ?? pkg.selling_price ?? 0) : Number(draft.sellingPrice) || 0;
        if (estimated <= 0) {
          toast("Set a selling price greater than 0 before activating this package.", "error");
          return;
        }
      }
      payload.isActive = draft.isActive;
    }

    if (Object.keys(payload).length === 0) return;

    setRowBusyId(pkg.id);
    try {
      const updated = await apiFetch<PricingPackage>(`/admin/pricing/packages/${pkg.id}`, {
        method: "PATCH",
        json: payload,
      });
      setDetail((previous) => {
        if (!previous) return previous;
        return {
          ...previous,
          packages: previous.packages.map((item) => (item.id === pkg.id ? { ...item, ...updated } : item)),
        };
      });
      setRows((previous) => ({ ...previous, [pkg.id]: draftFromPackage(updated) }));
      toast(`${pkg.name} saved.`);
      void loadGames(gameId);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setRowBusyId(null);
    }
  }

  const syncChips = syncResult
    ? [
        { label: "Games processed", value: syncResult.gamesProcessed },
        { label: "Games imported", value: syncResult.gamesCreated },
        { label: "Packages added", value: syncResult.packagesCreated },
        { label: "Packages updated", value: syncResult.packagesUpdated },
        { label: "Unchanged", value: syncResult.packagesUnchanged },
        { label: "Discontinued", value: syncResult.packagesDiscontinued },
        { label: "Out of stock", value: syncResult.packagesOutOfStock },
      ]
    : [];

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Pricing Management"
        subtitle="Game-wise supplier costs, exchange rates, profit margins and selling prices."
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void loadGames(gameId);
                setReloadTick((tick) => tick + 1);
              }}
              disabled={gamesLoading || detailLoading}
            >
              <Icon name="refresh" className={gamesLoading || detailLoading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-primary" onClick={() => void syncAll()} disabled={syncingAll || syncing || gamesLoading}>
              <Icon name="bolt" />
              {syncingAll ? "Syncing supplier…" : "Sync from RechargeGames"}
            </button>
          </>
        }
      />

      <PricingNav />

      {supplier && !supplier.configured ? (
        <div className="rounded border border-warning/40 bg-warning-container p-md font-body text-body-sm text-on-warning-container">
          RechargeGames API key is not configured on the server. Set <span className="font-mono">RECHARGEGAME_API_KEY</span> in the
          server environment before syncing the supplier catalog. You can still configure prices for existing games and packages.
        </div>
      ) : null}

      {gamesError && !gamesState ? (
        <ErrorState message={gamesError} onRetry={() => void loadGames()} />
      ) : gamesLoading && !gamesState ? (
        <LoadingCard rows={6} />
      ) : games.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="sports_esports"
            title="No games yet"
            description="Sync from RechargeGames to import supplier games into the catalog. Newly imported games stay unpublished until you review and enable them."
            action={
              <button type="button" className="btn-primary" onClick={() => void syncAll()} disabled={syncingAll || !supplier?.configured}>
                <Icon name="bolt" />
                {syncingAll ? "Syncing supplier…" : "Sync from RechargeGames"}
              </button>
            }
          />
        </div>
      ) : (
        <>
          <article className="card card-pad flex flex-col gap-md">
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-md items-end">
              <div>
                <label className="field-label" htmlFor="pricing-game-select">
                  Select game
                </label>
                <select
                  id="pricing-game-select"
                  className="select"
                  value={gameId}
                  onChange={(event) => {
                    setGameId(event.target.value);
                    setSyncResult(null);
                  }}
                >
                  {games.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name} — {game.is_published ? "Published" : "Unpublished"} · {game.is_active ? "Active" : "Inactive"}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-sm">
                <span className={cn("badge", activeGame?.is_active ? "badge-success" : "badge-neutral")}>
                  Game {activeGame?.is_active ? "Active" : "Inactive"}
                </span>
                <span className={cn("badge", activeGame?.is_published ? "badge-lime" : "badge-warning")}>
                  {activeGame?.is_published ? "Published on storefront" : "Unpublished (hidden)"}
                </span>
                {activeGame?.supplier_synced_at ? (
                  <span className="font-body text-body-sm text-secondary-text">
                    Last synced {formatDateTime(activeGame.supplier_synced_at)}
                  </span>
                ) : (
                  <span className="font-body text-body-sm text-secondary-text">Never synced</span>
                )}
              </div>
            </div>
            {selectedGame ? (
              <p className="font-body text-body-sm text-secondary-text">
                Local slug <span className="font-mono text-primary-text">{selectedGame.slug}</span>
                {selectedGame.supplier_game_slug ? (
                  <>
                    {" "}· Supplier slug <span className="font-mono text-primary-text">{selectedGame.supplier_game_slug}</span>
                  </>
                ) : null}
              </p>
            ) : null}
          </article>

          {detailError ? (
            <ErrorState message={detailError} onRetry={() => setReloadTick((tick) => tick + 1)} />
          ) : detailLoading && !detail ? (
            <LoadingCard rows={6} />
          ) : detail ? (
            <>
              {selectedGame?.stats ? (
                <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-md">
                  <StatCard label="Live on storefront" value={selectedGame.stats.live} icon="store" accent="lime" hint={`${selectedGame.stats.total} total packages`} />
                  <StatCard label="Supplier-linked" value={selectedGame.stats.supplier_linked} icon="inventory_2" accent="violet" hint={`${selectedGame.stats.unavailable} unavailable`} />
                  <StatCard label="Auto Calculate" value={selectedGame.stats.auto} icon="bolt" accent="info" hint="Follow supplier price, FX and margin" />
                  <StatCard label="Manual Override" value={selectedGame.stats.manual} icon="lock" accent="warning" hint="Never overwritten by supplier sync" />
                </section>
              ) : null}

              <article className="card card-pad flex flex-col gap-md">
                <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-sm">
                  <div>
                    <h2 className="section-title">Game pricing settings</h2>
                    <p className="section-subtitle">
                      Per-game exchange rate, default profit margin and visibility. Changes here recalculate AUTO packages only.
                    </p>
                  </div>
                  <button type="button" className="btn-secondary" onClick={() => void syncGame()} disabled={syncing || syncingAll || !supplier?.configured}>
                    <Icon name="refresh" className={syncing ? "animate-spin" : undefined} />
                    {syncing ? "Syncing…" : "Sync this game"}
                  </button>
                </header>

                <form className="flex flex-col gap-md" onSubmit={saveSettings}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-md">
                    <div>
                      <label className="field-label" htmlFor="pricing-supplier">
                        Supplier
                      </label>
                      <select
                        id="pricing-supplier"
                        className="select"
                        value={settings.supplierId}
                        onChange={(event) => setSettings((prev) => ({ ...prev, supplierId: event.target.value }))}
                      >
                        <option value="">No supplier (manual / legacy)</option>
                        {detail.supplier ? <option value={detail.supplier.id}>{detail.supplier.name}</option> : null}
                        {settings.supplierId && settings.supplierId !== detail.supplier?.id ? (
                          <option value={settings.supplierId}>
                            {selectedGame?.supplier?.name ?? "Current supplier"}
                          </option>
                        ) : null}
                      </select>
                      <p className="mt-xs font-body text-body-sm text-secondary-text">
                        Supplier catalog used for automatic cost updates.
                      </p>
                    </div>
                    <div>
                      <label className="field-label" htmlFor="pricing-rate">
                        USD / USDT → BDT exchange rate
                      </label>
                      <input
                        id="pricing-rate"
                        className="input tabular-nums"
                        type="number"
                        min="0.0001"
                        max="1000000"
                        step="0.0001"
                        inputMode="decimal"
                        placeholder="e.g. 122.5"
                        value={settings.exchangeRate}
                        onChange={(event) => setSettings((prev) => ({ ...prev, exchangeRate: event.target.value }))}
                      />
                      <p className="mt-xs font-body text-body-sm text-secondary-text">Supplier cost BDT = supplier price × this rate.</p>
                    </div>
                    <div>
                      <label className="field-label" htmlFor="pricing-margin">
                        Default profit margin (%)
                      </label>
                      <input
                        id="pricing-margin"
                        className="input tabular-nums"
                        type="number"
                        min="0"
                        max="1000"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="e.g. 15"
                        value={settings.profitMargin}
                        onChange={(event) => setSettings((prev) => ({ ...prev, profitMargin: event.target.value }))}
                      />
                      <p className="mt-xs font-body text-body-sm text-secondary-text">Auto price = cost × (1 + margin ÷ 100).</p>
                    </div>
                    <div>
                      <label className="field-label" htmlFor="pricing-default-mode">
                        Default pricing mode
                      </label>
                      <select
                        id="pricing-default-mode"
                        className="select"
                        value={settings.pricingMode}
                        onChange={(event) => setSettings((prev) => ({ ...prev, pricingMode: event.target.value as "AUTO" | "MANUAL" }))}
                      >
                        <option value="AUTO">Auto Calculate</option>
                        <option value="MANUAL">Manual Override</option>
                      </select>
                      <p className="mt-xs font-body text-body-sm text-secondary-text">Used when new supplier packages are discovered.</p>
                    </div>
                    <div>
                      <label className="field-label" htmlFor="pricing-supplier-slug">
                        Supplier game slug
                      </label>
                      <input
                        id="pricing-supplier-slug"
                        className="input font-mono"
                        value={settings.supplierGameSlug}
                        onChange={(event) => setSettings((prev) => ({ ...prev, supplierGameSlug: event.target.value }))}
                        placeholder={detail.game.slug}
                        maxLength={120}
                      />
                      <p className="mt-xs font-body text-body-sm text-secondary-text">RechargeGames catalog slug. Leave blank to use the game slug.</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-lg">
                    <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-voltage-violet"
                        checked={settings.isActive}
                        onChange={(event) => setSettings((prev) => ({ ...prev, isActive: event.target.checked }))}
                      />
                      Game enabled (active)
                    </label>
                    <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer">
                      <input
                        type="checkbox"
                        className="accent-voltage-violet"
                        checked={settings.isPublished}
                        onChange={(event) => setSettings((prev) => ({ ...prev, isPublished: event.target.checked }))}
                      />
                      Publish on customer storefront
                    </label>
                    <span className="font-body text-body-sm text-secondary-text">
                      Customers can only see a game when it is both enabled and published.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-sm border-t border-border pt-md">
                    <p className="font-body text-body-sm text-secondary-text max-w-[720px]">
                      Saving a new rate or margin updates AUTO packages instantly. Manual Override prices are locked and never overwritten by
                      supplier sync or settings changes.
                    </p>
                    <button type="submit" className="btn-primary" disabled={savingSettings || !settingsDirty}>
                      <Icon name="check" />
                      {savingSettings ? "Saving…" : "Save settings"}
                    </button>
                  </div>
                </form>
              </article>

              {syncResult ? (
                <article className="card card-pad flex flex-col gap-sm border-voltage-violet/40">
                  <div className="flex items-start justify-between gap-sm">
                    <div>
                      <h2 className="section-title">Last supplier sync</h2>
                      <p className="section-subtitle">
                        New games are imported unpublished and new packages stay inactive until you review and enable them.
                      </p>
                    </div>
                    <button type="button" className="btn-icon" onClick={() => setSyncResult(null)} aria-label="Dismiss sync summary">
                      <Icon name="close" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-sm">
                    {syncChips.map((chip) => (
                      <span key={chip.label} className="rounded border border-border bg-midnight-ink px-sm py-xs font-body text-body-sm text-secondary-text">
                        {chip.label}: <span className="font-label text-label-md text-primary-text tabular-nums">{chip.value}</span>
                      </span>
                    ))}
                  </div>
                  {syncResult.errors.length > 0 ? (
                    <ul className="list-disc pl-lg font-body text-body-sm text-on-danger-container">
                      {syncResult.errors.slice(0, 10).map((message, index) => (
                        <li key={`${index}-${message}`}>{message}</li>
                      ))}
                    </ul>
                  ) : null}
                </article>
              ) : null}

              <article className="table-shell">
                <header className="px-md py-md border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-sm">
                  <div>
                    <h2 className="section-title">Packages ({packages.length})</h2>
                    <p className="section-subtitle">
                      Use Auto Calculate to follow the game exchange rate and margin, or Manual Override to lock your own selling price.
                    </p>
                  </div>
                </header>
                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Package</th>
                        <th className="text-right">Supplier Price</th>
                        <th className="text-right">Selling Price (BDT)</th>
                        <th>Pricing Mode</th>
                        <th>Profit Preview</th>
                        <th>Status</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailLoading && packages.length === 0 ? (
                        <TableLoading cols={7} rows={6} />
                      ) : packages.length === 0 ? (
                        <tr>
                          <td colSpan={7}>
                            <EmptyState
                              icon="diamond"
                              title="No packages for this game"
                              description="Sync this game from RechargeGames to import its supplier packages. Imported packages start inactive."
                              action={
                                <button type="button" className="btn-primary btn-sm" onClick={() => void syncGame()} disabled={syncing || !supplier?.configured}>
                                  <Icon name="refresh" />
                                  {syncing ? "Syncing…" : "Sync this game"}
                                </button>
                              }
                            />
                          </td>
                        </tr>
                      ) : (
                        packages.map((pkg) => {
                          const draft = rows[pkg.id] ?? draftFromPackage(pkg);
                          const isAuto = draft.pricingMode === "AUTO";
                          const cost = pkg.supplier_cost_bdt;
                          const autoSelling = pkg.suggested_selling_price ?? pkg.selling_price ?? 0;
                          const draftSelling = isAuto ? Number(autoSelling) || 0 : Number(draft.sellingPrice) || 0;
                          const profit = cost !== null && cost !== undefined && draftSelling > 0 ? round2(draftSelling - cost) : null;
                          const marginPct = profit !== null && cost !== null && cost !== undefined && cost > 0 ? round2((profit / cost) * 100) : null;
                          const dirty = isRowDirty(pkg, draft);
                          const busy = rowBusyId === pkg.id;
                          const live = draft.isActive && pkg.is_published !== false && pkg.supplier_available && draftSelling > 0;
                          const autoBlocked = pkg.supplier_price === null || pkg.supplier_price === undefined;

                          return (
                            <tr key={pkg.id}>
                              <td className="max-w-[340px]">
                                <p className="truncate font-label text-label-md text-primary-text" title={pkg.name}>
                                  {pkg.name}
                                </p>
                                <p className="truncate font-body text-body-sm text-secondary-text">
                                  {pkg.region || pkg.description || (pkg.supplier_product_key ? "Supplier package" : "Legacy package")}
                                </p>
                                {pkg.supplier_product_key ? (
                                  <p className="truncate font-mono text-mono-sm text-muted-text" title={pkg.supplier_product_key}>
                                    {pkg.supplier_product_key}
                                  </p>
                                ) : null}
                              </td>
                              <td className="text-right tabular-nums">
                                {pkg.supplier_price === null || pkg.supplier_price === undefined ? (
                                  <span className="font-body text-body-sm text-secondary-text">Not linked</span>
                                ) : (
                                  <>
                                    <p className="font-label text-label-md text-primary-text">
                                      {pkg.supplier_currency || "USD"} {formatSupplierAmount(pkg.supplier_price)}
                                    </p>
                                    <p className="font-body text-body-sm text-secondary-text">
                                      {cost === null || cost === undefined ? "Set FX rate" : `Cost ${formatPrice(cost)}`}
                                    </p>
                                  </>
                                )}
                              </td>
                              <td className="text-right">
                                <div className="flex items-center justify-end gap-xs">
                                  <input
                                    type="number"
                                    min="0"
                                    max="10000000"
                                    step="0.01"
                                    inputMode="decimal"
                                    className="input w-[132px] text-right tabular-nums"
                                    aria-label={`Selling price (BDT) for ${pkg.name}`}
                                    value={isAuto ? String(autoSelling) : draft.sellingPrice}
                                    onChange={(event) => updateRow(pkg, { sellingPrice: event.target.value })}
                                    disabled={isAuto || busy}
                                  />
                                </div>
                                <p className="mt-xs font-body text-body-sm text-secondary-text">
                                  {isAuto
                                    ? pkg.suggested_selling_price !== null
                                      ? `Auto: ${formatPrice(pkg.suggested_selling_price)}`
                                      : "Set exchange rate & margin"
                                    : `Saved: ${formatPrice(Number(pkg.selling_price) || 0)}`}
                                </p>
                              </td>
                              <td>
                                <select
                                  className="select w-[150px]"
                                  aria-label={`Pricing mode for ${pkg.name}`}
                                  value={draft.pricingMode}
                                  onChange={(event) => changeMode(pkg, event.target.value as "AUTO" | "MANUAL")}
                                  disabled={busy}
                                >
                                  <option value="AUTO" disabled={autoBlocked}>
                                    Auto Calculate
                                  </option>
                                  <option value="MANUAL">Manual Override</option>
                                </select>
                              </td>
                              <td className="tabular-nums">
                                {profit === null ? (
                                  <span className="font-body text-body-sm text-secondary-text">{draftSelling <= 0 ? "Set price" : "—"}</span>
                                ) : (
                                  <>
                                    <p className={cn("font-label text-label-md", profit >= 0 ? "text-acid-lime" : "text-danger")}>
                                      {profit >= 0 ? "+" : ""}
                                      {formatPrice(profit)}
                                    </p>
                                    <p className="font-body text-body-sm text-secondary-text">
                                      {marginPct === null ? "—" : `${marginPct > 0 ? "+" : ""}${marginPct.toFixed(1)}% margin`}
                                    </p>
                                  </>
                                )}
                              </td>
                              <td>
                                <label className="inline-flex items-center gap-xs cursor-pointer">
                                  <input
                                    type="checkbox"
                                    className="accent-voltage-violet"
                                    checked={draft.isActive}
                                    onChange={(event) => updateRow(pkg, { isActive: event.target.checked })}
                                    disabled={busy || (!pkg.supplier_available && !draft.isActive)}
                                    aria-label={`Toggle active status for ${pkg.name}`}
                                  />
                                  <span className={cn("badge", draft.isActive ? "badge-success" : "badge-neutral")}>
                                    {draft.isActive ? "Active" : "Inactive"}
                                  </span>
                                </label>
                                <div className="mt-xs flex flex-wrap gap-xs">
                                  {live ? <span className="badge badge-lime">Live</span> : <span className="badge badge-neutral">Hidden</span>}
                                  {!pkg.supplier_available ? <span className="badge badge-danger">Unavailable</span> : null}
                                  {dirty ? <span className="badge badge-warning">Unsaved</span> : null}
                                </div>
                              </td>
                              <td>
                                <div className="flex items-center justify-end">
                                  <button
                                    type="button"
                                    className={cn("btn-sm", dirty ? "btn-primary" : "btn-secondary")}
                                    onClick={() => void saveRow(pkg)}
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

              <article className="card card-pad flex flex-col gap-sm">
                <header className="flex flex-wrap items-center justify-between gap-sm">
                  <div>
                    <h2 className="section-title">Recent pricing history</h2>
                    <p className="section-subtitle">Latest price, margin, mode and visibility changes for this game.</p>
                  </div>
                  <Link href={`/pricing/history?gameId=${encodeURIComponent(gameId)}`} className="btn-secondary btn-sm">
                    <Icon name="history" />
                    View all pricing history
                  </Link>
                </header>
                {historyLoading && recentHistory.length === 0 ? (
                  <p className="font-body text-body-sm text-secondary-text">Loading history…</p>
                ) : recentHistory.length === 0 ? (
                  <p className="font-body text-body-sm text-secondary-text">No pricing history for this game yet.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {recentHistory.map((entry) => (
                      <li key={entry.id} className="py-sm flex flex-col sm:flex-row sm:items-center justify-between gap-xs">
                        <div className="min-w-0">
                          <p className="font-label text-label-md text-primary-text">
                            {entry.action.replace(/_/g, " ")}
                            {entry.packages?.name ? <span className="text-secondary-text"> · {entry.packages.name}</span> : null}
                          </p>
                          <p className="font-body text-body-sm text-secondary-text">
                            {entry.source.replace(/_/g, " ")} · {formatDateTime(entry.created_at)}
                          </p>
                        </div>
                        {typeof entry.new_values?.sellingPrice === "number" ? (
                          <span className="font-body text-body-sm text-primary-text tabular-nums whitespace-nowrap">
                            Selling: {formatPrice(Number(entry.new_values.sellingPrice))}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
