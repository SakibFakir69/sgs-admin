"use client";

import { useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/ui/Icon";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { apiFetch } from "@/lib/api";
import type { SyncSummary } from "@/lib/types";
import { cn, formatNumber } from "@/lib/utils";

/** Top-ups and subscriptions are listed by default; gift cards and the rest on request. */
function kindOf(kind: string | undefined): "topup" | "subscription" | "other" {
  const k = (kind ?? "topup").toLowerCase();
  if (k === "topup" || k === "top-up" || k === "top_up") return "topup";
  if (k.includes("subscri") || k.includes("membership") || k.includes("pass")) return "subscription";
  return "other";
}

interface SupplierGame {
  slug: string;
  name: string;
  kind: string;
  products: number | null;
  regions: string[];
  linkedTo: { id: string; name: string } | null;
}

interface LinkResult {
  sync: SyncSummary | null;
  syncError: string | null;
}

/**
 * Which RechargeGames game feeds this shop game. A game with no link gets
 * no packages from the supplier, so this is the first thing to set.
 */
export function SupplierGameCard({
  gameId,
  gameName,
  linkedSlug,
  supplierReady,
  onChanged,
}: {
  gameId: string;
  gameName: string;
  linkedSlug: string | null;
  supplierReady: boolean;
  onChanged: () => void;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [games, setGames] = useState<SupplierGame[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [showGiftCards, setShowGiftCards] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    if (!open || games) return;
    let cancelled = false;
    apiFetch<{ data: SupplierGame[] }>("/admin/pricing/supplier-games")
      .then((res) => {
        if (!cancelled) setGames(res.data ?? []);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Unable to load supplier games.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, games]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (games ?? []).filter(
      (g) =>
        (showGiftCards || kindOf(g.kind) !== "other") &&
        (!term || g.name.toLowerCase().includes(term) || g.slug.includes(term)),
    );
  }, [games, search, showGiftCards]);

  const current = games?.find((g) => g.slug === linkedSlug) ?? null;

  async function link(slug: string | null) {
    setSaving(slug ?? "__unlink");
    try {
      const result = await apiFetch<LinkResult>(`/admin/pricing/games/${gameId}/supplier-game`, {
        method: "PUT",
        json: { slug },
      });
      if (!slug) {
        toast(`${gameName} is no longer linked to RechargeGames.`);
      } else if (result.syncError) {
        toast(`Linked to ${slug}, but the sync failed: ${result.syncError}`, "error");
      } else {
        const created = result.sync?.packagesCreated ?? 0;
        toast(
          `Linked to ${slug}. ${formatNumber(created)} new package${created === 1 ? "" : "s"} imported, switched off: turn them on and set prices below.`,
        );
      }
      setGames(null);
      setOpen(false);
      onChanged();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to link the supplier game.", "error");
    } finally {
      setSaving(null);
    }
  }

  return (
    <section className="card card-pad flex flex-col gap-sm">
      <header className="flex flex-wrap items-start justify-between gap-sm">
        <div className="min-w-0">
          <h3 className="section-title">Supplier game</h3>
          <p className="section-subtitle">
            The RechargeGames game whose packages {gameName} sells. Orders are sent to this game.
          </p>
        </div>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => setOpen(true)}
          disabled={!supplierReady}
          title={supplierReady ? undefined : "The RechargeGames API key is not configured on the server."}
        >
          <Icon name="edit" />
          {linkedSlug ? "Change" : "Link a supplier game"}
        </button>
      </header>
      {linkedSlug ? (
        <p className="font-body text-body-md text-primary-text">
          Linked to <span className="font-mono">{linkedSlug}</span>
          {current ? ` · ${current.name}` : ""}
        </p>
      ) : (
        <p className="rounded border border-warning/40 bg-warning-container p-sm font-body text-body-sm text-on-warning-container">
          {gameName} is not linked to a RechargeGames game, so it gets no packages from the supplier and its orders
          cannot be sent. Link it to sell it.
        </p>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Supplier game for ${gameName}`}
        description="Pick the RechargeGames game. Its packages are imported right away, switched off."
        size="lg"
        footer={
          linkedSlug ? (
            <button
              type="button"
              className="btn-ghost btn-sm text-danger"
              onClick={() => void link(null)}
              disabled={saving !== null}
            >
              {saving === "__unlink" ? "Unlinking…" : "Unlink"}
            </button>
          ) : null
        }
      >
        <div className="flex flex-col gap-sm">
          <div className="flex flex-wrap items-center gap-sm">
            <input
              className="input flex-1 min-w-[200px]"
              placeholder="Search games, e.g. mobile legends"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoFocus
            />
            <label className="flex items-center gap-xs font-body text-body-sm text-secondary-text">
              <input type="checkbox" checked={showGiftCards} onChange={(e) => setShowGiftCards(e.target.checked)} />
              Show gift cards and others
            </label>
          </div>
          {loadError ? (
            <p className="font-body text-body-sm text-danger">{loadError}</p>
          ) : !games ? (
            <p className="font-body text-body-sm text-secondary-text">Loading RechargeGames games…</p>
          ) : filtered.length === 0 ? (
            <p className="font-body text-body-sm text-secondary-text">No game matches “{search}”.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded border border-border max-h-[55vh] overflow-y-auto">
              {filtered.map((g) => {
                const isCurrent = g.slug === linkedSlug;
                const takenElsewhere = g.linkedTo && g.linkedTo.id !== gameId;
                return (
                  <li key={g.slug} className={cn("flex flex-wrap items-center gap-sm px-md py-sm", isCurrent && "bg-surface")}>
                    <div className="min-w-0 flex-1">
                      <p className="font-label text-label-md text-primary-text">
                        {g.name} <span className="font-mono text-mono-sm text-secondary-text">{g.slug}</span>{" "}
                        {kindOf(g.kind) === "subscription" ? <span className="badge-info">Subscription</span> : kindOf(g.kind) === "other" ? <span className="badge-neutral">{g.kind}</span> : null}
                      </p>
                      <p className="font-body text-body-sm text-secondary-text truncate">
                        {g.products !== null ? `${formatNumber(g.products)} packs` : "Packs: —"}
                        {g.regions.length ? ` · ${g.regions.join(", ")}` : ""}
                        {takenElsewhere ? ` · linked to ${g.linkedTo!.name}` : ""}
                      </p>
                    </div>
                    {isCurrent ? (
                      <span className="badge-success">Linked</span>
                    ) : (
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        onClick={() => void link(g.slug)}
                        disabled={saving !== null || Boolean(takenElsewhere)}
                        title={takenElsewhere ? `Already linked to ${g.linkedTo!.name}` : undefined}
                      >
                        {saving === g.slug ? "Linking…" : "Link"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </Modal>
    </section>
  );
}
