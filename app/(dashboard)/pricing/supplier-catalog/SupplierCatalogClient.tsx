"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { PricingNav } from "@/components/pricing/PricingNav";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, LoadingCard, PageHeader, TableLoading } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { API_URL, apiFetch, copyToClipboard, errorMessage, usePageTitle } from "@/lib/api";
import type {
  SupplierCatalogCategory,
  SupplierCatalogPreview,
  SupplierCatalogProduct,
  SupplierHealth,
  SupplierOverview,
  SyncSummary,
} from "@/lib/types";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";

function formatSupplierPrice(price: number | null, currency: string): string {
  if (price === null || price === undefined) return "—";
  return `${currency} ${new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(price)}`;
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

function groupLabel(group: { slug: string | null; name: string | null }, index: number): string {
  return group.name || group.slug || `Group ${index + 1}`;
}

function SyncResultCard({ summary, onDismiss }: { summary: SyncSummary; onDismiss: () => void }) {
  const chips = [
    { label: "Games processed", value: summary.gamesProcessed },
    { label: "Games imported", value: summary.gamesCreated },
    { label: "Packages added", value: summary.packagesCreated },
    { label: "Packages updated", value: summary.packagesUpdated },
    { label: "Unchanged", value: summary.packagesUnchanged },
    { label: "Discontinued", value: summary.packagesDiscontinued },
  ];
  return (
    <article className="card card-pad flex flex-col gap-sm border-voltage-violet/40">
      <div className="flex items-start justify-between gap-sm">
        <div>
          <h2 className="section-title">Last supplier sync</h2>
          <p className="section-subtitle">
            New games are imported unpublished and new packages inactive until you review them in All Games Pricing.
          </p>
        </div>
        <button type="button" className="btn-icon" onClick={onDismiss} aria-label="Dismiss sync summary">
          <Icon name="close" />
        </button>
      </div>
      <div className="flex flex-wrap gap-sm">
        {chips.map((chip) => (
          <span
            key={chip.label}
            className="rounded border border-border bg-midnight-ink px-sm py-xs font-body text-body-sm text-secondary-text"
          >
            {chip.label}: <span className="font-label text-label-md text-primary-text tabular-nums">{chip.value}</span>
          </span>
        ))}
      </div>
      {summary.errors.length > 0 ? (
        <ul className="list-disc pl-lg font-body text-body-sm text-on-danger-container">
          {summary.errors.slice(0, 10).map((message, index) => (
            <li key={`${index}-${message}`}>{message}</li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}

export function SupplierCatalogClient() {
  usePageTitle("Supplier Catalog");
  const { toast } = useToast();

  const [overview, setOverview] = useState<SupplierOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [health, setHealth] = useState<SupplierHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const [catalog, setCatalog] = useState<SupplierCatalogPreview | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedSlug, setSelectedSlug] = useState("");

  const [categoryDetail, setCategoryDetail] = useState<SupplierCatalogPreview | null>(null);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categoryReloadTick, setCategoryReloadTick] = useState(0);

  const [syncingKey, setSyncingKey] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<SyncSummary | null>(null);

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const response = await apiFetch<SupplierOverview>("/admin/pricing/supplier/overview");
      setOverview(response);
      setOverviewError(null);
    } catch (err) {
      setOverviewError(errorMessage(err));
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const response = await apiFetch<SupplierCatalogPreview>("/admin/pricing/supplier/catalog");
      setCatalog(response);
      setCatalogError(null);
    } catch (err) {
      setCatalog(null);
      setCatalogError(errorMessage(err));
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
    void loadCatalog();
  }, [loadOverview, loadCatalog]);

  useEffect(() => {
    const categories = catalog?.categories ?? [];
    if (categories.length === 0) {
      setSelectedSlug("");
      return;
    }
    setSelectedSlug((previous) => (previous && categories.some((category) => category.slug === previous) ? previous : categories[0].slug));
  }, [catalog]);

  useEffect(() => {
    if (!selectedSlug) {
      setCategoryDetail(null);
      setCategoryError(null);
      return;
    }
    let cancelled = false;
    setCategoryDetail(null);
    setCategoryLoading(true);
    setCategoryError(null);
    apiFetch<SupplierCatalogPreview>(`/admin/pricing/supplier/catalog?game=${encodeURIComponent(selectedSlug)}`)
      .then((response) => {
        if (!cancelled) setCategoryDetail(response);
      })
      .catch((err) => {
        if (!cancelled) {
          setCategoryDetail(null);
          setCategoryError(errorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) setCategoryLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSlug, categoryReloadTick]);

  async function checkHealth() {
    setHealthLoading(true);
    try {
      const response = await apiFetch<SupplierHealth>("/admin/pricing/supplier/health");
      setHealth(response);
    } catch (err) {
      setHealth(null);
      toast(errorMessage(err), "error");
    } finally {
      setHealthLoading(false);
    }
  }

  async function syncAll() {
    setSyncingKey("all");
    try {
      const summary = await apiFetch<SyncSummary>("/admin/pricing/sync", { method: "POST", json: {} });
      setSyncResult(summary);
      toast(syncToast(summary), summary.errors.length > 0 ? "error" : "success");
      await loadOverview();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSyncingKey(null);
    }
  }

  async function syncGame(gameId: string, key: string) {
    setSyncingKey(key);
    try {
      const summary = await apiFetch<SyncSummary>("/admin/pricing/sync", { method: "POST", json: { gameId } });
      setSyncResult(summary);
      toast(syncToast(summary), summary.errors.length > 0 ? "error" : "success");
      await loadOverview();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSyncingKey(null);
    }
  }

  async function syncSupplierSlug(slug: string) {
    setSyncingKey(`slug:${slug}`);
    try {
      const summary = await apiFetch<SyncSummary>("/admin/pricing/sync", { method: "POST", json: { slug } });
      setSyncResult(summary);
      toast(syncToast(summary), summary.errors.length > 0 ? "error" : "success");
      await loadOverview();
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      setSyncingKey(null);
    }
  }

  async function copyValue(label: string, value: string) {
    const ok = await copyToClipboard(value);
    toast(ok ? `${label} copied.` : "Unable to copy — select and copy manually.", ok ? "success" : "error");
  }

  const supplier = overview?.supplier ?? null;
  const configured = Boolean(supplier?.configured);
  const catalogCategories = catalog?.categories ?? [];
  const selectedCategory: SupplierCatalogCategory | null = useMemo(() => {
    if (!categoryDetail) return null;
    return categoryDetail.categories.find((category) => category.slug === selectedSlug) ?? categoryDetail.categories[0] ?? null;
  }, [categoryDetail, selectedSlug]);
  const catalogCurrency = categoryDetail?.currency ?? catalog?.currency ?? "USD";
  const webhookUrl = API_URL ? `${API_URL}/webhooks/rechargegames` : "/webhooks/rechargegames";
  const overviewGames = overview?.games ?? [];

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Supplier Catalog"
        subtitle="RechargeGames connection, live supplier catalog and catalog sync."
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void loadOverview();
                void loadCatalog();
              }}
              disabled={overviewLoading || catalogLoading}
            >
              <Icon name="refresh" className={overviewLoading || catalogLoading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-primary" onClick={() => void syncAll()} disabled={!configured || syncingKey !== null}>
              <Icon name="bolt" />
              {syncingKey === "all" ? "Syncing supplier…" : "Sync all games"}
            </button>
          </>
        }
      />

      <PricingNav />

      {syncResult ? <SyncResultCard summary={syncResult} onDismiss={() => setSyncResult(null)} /> : null}

      {overviewError && !overview ? (
        <ErrorState message={overviewError} onRetry={() => void loadOverview()} />
      ) : overviewLoading && !overview ? (
        <LoadingCard rows={4} />
      ) : (
        <section className="grid grid-cols-1 xl:grid-cols-[1.2fr_1fr] gap-md">
          <article className="card card-pad flex flex-col gap-md">
            <header className="flex flex-wrap items-start justify-between gap-sm">
              <div>
                <h2 className="section-title">{supplier?.name || "Supplier"} connection</h2>
                <p className="section-subtitle">Credentials stay server-side and are never sent to this page.</p>
              </div>
              <span className={cn("badge", configured ? "badge-success" : "badge-warning")}>
                API key {configured ? "configured" : "not configured"}
              </span>
            </header>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
              <div className="rounded border border-border bg-midnight-ink p-sm">
                <dt className="font-label text-label-sm text-secondary-text">API base URL</dt>
                <dd className="mt-xs font-mono text-mono-sm text-primary-text break-all">
                  {supplier?.api_base_url || "https://api.rechargegame.games"}
                </dd>
              </div>
              <div className="rounded border border-border bg-midnight-ink p-sm">
                <dt className="font-label text-label-sm text-secondary-text">Webhook secret</dt>
                <dd className="mt-xs font-label text-label-md text-primary-text">
                  {supplier?.webhook_configured ? (
                    <span className="badge badge-success">Configured</span>
                  ) : (
                    <span className="badge badge-warning">Not configured</span>
                  )}
                </dd>
              </div>
              <div className="rounded border border-border bg-midnight-ink p-sm sm:col-span-2">
                <dt className="font-label text-label-sm text-secondary-text">Webhook endpoint (for order.delivered / order.failed)</dt>
                <dd className="mt-xs flex flex-wrap items-center justify-between gap-sm">
                  <code className="font-mono text-mono-sm text-primary-text break-all">{webhookUrl}</code>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => void copyValue("Webhook URL", webhookUrl)}>
                    <Icon name="content_copy" />
                    Copy
                  </button>
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap items-center gap-sm">
              <button type="button" className="btn-secondary" onClick={() => void checkHealth()} disabled={healthLoading}>
                <Icon name="verified" />
                {healthLoading ? "Testing connection…" : "Test connection"}
              </button>
              {health ? (
                <span className={cn("badge", health.ok ? "badge-success" : "badge-danger")}>
                  {health.ok ? `Connected${health.latencyMs !== undefined ? ` · ${health.latencyMs} ms` : ""}` : "Connection failed"}
                </span>
              ) : null}
              {health?.ok && health.balanceUsdt ? (
                <span className="font-body text-body-sm text-secondary-text">
                  Supplier balance: <span className="font-label text-label-md text-primary-text tabular-nums">{health.balanceUsdt} USDT</span>
                </span>
              ) : null}
            </div>
            {health && !health.ok ? (
              <p className="rounded border border-danger/40 bg-danger-container p-sm font-body text-body-sm text-on-danger-container">
                {health.error || "Unable to reach RechargeGames."}
              </p>
            ) : null}
            {health?.ok && health.balanceError ? (
              <p className="font-body text-body-sm text-secondary-text">Balance check: {health.balanceError}</p>
            ) : null}
            {!configured ? (
              <div className="rounded border border-warning/40 bg-warning-container p-md font-body text-body-sm text-on-warning-container">
                Add <span className="font-mono">RECHARGEGAME_API_KEY</span> (and{" "}
                <span className="font-mono">RECHARGEGAME_WEBHOOK_SECRET</span> for webhook verification) to the server environment, then
                redeploy. Use <span className="font-mono">RECHARGEGAME_TEST_MODE=true</span> only for test orders.
              </div>
            ) : null}
          </article>

          <article className="card card-pad flex flex-col gap-sm">
            <h2 className="section-title">How catalog sync works</h2>
            <ul className="flex flex-col gap-sm font-body text-body-sm text-secondary-text">
              <li className="flex gap-sm">
                <Icon name="check_circle" className="text-acid-lime shrink-0 mt-0.5" />
                New supplier games are imported <span className="text-primary-text font-label text-label-sm">unpublished and inactive on the storefront</span> — nothing goes live until you configure and publish it.
              </li>
              <li className="flex gap-sm">
                <Icon name="check_circle" className="text-acid-lime shrink-0 mt-0.5" />
                New packages start <span className="text-primary-text font-label text-label-sm">inactive</span>; supplier price changes update AUTO packages only.
              </li>
              <li className="flex gap-sm">
                <Icon name="check_circle" className="text-acid-lime shrink-0 mt-0.5" />
                Manual Override selling prices are never overwritten by sync. Packages missing from the supplier catalog are marked unavailable.
              </li>
              <li className="flex gap-sm">
                <Icon name="check_circle" className="text-acid-lime shrink-0 mt-0.5" />
                Confirmed orders for supplier-linked packages are submitted automatically to RechargeGames; delivery updates arrive via webhook.
              </li>
            </ul>
          </article>
        </section>
      )}

      <article className="table-shell">
        <header className="px-md py-md border-b border-border">
          <h2 className="section-title">Local games linked to supplier</h2>
          <p className="section-subtitle">Each game keeps its own price configuration; sync only refreshes supplier data and never publishes games.</p>
        </header>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Game</th>
                <th>Supplier mapping</th>
                <th>Storefront</th>
                <th>Supplier packages</th>
                <th>Last synced</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {overviewLoading && overviewGames.length === 0 ? (
                <TableLoading cols={6} rows={5} />
              ) : overviewGames.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState icon="inventory_2" title="No games yet" description="Sync all games to import the RechargeGames catalog." />
                  </td>
                </tr>
              ) : (
                overviewGames.map((game) => (
                  <tr key={game.id}>
                    <td>
                      <p className="font-label text-label-md text-primary-text">{game.name}</p>
                      <p className="font-mono text-mono-sm text-secondary-text">{game.slug}</p>
                    </td>
                    <td>
                      <p className="font-body text-body-sm text-primary-text">
                        {game.linked ? "RechargeGames" : "Not linked"}
                      </p>
                      <p className="font-mono text-mono-sm text-secondary-text">{game.supplier_game_slug || game.slug}</p>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-xs">
                        <span className={cn("badge", game.is_active ? "badge-success" : "badge-neutral")}>
                          {game.is_active ? "Active" : "Inactive"}
                        </span>
                        <span className={cn("badge", game.is_published ? "badge-lime" : "badge-warning")}>
                          {game.is_published ? "Published" : "Unpublished"}
                        </span>
                      </div>
                    </td>
                    <td className="font-body text-body-sm text-secondary-text tabular-nums">
                      <p>
                        <span className="font-label text-label-md text-primary-text">{game.stats.active}</span> active ·{" "}
                        {game.stats.discovered} discovered · {game.stats.unavailable} unavailable
                      </p>
                      <p>{formatNumber(game.stats.total)} total</p>
                    </td>
                    <td className="whitespace-nowrap font-body text-body-sm text-secondary-text">
                      {game.supplier_synced_at ? formatDateTime(game.supplier_synced_at) : "Never"}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-xs">
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => void syncGame(game.id, `game:${game.id}`)}
                          disabled={!configured || syncingKey !== null}
                        >
                          <Icon name="refresh" className={syncingKey === `game:${game.id}` ? "animate-spin" : undefined} />
                          {syncingKey === `game:${game.id}` ? "Syncing…" : "Sync"}
                        </button>
                        <Link href={`/pricing?game=${encodeURIComponent(game.id)}`} className="btn-secondary btn-sm">
                          <Icon name="tune" />
                          Pricing
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </article>

      <article className="card card-pad flex flex-col gap-md">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-sm">
          <div>
            <h2 className="section-title">RechargeGames catalog preview</h2>
            <p className="section-subtitle">
              Live supplier products read on the server. Prices are shown in {catalogCurrency} and are not storefront prices.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-sm">
            <div className="min-w-[220px]">
              <label className="field-label" htmlFor="supplier-category">
                Supplier game
              </label>
              <select
                id="supplier-category"
                className="select"
                value={selectedSlug}
                onChange={(event) => setSelectedSlug(event.target.value)}
                disabled={catalogCategories.length === 0 || catalogLoading}
              >
                {catalogCategories.length === 0 ? <option value="">No supplier games</option> : null}
                {catalogCategories.map((category) => (
                  <option key={category.slug} value={category.slug}>
                    {category.name} ({category.slug}) — {category.productCount} products
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void syncSupplierSlug(selectedSlug)}
              disabled={!configured || !selectedSlug || syncingKey !== null}
            >
              <Icon name="refresh" className={syncingKey === `slug:${selectedSlug}` ? "animate-spin" : undefined} />
              {syncingKey === `slug:${selectedSlug}` ? "Syncing…" : "Sync this game"}
            </button>
          </div>
        </header>

        {catalogError ? (
          <div className="rounded border border-warning/40 bg-warning-container p-md font-body text-body-sm text-on-warning-container">
            {catalogError}
          </div>
        ) : catalogLoading && !catalog ? (
          <LoadingCard rows={5} />
        ) : catalogCategories.length === 0 ? (
          <EmptyState
            icon="inventory_2"
            title="No supplier games available"
            description="Check the RechargeGames API key and connection, then refresh."
            action={
              <button type="button" className="btn-secondary btn-sm" onClick={() => void loadCatalog()}>
                <Icon name="refresh" />
                Retry
              </button>
            }
          />
        ) : categoryError ? (
          <ErrorState message={categoryError} onRetry={() => setCategoryReloadTick((tick) => tick + 1)} />
        ) : categoryLoading || !categoryDetail ? (
          <LoadingCard rows={6} />
        ) : selectedCategory ? (
          <div className="flex flex-col gap-md">
            <div className="flex flex-wrap items-center gap-sm">
              <span className="badge badge-violet">{selectedCategory.slug}</span>
              {selectedCategory.kind ? <span className="badge badge-neutral">{selectedCategory.kind}</span> : null}
              <span className="font-body text-body-sm text-secondary-text">
                {selectedCategory.groups.length} group{selectedCategory.groups.length === 1 ? "" : "s"} · {selectedCategory.productCount} product
                {selectedCategory.productCount === 1 ? "" : "s"}
              </span>
              {selectedCategory.inputs.length > 0 ? (
                <span className="font-body text-body-sm text-secondary-text">
                  Inputs:{" "}
                  {selectedCategory.inputs
                    .map((input) => (typeof input.name === "string" ? input.name : Object.keys(input)[0] ?? ""))
                    .filter(Boolean)
                    .join(", ")}
                </span>
              ) : null}
            </div>

            {selectedCategory.groups.length === 0 ? (
              <p className="font-body text-body-sm text-secondary-text">No product groups returned for this supplier game.</p>
            ) : (
              selectedCategory.groups.map((group, groupIndex) => (
                <section key={`${selectedSlug}-${group.slug ?? groupIndex}`} className="rounded border border-border overflow-hidden">
                  <header className="flex flex-wrap items-center justify-between gap-sm bg-elevated-surface px-md py-sm border-b border-border">
                    <h3 className="font-label text-label-md text-primary-text">{groupLabel(group, groupIndex)}</h3>
                    <span className="font-body text-body-sm text-secondary-text">{group.products.length} products</span>
                  </header>
                  {group.products.length === 0 ? (
                    <p className="px-md py-sm font-body text-body-sm text-secondary-text">No products in this group.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Product</th>
                            <th>Product key</th>
                            <th className="text-right">Supplier price</th>
                            <th>Stock</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.products.map((product: SupplierCatalogProduct) => (
                            <tr key={product.productKey}>
                              <td className="font-label text-label-md text-primary-text">
                                {product.name}
                                {product.delivery ? (
                                  <span className="ml-xs font-body text-body-sm text-secondary-text">(input: {product.delivery})</span>
                                ) : null}
                              </td>
                              <td className="font-mono text-mono-sm text-secondary-text break-all">{product.productKey}</td>
                              <td className="text-right font-label text-label-md text-primary-text tabular-nums whitespace-nowrap">
                                {formatSupplierPrice(product.price, catalogCurrency)}
                              </td>
                              <td>
                                <span className={cn("badge", product.outOfStock ? "badge-danger" : "badge-success")}>
                                  {product.outOfStock ? "Out of stock" : "Available"}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              ))
            )}
          </div>
        ) : (
          <p className="font-body text-body-sm text-secondary-text">Select a supplier game to preview its products.</p>
        )}
      </article>
    </div>
  );
}
