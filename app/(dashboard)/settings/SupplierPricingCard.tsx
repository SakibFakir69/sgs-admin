"use client";

import { useState, type FormEvent } from "react";

import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";
import { rtkErrorMessage, useGetUsdtRateQuery, useUpdateUsdtRateMutation } from "@/lib/redux/api";
import { cn, formatBDT, formatDateTime } from "@/lib/utils";

/** Global USDT → BDT rate used to convert RechargeGames costs into taka. */
export function SupplierPricingCard() {
  const { toast } = useToast();
  const { data, error, isLoading, refetch } = useGetUsdtRateQuery();
  const [saveRate, { isLoading: saving }] = useUpdateUsdtRateMutation();
  const [draft, setDraft] = useState<string | null>(null);

  const saved = data?.usdtRate ?? null;
  const value = draft ?? (saved === null ? "" : String(saved));
  const parsed = Number(value);
  const valid = value.trim() !== "" && Number.isFinite(parsed) && parsed > 0 && parsed <= 1000;
  const dirty = valid && parsed !== saved;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!valid) {
      toast("Enter a rate greater than 0 and at most 1000.", "error");
      return;
    }
    try {
      const result = await saveRate(parsed).unwrap();
      setDraft(null);
      const off = result.switchedOffBelowCost ?? 0;
      toast(
        off > 0
          ? `Rate saved. ${off} package${off === 1 ? " now costs" : "s now cost"} more than its selling price and ${off === 1 ? "was" : "were"} switched off: raise the price in Pricing to sell again.`
          : "Rate saved. Costs and profits are updated; selling prices did not change.",
        off > 0 ? "error" : undefined,
      );
    } catch (err) {
      toast(rtkErrorMessage(err, "Unable to save the USDT rate."), "error");
    }
  }

  return (
    <form id="supplier-pricing" onSubmit={handleSubmit} className="card card-pad flex flex-col gap-md scroll-mt-24">
      <div className="flex items-start justify-between gap-sm">
        <div>
          <h2 className="section-title">Supplier pricing</h2>
          <p className="section-subtitle">
            RechargeGames charges in USDT. This single rate converts those costs to taka (cost × rate), which is used to show
            the profit on every package. Selling prices are entered by hand and never change with the rate.
          </p>
        </div>
        {saved === null && !isLoading ? <span className="badge-danger shrink-0">Not set</span> : null}
      </div>

      {error && !data ? (
        <div className="flex flex-wrap items-center gap-sm rounded border border-danger/40 bg-danger-container p-sm font-body text-body-sm text-on-danger-container">
          {rtkErrorMessage(error, "Unable to load the USDT rate.")}
          <button type="button" className="btn-secondary btn-sm" onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-[240px_minmax(0,1fr)] gap-md items-start">
        <div>
          <label className="field-label" htmlFor="settings-usdt-rate">
            USDT → BDT rate
          </label>
          {isLoading ? (
            <div className="skeleton h-10 w-full" />
          ) : (
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none">৳</span>
              <input
                id="settings-usdt-rate"
                className={cn("input pl-7 tabular-nums", value.trim() !== "" && !valid && "border-danger")}
                type="number"
                inputMode="decimal"
                min="0.0001"
                max="1000"
                step="0.0001"
                placeholder="e.g. 124.5"
                value={value}
                onChange={(event) => setDraft(event.target.value)}
                aria-invalid={value.trim() !== "" && !valid}
                aria-describedby="settings-usdt-rate-hint"
              />
            </div>
          )}
          <p id="settings-usdt-rate-hint" className="mt-xs font-body text-body-sm text-secondary-text">
            Taka per 1 USDT. Must be above 0 and at most 1000.
          </p>
        </div>
        <div className="rounded border border-border bg-midnight-ink p-sm font-body text-body-sm text-secondary-text">
          {valid ? (
            <p className="tabular-nums">
              1 USDT = <span className="text-primary-text font-label text-label-md">{formatBDT(parsed, { decimals: 2 })}</span> · 10 USDT ={" "}
              <span className="text-primary-text font-label text-label-md">{formatBDT(parsed * 10, { decimals: 2 })}</span>
            </p>
          ) : (
            <p>Enter a rate to see a conversion example.</p>
          )}
          <p className="mt-xs">
            Saving recalculates every automatic price. Manual prices are not changed.
            {data?.updatedAt ? ` Last updated ${formatDateTime(data.updatedAt)}.` : ""}
          </p>
        </div>
      </div>

      <div className="flex justify-end gap-sm">
        {draft !== null ? (
          <button type="button" className="btn-ghost" onClick={() => setDraft(null)} disabled={saving}>
            Reset
          </button>
        ) : null}
        <button type="submit" className="btn-primary" disabled={!dirty || saving}>
          <Icon name="check" />
          {saving ? "Saving…" : "Save rate"}
        </button>
      </div>
    </form>
  );
}
