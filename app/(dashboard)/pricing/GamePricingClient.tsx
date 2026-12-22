"use client";

import { memo, useCallback, useEffect, useMemo, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { GameImage } from "@/components/ui/GameImage";
import { SupplierGameCard } from "./SupplierGameCard";
import { SupplierRegionsCard } from "./SupplierRegionsCard";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/Primitives";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { usePageTitle } from "@/lib/api";
import {
  rtkErrorMessage,
  useGetPricingGameQuery,
  useGetPricingGamesQuery,
  useSyncAllPricingMutation,
  useSyncPricingGameMutation,
  useUpdatePricingPackageMutation,
  useUpdatePricingSettingsMutation,
} from "@/lib/redux/api";
import type { PricingGame, PricingMode, PricingPackage, SyncSummary } from "@/lib/types";
import { cn, formatBDT, formatDateTime, formatNumber } from "@/lib/utils";

/* ------------------------------------------------------------------ helpers */

type PackagePatch = { pricingMode?: PricingMode; sellingPrice?: number; isActive?: boolean };

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isLive(game: Pick<PricingGame, "is_active" | "is_published">): boolean {
  return Boolean(game.is_active) && Boolean(game.is_published);
}

function money(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  const rounded = round2(Number(value));
  return formatBDT(rounded, { decimals: Number.isInteger(rounded) ? 0 : 2 });
}

function usdt(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(Number(value))} USDT`;
}

function isGlobalRegion(region: string): boolean {
  return /global|world|international/i.test(region);
}

function regionLabel(region: string): string {
  const trimmed = region.trim();
  if (isGlobalRegion(trimmed)) return "Global";
  if (/^(bd|bangladesh)$/i.test(trimmed)) return "BD";
  return trimmed.length <= 4 ? trimmed.toUpperCase() : trimmed;
}

function parseMargin(value: string): number | null | "invalid" {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > 1000) return "invalid";
  return n;
}

function syncMessage(summary: SyncSummary): string {
  const parts: string[] = [];
  if (summary.packagesUpdated) parts.push(`${summary.packagesUpdated} updated`);
  if (summary.packagesCreated) parts.push(`${summary.packagesCreated} new`);
  if (summary.packagesOutOfStock) parts.push(`${summary.packagesOutOfStock} out of stock`);
  if (summary.packagesDiscontinued) parts.push(`${summary.packagesDiscontinued} discontinued`);
  if (summary.packagesBelowCost) parts.push(`${summary.packagesBelowCost} below cost`);
  if (summary.gamesCreated) parts.push(`${summary.gamesCreated} new game${summary.gamesCreated === 1 ? "" : "s"}`);
  if (summary.errors?.length) parts.push(`${summary.errors.length} error${summary.errors.length === 1 ? "" : "s"}`);
  return parts.length ? `Prices synced: ${parts.join(", ")}.` : "Prices synced — everything is up to date.";
}

/* ------------------------------------------------------------------- page */

export function GamePricingClient() {
  usePageTitle("Game Pricing");
  const { toast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const gameParam = searchParams.get("game") ?? "";

  const {
    data: gamesData,
    error: gamesError,
    isLoading: gamesLoading,
    isFetching: gamesFetching,
    refetch: refetchGames,
  } = useGetPricingGamesQuery(undefined, { refetchOnMountOrArgChange: 30 });

  const [search, setSearch] = useState("");
  const [syncAll, { isLoading: syncingAll }] = useSyncAllPricingMutation();
  const [lastSync, setLastSync] = useState<SyncSummary | null>(null);

  const supplier = gamesData?.supplier ?? null;
  const allGames = useMemo(() => gamesData?.data ?? [], [gamesData]);
  const activeGames = useMemo(
    () =>
      allGames
        .filter(isLive)
        .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0) || a.name.localeCompare(b.name)),
    [allGames],
  );
  const hiddenCount = allGames.length - activeGames.length;

  const visibleGames = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return activeGames;
    return activeGames.filter((g) => g.name.toLowerCase().includes(term) || g.slug.toLowerCase().includes(term));
  }, [activeGames, search]);

  const selectedId = useMemo(() => {
    if (gameParam && activeGames.some((g) => g.id === gameParam)) return gameParam;
    return activeGames[0]?.id ?? "";
  }, [activeGames, gameParam]);

  const requestedInactive = useMemo(
    () => (gameParam ? allGames.find((g) => g.id === gameParam && !isLive(g)) ?? null : null),
    [allGames, gameParam],
  );

  const selectGame = useCallback(
    (id: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("game", id);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
      setLastSync(null);
    },
    [pathname, router, searchParams],
  );

  useEffect(() => {
    const handler = () => void refetchGames();
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [refetchGames]);

  async function handleSyncAll() {
    try {
      const summary = await syncAll().unwrap();
      setLastSync(summary);
      toast(syncMessage(summary), summary.errors?.length ? "info" : "success");
    } catch (err) {
      toast(rtkErrorMessage(err, "Unable to sync prices."), "error");
    }
  }

  const listError = gamesError ? rtkErrorMessage(gamesError, "Unable to load games.") : null;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Game Pricing"
        subtitle="Set profit margins and selling prices for your active games. Supplier costs come from RechargeGames."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void refetchGames()} disabled={gamesFetching}>
              <Icon name="refresh" className={gamesFetching ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => void handleSyncAll()}
              disabled={syncingAll || (supplier ? !supplier.configured : false)}
            >
              <Icon name="bolt" className={syncingAll ? "animate-pulse" : undefined} />
              {syncingAll ? "Syncing all games…" : "Sync all games"}
            </button>
          </>
        }
      />

      <div className="flex items-start gap-sm rounded border border-border bg-surface px-md py-sm font-body text-body-sm text-secondary-text">
        <Icon name="info" className="text-info text-title-md shrink-0 mt-[2px]" />
        <p>
          Prices also sync automatically from RechargeGames every day. Only Bangladesh-server and global top-up packages are kept. Auto
          packages follow <span className="text-primary-text">supplier cost × (1 + margin)</span>; manual prices are never
          overwritten.
        </p>
      </div>

      {gamesData && supplier === null ? (
        <Banner tone="warning" icon="warning">
          No supplier is set up on the server, so supplier costs are not available yet.
        </Banner>
      ) : supplier && !supplier.configured ? (
        <Banner tone="warning" icon="warning">
          The RechargeGames API key is not configured on the server, so prices cannot be synced.
        </Banner>
      ) : null}

      {supplier && supplier.usdt_rate === null ? (
        <Banner tone="danger" icon="error">
          Set the USDT → BDT rate in Settings before automatic prices can be calculated.{" "}
          <Link href="/settings#supplier-pricing" className="underline font-label text-label-md">
            Open Settings
          </Link>
        </Banner>
      ) : null}

      {lastSync ? <SyncResult summary={lastSync} onDismiss={() => setLastSync(null)} /> : null}

      {listError && !gamesData ? (
        <ErrorState message={listError} onRetry={() => void refetchGames()} />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[300px_minmax(0,1fr)] gap-md items-start">
          {/* game list */}
          <aside className="card flex flex-col min-w-0 xl:sticky xl:top-[88px] xl:max-h-[calc(100vh-112px)]">
            <div className="p-md border-b border-border flex flex-col gap-sm">
              <div className="flex items-center justify-between">
                <h2 className="section-title">Active games</h2>
                <span className="badge-neutral tabular-nums">{activeGames.length}</span>
              </div>
              <div className="relative">
                <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
                <input
                  type="search"
                  className="input pl-9"
                  placeholder="Search games…"
                  aria-label="Search active games"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
            </div>
            <div
              className="flex xl:flex-col gap-xs p-sm overflow-x-auto xl:overflow-x-hidden xl:overflow-y-auto"
              role="listbox"
              aria-label="Choose a game to price"
            >
              {gamesLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-sm p-sm min-w-[220px] xl:min-w-0">
                    <div className="skeleton w-11 h-11 rounded" />
                    <div className="flex-1 flex flex-col gap-xs">
                      <div className="skeleton h-3 w-2/3" />
                      <div className="skeleton h-3 w-1/3" />
                    </div>
                  </div>
                ))
              ) : visibleGames.length === 0 ? (
                <p className="p-md font-body text-body-sm text-secondary-text">
                  {search ? "No active games match this search." : "No active games yet."}
                </p>
              ) : (
                visibleGames.map((game) => (
                  <GameListItem key={game.id} game={game} selected={game.id === selectedId} onSelect={selectGame} />
                ))
              )}
            </div>
            {hiddenCount > 0 ? (
              <p className="px-md py-sm border-t border-border font-body text-body-sm text-secondary-text">
                {hiddenCount} inactive game{hiddenCount === 1 ? " is" : "s are"} hidden —{" "}
                <Link href="/games?status=inactive" className="text-voltage-violet hover:underline">
                  activate {hiddenCount === 1 ? "it" : "them"} on the Games page
                </Link>
                .
              </p>
            ) : null}
          </aside>

          {/* game detail */}
          <div className="min-w-0 flex flex-col gap-md">
            {requestedInactive ? (
              <Banner tone="warning" icon="visibility_off">
                {requestedInactive.name} is inactive, so it cannot be priced.{" "}
                <Link href="/games?status=inactive" className="underline font-label text-label-md">
                  Activate it on the Games page
                </Link>
              </Banner>
            ) : null}
            {gamesLoading ? (
              <DetailSkeleton />
            ) : !selectedId ? (
              <div className="card">
                <EmptyState
                  icon="sports_esports"
                  title="No active games to price"
                  description="Only active games can be priced. Activate a game on the Games page, then come back to set its margin and prices."
                  action={
                    <Link href="/games" className="btn-primary">
                      <Icon name="sports_esports" />
                      Go to Games
                    </Link>
                  }
                />
              </div>
            ) : (
              <GameDetail
                key={selectedId}
                gameId={selectedId}
                usdtRate={supplier?.usdt_rate ?? null}
                supplierReady={supplier?.configured ?? false}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- list item */

const GameListItem = memo(function GameListItem({
  game,
  selected,
  onSelect,
}: {
  game: PricingGame;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const stats = game.stats;
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      onClick={() => onSelect(game.id)}
      className={cn(
        "flex items-center gap-sm rounded p-sm text-left transition-colors cursor-pointer min-w-[220px] xl:min-w-0 border",
        selected ? "bg-voltage-violet/15 border-voltage-violet/60" : "border-transparent hover:bg-elevated-surface",
      )}
    >
      <GameImage src={game.image_url} name={game.name} className="w-11 h-11" textClass="text-label-md" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-label text-label-md text-primary-text">{game.name}</span>
        <span className="block truncate font-body text-body-sm text-secondary-text tabular-nums">
          {stats ? `${stats.live}/${stats.total} live` : "—"}
          {game.profit_margin !== null && game.profit_margin !== undefined ? ` · ${game.profit_margin}% margin` : " · no margin"}
        </span>
      </span>
      {stats && stats.unconfigured > 0 ? (
        <span className="badge-warning tabular-nums" title={`${stats.unconfigured} package(s) need a price`}>
          {stats.unconfigured}
        </span>
      ) : null}
    </button>
  );
});

/* ---------------------------------------------------------------- detail */

function GameDetail({ gameId, usdtRate, supplierReady }: { gameId: string; usdtRate: number | null; supplierReady: boolean }) {
  const { toast } = useToast();
  const { data, error, isLoading, isFetching, refetch } = useGetPricingGameQuery(gameId, {
    refetchOnMountOrArgChange: 30,
  });
  const [updateSettings, { isLoading: savingSettings }] = useUpdatePricingSettingsMutation();
  const [syncGame, { isLoading: syncing }] = useSyncPricingGameMutation();
  const [updatePackage] = useUpdatePricingPackageMutation();
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [packageSearch, setPackageSearch] = useState("");

  const game = data?.game ?? null;
  const packages = useMemo(() => data?.packages ?? [], [data]);

  // settings draft (null = untouched, follows server value)
  const [marginDraft, setMarginDraft] = useState<string | null>(null);
  const [modeDraft, setModeDraft] = useState<PricingMode | null>(null);
  const savedMargin = game?.profit_margin ?? null;
  const marginInput = marginDraft ?? (savedMargin === null ? "" : String(savedMargin));
  const modeInput: PricingMode = modeDraft ?? game?.pricing_mode ?? "AUTO";
  const parsedMargin = parseMargin(marginInput);
  const marginChanged = parsedMargin !== "invalid" && parsedMargin !== savedMargin;
  const modeChanged = Boolean(game) && modeInput !== game?.pricing_mode;
  const settingsDirty = marginChanged || modeChanged;
  const previewMargin = marginChanged && typeof parsedMargin === "number" ? parsedMargin : null;

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!game) return;
    if (parsedMargin === "invalid") {
      toast("Profit margin must be between 0 and 1000%.", "error");
      return;
    }
    const body: { profitMargin?: number | null; pricingMode?: PricingMode } = {};
    if (marginChanged) body.profitMargin = parsedMargin;
    if (modeChanged) body.pricingMode = modeInput;
    try {
      await updateSettings({ gameId: game.id, body }).unwrap();
      setMarginDraft(null);
      setModeDraft(null);
      toast(
        !marginChanged
          ? "Pricing settings saved."
          : usdtRate === null
            ? "Margin saved. Prices are set once the USDT rate is set in Settings."
            : "Margin saved — selling prices updated.",
      );
    } catch (err) {
      toast(rtkErrorMessage(err, "Unable to save pricing settings."), "error");
    }
  }

  async function handleSync() {
    try {
      const summary = await syncGame(gameId).unwrap();
      toast(syncMessage(summary), summary.errors?.length ? "info" : "success");
    } catch (err) {
      toast(rtkErrorMessage(err, "Unable to sync prices."), "error");
    }
  }

  const patchPackage = useCallback(
    async (pkg: PricingPackage, body: PackagePatch, success?: string) => {
      setBusy((prev) => ({ ...prev, [pkg.id]: true }));
      try {
        await updatePackage({ id: pkg.id, gameId: pkg.game_id, body }).unwrap();
        if (success) toast(success);
        return true;
      } catch (err) {
        toast(rtkErrorMessage(err, `Unable to update ${pkg.name}.`), "error");
        return false;
      } finally {
        setBusy((prev) => {
          const copy = { ...prev };
          delete copy[pkg.id];
          return copy;
        });
      }
    },
    [toast, updatePackage],
  );

  const filteredPackages = useMemo(() => {
    const term = packageSearch.trim().toLowerCase();
    const sorted = [...packages].sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name));
    if (!term) return sorted;
    return sorted.filter((p) => p.name.toLowerCase().includes(term) || (p.region ?? "").toLowerCase().includes(term));
  }, [packages, packageSearch]);

  const belowCostCount = useMemo(
    () =>
      packages.filter(
        (p) =>
          p.supplier_cost_bdt !== null &&
          p.supplier_cost_bdt !== undefined &&
          Number(p.selling_price) > 0 &&
          Number(p.selling_price) < p.supplier_cost_bdt,
      ).length,
    [packages],
  );

  if (isLoading) return <DetailSkeleton />;
  if (error && !data) {
    return <ErrorState message={rtkErrorMessage(error, "Unable to load this game.")} onRetry={() => void refetch()} />;
  }
  if (!game) return null;

  const stats = game.stats;
  const sampleCost = packages.find((p) => p.supplier_cost_bdt !== null && p.supplier_cost_bdt !== undefined)?.supplier_cost_bdt ?? 100;
  const marginForSample = typeof parsedMargin === "number" ? parsedMargin : null;

  return (
    <>
      <article className="card card-pad flex flex-col sm:flex-row sm:items-center gap-md">
        <GameImage src={game.image_url} name={game.name} className="w-16 h-16" textClass="text-headline-sm" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-sm">
            <h2 className="font-headline text-headline-sm text-primary-text truncate">{game.name}</h2>
            <span className="badge-success">Active</span>
            {isFetching ? <span className="badge-neutral">Updating…</span> : null}
          </div>
          <p className="font-body text-body-sm text-secondary-text">
            <span className="font-mono">{game.slug}</span> ·{" "}
            {game.supplier_synced_at ? `Last synced ${formatDateTime(game.supplier_synced_at)}` : "Never synced"}
          </p>
        </div>
        <div className="flex flex-wrap gap-sm">
          <Link href={`/pricing/history?gameId=${encodeURIComponent(game.id)}`} className="btn-ghost btn-sm">
            <Icon name="history" />
            History
          </Link>
          <button type="button" className="btn-secondary btn-sm" onClick={() => void handleSync()} disabled={syncing || !supplierReady}>
            <Icon name="refresh" className={syncing ? "animate-spin" : undefined} />
            {syncing ? "Syncing…" : "Sync prices"}
          </button>
        </div>
      </article>

      {stats ? (
        <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-sm" aria-label="Package statistics">
          {[
            { label: "Packages", value: stats.total, tone: "text-primary-text" },
            { label: "Live", value: stats.live, tone: "text-acid-lime" },
            { label: "Auto", value: stats.auto, tone: "text-info" },
            { label: "Manual", value: stats.manual, tone: "text-warning" },
            { label: "Out of stock", value: stats.unavailable, tone: stats.unavailable ? "text-danger" : "text-primary-text" },
            { label: "Need a price", value: stats.unconfigured, tone: stats.unconfigured ? "text-warning" : "text-primary-text" },
          ].map((item) => (
            <div key={item.label} className="rounded border border-border bg-surface px-md py-sm">
              <p className="font-label text-label-sm text-secondary-text">{item.label}</p>
              <p className={cn("font-headline text-headline-sm tabular-nums", item.tone)}>{formatNumber(item.value)}</p>
            </div>
          ))}
        </section>
      ) : null}

      <SupplierGameCard
        gameId={game.id}
        gameName={game.name}
        linkedSlug={game.supplier_game_slug ?? null}
        supplierReady={supplierReady}
        onChanged={() => void refetch()}
      />

      <SupplierRegionsCard
        key={game.supplier_game_slug ?? "unlinked"}
        gameId={game.id}
        gameName={game.name}
        onChanged={() => void refetch()}
      />

      <form className="card card-pad flex flex-col gap-md" onSubmit={saveSettings}>
        <header>
          <h3 className="section-title">Profit margin</h3>
          <p className="section-subtitle">
            Saving a margin sets the selling price of every Auto package, and every package with no price yet, in the regions switched on for {game.name}. Manual prices stay as they are.
          </p>
        </header>
        {usdtRate === null ? (
          <p className="rounded border border-warning/40 bg-warning-container p-sm font-body text-body-sm text-on-warning-container">
            No USDT to BDT rate is set, so the margin is saved but no selling price or profit can be worked out yet.{" "}
            <Link href="/settings#supplier-pricing" className="underline font-label text-label-md">
              Set the rate in Settings
            </Link>{" "}
            and every game is priced at once.
          </p>
        ) : null}
        <div className="grid grid-cols-1 md:grid-cols-[200px_minmax(0,1fr)_minmax(0,1fr)] gap-md items-start">
          <div>
            <label className="field-label" htmlFor="pricing-margin">
              Profit margin (%)
            </label>
            <div className="relative">
              <input
                id="pricing-margin"
                className={cn("input pr-8 tabular-nums", parsedMargin === "invalid" && "border-danger")}
                type="number"
                inputMode="decimal"
                min={0}
                max={1000}
                step="0.1"
                placeholder="e.g. 12"
                value={marginInput}
                onChange={(event) => setMarginDraft(event.target.value)}
                aria-invalid={parsedMargin === "invalid"}
                aria-describedby="pricing-margin-hint"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none">%</span>
            </div>
            <p id="pricing-margin-hint" className="mt-xs font-body text-body-sm text-secondary-text">
              {parsedMargin === "invalid" ? "Use a value between 0 and 1000." : "Leave empty to clear."}
            </p>
          </div>
          <fieldset>
            <legend className="field-label">Default mode for new packages</legend>
            <ModeToggle value={modeInput} onChange={setModeDraft} label="Default pricing mode" />
            <p className="mt-xs font-body text-body-sm text-secondary-text">
              {modeInput === "AUTO" ? "New packages are priced from cost + margin." : "New packages need a price set by hand."}
            </p>
          </fieldset>
          <div className="rounded border border-border bg-midnight-ink p-sm" aria-live="polite">
            <p className="font-label text-label-sm text-secondary-text">Live preview</p>
            {marginForSample === null || usdtRate === null ? (
              <p className="font-body text-body-sm text-secondary-text mt-xs">
                {usdtRate === null ? "Set the USDT rate in Settings to preview prices." : "Enter a margin to preview prices."}
              </p>
            ) : (
              <p className="font-body text-body-sm text-primary-text mt-xs tabular-nums">
                Cost {money(sampleCost)} × (1 + {marginForSample}%) ={" "}
                <span className="font-label text-label-md text-acid-lime">{money(sampleCost * (1 + marginForSample / 100))}</span>
                <span className="block text-secondary-text">Profit {money(sampleCost * (marginForSample / 100))} per sale</span>
              </p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-sm border-t border-border pt-md">
          {previewMargin !== null ? (
            <span className="mr-auto font-body text-body-sm text-warning">
              Previewing {previewMargin}% in the table below — save to apply.
            </span>
          ) : null}
          <button
            type="button"
            className="btn-ghost btn-sm"
            disabled={!settingsDirty && marginDraft === null}
            onClick={() => {
              setMarginDraft(null);
              setModeDraft(null);
            }}
          >
            Reset
          </button>
          <button type="submit" className="btn-primary btn-sm" disabled={!settingsDirty || savingSettings || parsedMargin === "invalid"}>
            <Icon name="check" />
            {savingSettings ? "Saving…" : "Save settings"}
          </button>
        </div>
      </form>

      <article className="table-shell">
        <header className="px-md py-md border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-sm">
          <div>
            <h3 className="section-title">Packages ({packages.length})</h3>
            <p className="section-subtitle">
              Auto follows the margin. Switch a package to Manual to type your own price.
              {belowCostCount > 0 ? (
                <span className="text-danger">
                  {" "}
                  {belowCostCount} package{belowCostCount === 1 ? " is" : "s are"} priced below cost.
                </span>
              ) : null}
            </p>
          </div>
          {packages.length > 8 ? (
            <div className="relative md:w-64">
              <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
              <input
                type="search"
                className="input pl-9"
                placeholder="Filter packages…"
                aria-label="Filter packages"
                value={packageSearch}
                onChange={(event) => setPackageSearch(event.target.value)}
              />
            </div>
          ) : null}
        </header>

        <div
          className="hidden lg:grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_150px_minmax(0,1.2fr)_minmax(0,0.9fr)_90px] gap-md px-md py-sm border-b border-border font-label text-label-sm text-secondary-text"
          aria-hidden="true"
        >
          <span>Package</span>
          <span className="text-right">Supplier cost</span>
          <span>Mode</span>
          <span>Selling price</span>
          <span className="text-right">Profit</span>
          <span className="text-right">Active</span>
        </div>

        {filteredPackages.length === 0 ? (
          <EmptyState
            icon="diamond"
            title={packageSearch ? "No packages match this filter" : "No packages yet"}
            description={packageSearch ? "Try a different search." : "Sync this game from RechargeGames to import its Bangladesh-server and global top-up packages."}
            action={
              packageSearch ? null : (
                <button type="button" className="btn-primary btn-sm" onClick={() => void handleSync()} disabled={syncing || !supplierReady}>
                  <Icon name="refresh" />
                  {syncing ? "Syncing…" : "Sync prices"}
                </button>
              )
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {filteredPackages.map((pkg) => (
              <PackageRow key={pkg.id} pkg={pkg} busy={Boolean(busy[pkg.id])} previewMargin={previewMargin} onPatch={patchPackage} />
            ))}
          </ul>
        )}
      </article>
    </>
  );
}

/* ------------------------------------------------------------ package row */

const PackageRow = memo(function PackageRow({
  pkg,
  busy,
  previewMargin,
  onPatch,
}: {
  pkg: PricingPackage;
  busy: boolean;
  previewMargin: number | null;
  onPatch: (pkg: PricingPackage, body: PackagePatch, success?: string) => Promise<boolean>;
}) {
  const isAuto = pkg.pricing_mode === "AUTO";
  const cost = pkg.supplier_cost_bdt;
  const hasCost = cost !== null && cost !== undefined;
  const [priceDraft, setPriceDraft] = useState<string | null>(null);
  const priceInput = priceDraft ?? String(pkg.selling_price ?? "");
  const draftNumber = Number(priceInput);
  const draftValid = priceInput.trim() !== "" && Number.isFinite(draftNumber) && draftNumber >= 0 && draftNumber <= 10_000_000;
  const priceDirty =
    !isAuto && priceDraft !== null && draftValid && Math.abs(round2(draftNumber) - Number(pkg.selling_price)) >= 0.005;

  const previewing = isAuto && previewMargin !== null && hasCost;
  const effectivePrice = previewing
    ? round2((cost as number) * (1 + (previewMargin as number) / 100))
    : !isAuto && priceDraft !== null && draftValid
      ? draftNumber
      : Number(pkg.selling_price) || 0;

  const profit = hasCost && effectivePrice > 0 ? round2(effectivePrice - (cost as number)) : pkg.expected_profit_bdt;
  const profitPct =
    hasCost && (cost as number) > 0 && effectivePrice > 0
      ? round2(((effectivePrice - (cost as number)) / (cost as number)) * 100)
      : pkg.effective_margin_pct;
  const belowCost = hasCost && effectivePrice > 0 && effectivePrice < (cost as number);
  const outOfStock = !pkg.supplier_available;

  async function savePrice() {
    if (!priceDirty) return;
    const ok = await onPatch(pkg, { sellingPrice: round2(draftNumber) }, `${pkg.name}: price saved.`);
    if (ok) setPriceDraft(null);
  }

  function onPriceKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      void savePrice();
    } else if (event.key === "Escape") {
      setPriceDraft(null);
    }
  }

  async function changeMode(next: PricingMode) {
    if (next === pkg.pricing_mode) return;
    if (next === "AUTO" && !pkg.can_auto_calculate) return;
    setPriceDraft(null);
    await onPatch(
      pkg,
      { pricingMode: next },
      next === "AUTO" ? `${pkg.name} now follows the margin.` : `${pkg.name} switched to manual.`,
    );
  }

  return (
    <li
      className={cn(
        "grid grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_150px_minmax(0,1.2fr)_minmax(0,0.9fr)_90px] gap-x-md gap-y-sm px-md py-md items-center transition-colors",
        !pkg.is_active && "bg-midnight-ink/40",
        belowCost && "bg-danger-container/30",
      )}
    >
      <div className="col-span-2 lg:col-span-1 min-w-0">
        <p className="font-label text-label-md text-primary-text truncate" title={pkg.name}>
          {pkg.name}
        </p>
        <div className="flex flex-wrap items-center gap-xs mt-[2px]">
          {pkg.region ? (
            <span className={cn(isGlobalRegion(pkg.region) ? "badge-info" : "badge-lime")} title="Package region">
              {regionLabel(pkg.region)}
            </span>
          ) : null}
          {outOfStock ? <span className="badge-danger">Out of stock at supplier</span> : null}
          {belowCost ? <span className="badge-danger">Below cost</span> : null}
        </div>
      </div>

      <div className="lg:text-right tabular-nums">
        <p className="lg:hidden font-label text-label-sm text-secondary-text">Supplier cost</p>
        {pkg.supplier_price === null || pkg.supplier_price === undefined ? (
          <p className="font-body text-body-sm text-secondary-text">Not from supplier</p>
        ) : (
          <>
            <p className="font-label text-label-md text-primary-text">{hasCost ? money(cost) : "Set USDT rate"}</p>
            <p className="font-body text-body-sm text-secondary-text">{usdt(pkg.supplier_price)}</p>
          </>
        )}
      </div>

      <div>
        <p className="lg:hidden font-label text-label-sm text-secondary-text mb-xs">Mode</p>
        <ModeToggle
          value={pkg.pricing_mode}
          onChange={(next) => void changeMode(next)}
          disabled={busy}
          autoDisabled={!pkg.can_auto_calculate}
          autoDisabledReason="Needs a supplier cost, the USDT rate and a game margin"
          label={`Pricing mode for ${pkg.name}`}
          size="sm"
        />
      </div>

      <div className="min-w-0">
        <p className="lg:hidden font-label text-label-sm text-secondary-text mb-xs">Selling price</p>
        {isAuto ? (
          <div className="tabular-nums">
            <p className={cn("font-label text-label-md", previewing ? "text-warning" : "text-primary-text")}>
              {money(effectivePrice)}
              {previewing ? <span className="ml-xs font-body text-body-sm">(preview)</span> : null}
            </p>
            {previewing ? (
              <p className="font-body text-body-sm text-secondary-text">Now {money(pkg.selling_price)}</p>
            ) : pkg.suggested_selling_price === null ? (
              <p className="font-body text-body-sm text-warning">Can’t auto-calculate</p>
            ) : (
              <p className="font-body text-body-sm text-secondary-text">From margin</p>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-xs">
            <div className="relative flex-1 min-w-0 max-w-[150px]">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none">৳</span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                className={cn("input pl-7 h-9 tabular-nums", (belowCost || !draftValid) && "border-danger")}
                value={priceInput}
                onChange={(event) => setPriceDraft(event.target.value)}
                onKeyDown={onPriceKey}
                disabled={busy}
                aria-label={`Selling price for ${pkg.name} in taka`}
                aria-invalid={belowCost || !draftValid}
              />
            </div>
            {priceDirty ? (
              <>
                <button type="button" className="btn-primary btn-sm" onClick={() => void savePrice()} disabled={busy}>
                  {busy ? "…" : "Save"}
                </button>
                <button
                  type="button"
                  className="btn-icon w-8 h-8"
                  onClick={() => setPriceDraft(null)}
                  aria-label={`Discard price change for ${pkg.name}`}
                >
                  <Icon name="close" />
                </button>
              </>
            ) : null}
          </div>
        )}
        {!isAuto && pkg.suggested_selling_price !== null ? (
          <p className="font-body text-body-sm text-secondary-text mt-[2px] tabular-nums">
            Suggested {money(pkg.suggested_selling_price)}
          </p>
        ) : null}
      </div>

      <div className="lg:text-right tabular-nums">
        <p className="lg:hidden font-label text-label-sm text-secondary-text">Profit</p>
        {profit === null || profit === undefined ? (
          <p className="font-body text-body-sm text-secondary-text">—</p>
        ) : (
          <>
            <p className={cn("font-label text-label-md", profit >= 0 ? "text-acid-lime" : "text-danger")}>
              {profit > 0 ? "+" : ""}
              {money(profit)}
            </p>
            <p className="font-body text-body-sm text-secondary-text">
              {profitPct === null || profitPct === undefined
                ? "—"
                : `${profitPct > 0 ? "+" : ""}${Number(profitPct).toFixed(1)}%`}
            </p>
          </>
        )}
      </div>

      <div className="flex lg:justify-end items-center gap-sm">
        <span className="lg:hidden font-label text-label-sm text-secondary-text">Active</span>
        <Switch
          checked={pkg.is_active}
          disabled={busy || (outOfStock && !pkg.is_active)}
          onChange={(next) => void onPatch(pkg, { isActive: next }, next ? `${pkg.name} activated.` : `${pkg.name} deactivated.`)}
          label={
            outOfStock && !pkg.is_active
              ? `${pkg.name} is out of stock at the supplier and cannot be activated`
              : pkg.is_active
                ? `Deactivate ${pkg.name}`
                : `Activate ${pkg.name}`
          }
        />
      </div>
    </li>
  );
});

/* ---------------------------------------------------------------- pieces */

function ModeToggle({
  value,
  onChange,
  disabled,
  autoDisabled,
  autoDisabledReason,
  label,
  size = "md",
}: {
  value: PricingMode;
  onChange: (next: PricingMode) => void;
  disabled?: boolean;
  autoDisabled?: boolean;
  autoDisabledReason?: string;
  label: string;
  size?: "sm" | "md";
}) {
  const options: Array<{ value: PricingMode; text: string; hint: string }> = [
    { value: "AUTO", text: "Auto", hint: "Price = supplier cost + margin" },
    { value: "MANUAL", text: "Manual", hint: "Type your own price" },
  ];
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded border border-border bg-midnight-ink p-[2px]">
      {options.map((option) => {
        const checked = value === option.value;
        const blockedAuto = option.value === "AUTO" && autoDisabled && !checked;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            disabled={disabled || blockedAuto}
            title={blockedAuto ? autoDisabledReason : option.hint}
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded font-label transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
              size === "sm" ? "px-sm py-[3px] text-label-sm" : "px-md py-xs text-label-md",
              checked
                ? option.value === "AUTO"
                  ? "bg-info-container text-on-info-container"
                  : "bg-warning-container text-on-warning-container"
                : "text-secondary-text hover:text-primary-text",
            )}
          >
            {option.text}
          </button>
        );
      })}
    </div>
  );
}

function Banner({
  tone,
  icon,
  children,
}: {
  tone: "warning" | "danger";
  icon: "warning" | "error" | "visibility_off";
  children: ReactNode;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-sm rounded border px-md py-sm font-body text-body-sm",
        tone === "danger"
          ? "border-danger/40 bg-danger-container text-on-danger-container"
          : "border-warning/40 bg-warning-container text-on-warning-container",
      )}
    >
      <Icon name={icon} className="text-title-md shrink-0 mt-[2px]" />
      <p>{children}</p>
    </div>
  );
}

function SyncResult({ summary, onDismiss }: { summary: SyncSummary; onDismiss: () => void }) {
  const chips = [
    { label: "Games", value: summary.gamesProcessed },
    { label: "New packages", value: summary.packagesCreated },
    { label: "Updated", value: summary.packagesUpdated },
    { label: "Unchanged", value: summary.packagesUnchanged },
    { label: "Out of stock", value: summary.packagesOutOfStock },
    { label: "Discontinued", value: summary.packagesDiscontinued },
    { label: "Below cost", value: summary.packagesBelowCost ?? 0 },
  ];
  return (
    <article className="card card-pad flex flex-col gap-sm border-voltage-violet/40">
      <div className="flex items-start justify-between gap-sm">
        <div>
          <h2 className="section-title">Last sync</h2>
          <p className="section-subtitle">New packages start inactive until you review and activate them.</p>
        </div>
        <button type="button" className="btn-icon" onClick={onDismiss} aria-label="Dismiss sync summary">
          <Icon name="close" />
        </button>
      </div>
      <div className="flex flex-wrap gap-sm">
        {chips.map((chip) => (
          <span key={chip.label} className="rounded border border-border bg-midnight-ink px-sm py-xs font-body text-body-sm text-secondary-text">
            {chip.label}:{" "}
            <span
              className={cn(
                "font-label text-label-md tabular-nums",
                chip.label === "Below cost" && chip.value > 0 ? "text-danger" : "text-primary-text",
              )}
            >
              {chip.value}
            </span>
          </span>
        ))}
      </div>
      {summary.errors?.length ? (
        <ul className="list-disc pl-lg font-body text-body-sm text-on-danger-container">
          {summary.errors.slice(0, 8).map((message, index) => (
            <li key={`${index}-${message}`}>{message}</li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-md" aria-busy="true" aria-label="Loading game pricing">
      <div className="card card-pad flex items-center gap-md">
        <div className="skeleton w-16 h-16 rounded" />
        <div className="flex-1 flex flex-col gap-xs">
          <div className="skeleton h-5 w-1/3" />
          <div className="skeleton h-3 w-1/4" />
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-sm">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton h-[60px] rounded" />
        ))}
      </div>
      <div className="card card-pad flex flex-col gap-sm">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="skeleton h-10 w-full" />
        ))}
      </div>
    </div>
  );
}
