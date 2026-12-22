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
  defaultOn: boolean;
  enabled: boolean;
  localPackages: number;
  activePackages: number;
  livePackages: number;
  onSupplier: boolean;
}

interface SupplierRegionsResponse {
  rules: { extra: string[]; disabled: string[] };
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
 * Every region of a game with an on/off switch. Bangladesh and global start
 * on, other countries start off; the admin decides for each game. A region
 * that is off is hidden from customers, the order form and the counts.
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
      setError(err instanceof Error ? err.message : "Unable to load regions.");
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggle(region: SupplierRegion, enabled: boolean) {
    setSaving(region.region);
    try {
      const result = await apiFetch<SupplierRegionsResponse>(`/admin/pricing/games/${gameId}/regions`, {
        method: "PUT",
        json: { region: region.region, enabled },
      });
      setData(result);
      toast(
        enabled
          ? `${region.label} is on for ${gameName}. New packages start switched off: turn them on and set prices below.`
          : `${region.label} is off for ${gameName}. Its packages are hidden from customers.`,
      );
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save the region.", "error");
    } finally {
      setSaving(null);
    }
  }

  const regions = data?.regions ?? [];
  const onCount = regions.filter((r) => r.enabled).length;
  const nothingOn = Boolean(data) && regions.length > 0 && onCount === 0;

  return (
    <section className="card card-pad flex flex-col gap-md">
      <header className="flex flex-wrap items-start justify-between gap-sm">
        <div>
          <h3 className="section-title">Regions</h3>
          <p className="section-subtitle">
            Choose which regions of {gameName} customers can buy. Bangladesh and global start on, other countries
            start off.
          </p>
        </div>
        <button type="button" className="btn-ghost btn-sm" onClick={() => void load()} disabled={loading}>
          <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
          Reload
        </button>
      </header>

      {nothingOn ? (
        <p className="rounded border border-warning/40 bg-warning-container p-sm font-body text-body-sm text-on-warning-container">
          Every region of {gameName} is off, so customers see no packages. Switch on the region your customers&apos;
          accounts are on.
        </p>
      ) : null}

      {error ? (
        <p className="font-body text-body-sm text-danger">{error}</p>
      ) : data?.supplierError ? (
        <p className="font-body text-body-sm text-warning">{data.supplierError}</p>
      ) : null}

      {loading && !data ? (
        <p className="font-body text-body-sm text-secondary-text">Loading regions…</p>
      ) : regions.length === 0 && !error ? (
        <p className="font-body text-body-sm text-secondary-text">This game has no regions yet. Sync prices first.</p>
      ) : regions.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border rounded border border-border">
          {regions.map((region) => {
            const switchable = Boolean(region.region);
            return (
              <li key={region.region || region.label} className="flex flex-wrap items-center gap-md px-md py-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-label text-label-md text-primary-text">
                    {region.label}{" "}
                    <span className="font-body text-body-sm text-secondary-text">· {KIND_LABEL[region.kind]}</span>
                  </p>
                  <p className="font-body text-body-sm text-secondary-text">
                    {region.onSupplier
                      ? `${formatNumber(region.products)} on supplier${
                          region.outOfStock ? ` (${formatNumber(region.outOfStock)} out of stock)` : ""
                        } · `
                      : "Not on supplier · "}
                    {formatNumber(region.localPackages)} in shop · {formatNumber(region.livePackages)} on sale
                  </p>
                </div>
                <span className={cn("badge", region.enabled ? "badge-success" : "badge-neutral")}>
                  {region.enabled ? "On" : "Off"}
                </span>
                {switchable ? (
                  <label className="flex items-center gap-sm font-body text-body-sm text-secondary-text w-[110px] justify-end">
                    <Switch
                      checked={region.enabled}
                      onChange={(next) => void toggle(region, next)}
                      disabled={saving !== null}
                      label={`${region.enabled ? "Turn off" : "Turn on"} ${region.label} for ${gameName}`}
                      size="sm"
                    />
                    {saving === region.region ? "Saving…" : region.enabled ? "On" : "Off"}
                  </label>
                ) : (
                  <span className="font-body text-body-sm text-secondary-text w-[110px] text-right">Always on</span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
