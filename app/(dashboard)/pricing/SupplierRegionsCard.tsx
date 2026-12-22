"use client";

import { useCallback, useEffect, useState } from "react";

import { Icon } from "@/components/ui/Icon";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { apiFetch } from "@/lib/api";
import { cn, formatNumber } from "@/lib/utils";

interface SupplierRegion {
  region: string;
  label: string;
  products: number;
  outOfStock: number;
  kind: "bd" | "global" | "foreign" | "unknown";
  sold: boolean;
  allowedByAdmin: boolean;
  localPackages: number;
  activePackages: number;
}

interface SupplierRegionsResponse {
  extraRegions: string[];
  regions: SupplierRegion[];
  supplierError: string | null;
}

const KIND_LABEL: Record<SupplierRegion["kind"], string> = {
  bd: "Bangladesh",
  global: "Global",
  foreign: "Other country",
  unknown: "No region",
};

/**
 * Shows which supplier regions a game is sold in. Bangladesh and global are
 * always sold; another region can be switched on for this game when the
 * supplier has no Bangladesh or global listing for it.
 */
export function SupplierRegionsCard({
  gameId,
  gameName,
  onChanged,
}: {
  gameId: string;
  gameName: string;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [data, setData] = useState<SupplierRegionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await apiFetch<SupplierRegionsResponse>(`/admin/pricing/games/${gameId}/regions`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load supplier regions.");
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(region: SupplierRegion, next: boolean) {
    if (!data) return;
    const extra = new Set(data.extraRegions);
    if (next) extra.add(region.region);
    else extra.delete(region.region);
    setSaving(region.region);
    try {
      const result = await apiFetch<SupplierRegionsResponse>(`/admin/pricing/games/${gameId}/regions`, {
        method: "PUT",
        json: { regions: [...extra] },
      });
      setData(result);
      toast(
        next
          ? `${region.label} packages are imported for ${gameName}. Switch them on and set prices below.`
          : `${region.label} packages are no longer sold for ${gameName}.`,
      );
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save regions.", "error");
    } finally {
      setSaving(null);
    }
  }

  const regions = data?.regions ?? [];
  const soldCount = regions.filter((r) => r.sold).length;
  const nothingSold = Boolean(data) && regions.length > 0 && soldCount === 0;

  return (
    <section className="card card-pad flex flex-col gap-md">
      <header className="flex flex-wrap items-start justify-between gap-sm">
        <div>
          <h3 className="section-title">Supplier regions</h3>
          <p className="section-subtitle">
            Bangladesh and global packages are always sold. If {gameName} has neither, switch on the region your
            customers&apos; accounts are on.
          </p>
        </div>
        <button type="button" className="btn-ghost btn-sm" onClick={() => void load()} disabled={loading}>
          <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
          Reload
        </button>
      </header>

      {nothingSold ? (
        <p className="rounded border border-warning/40 bg-warning-container p-sm font-body text-body-sm text-on-warning-container">
          RechargeGames has no Bangladesh or global packages for {gameName}, so none are shown to customers. Switch on
          one region below to sell it.
        </p>
      ) : null}

      {error ? (
        <p className="font-body text-body-sm text-danger">{error}</p>
      ) : data?.supplierError ? (
        <p className="font-body text-body-sm text-warning">{data.supplierError}</p>
      ) : null}

      {loading && !data ? (
        <p className="font-body text-body-sm text-secondary-text">Loading regions…</p>
      ) : regions.length === 0 && !data?.supplierError && !error ? (
        <p className="font-body text-body-sm text-secondary-text">The supplier lists no regions for this game.</p>
      ) : regions.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border rounded border border-border">
          {regions.map((region) => {
            const locked = region.kind !== "foreign" || !region.region;
            return (
              <li key={region.region || region.label} className="flex flex-wrap items-center gap-md px-md py-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-label text-label-md text-primary-text">{region.label}</p>
                  <p className="font-body text-body-sm text-secondary-text">
                    {KIND_LABEL[region.kind]} · {formatNumber(region.products)} on supplier
                    {region.outOfStock ? ` (${formatNumber(region.outOfStock)} out of stock)` : ""} ·{" "}
                    {formatNumber(region.activePackages)} of {formatNumber(region.localPackages)} switched on here
                  </p>
                </div>
                <span className={cn("badge", region.sold ? "badge-success" : "badge-neutral")}>
                  {region.sold ? "Sold" : "Hidden"}
                </span>
                {locked ? (
                  <span className="font-body text-body-sm text-secondary-text w-[120px] text-right">
                    {region.kind === "foreign" ? "—" : "Always sold"}
                  </span>
                ) : (
                  <label className="flex items-center gap-sm font-body text-body-sm text-secondary-text w-[120px] justify-end">
                    <Switch
                      checked={region.allowedByAdmin}
                      onChange={(next) => void toggle(region, next)}
                      disabled={saving !== null}
                      label={`Sell ${region.label} packages`}
                      size="sm"
                    />
                    {saving === region.region ? "Saving…" : "Sell"}
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
