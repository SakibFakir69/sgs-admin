"use client";

import { useEffect, useMemo, useState } from "react";

import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { apiFetch } from "@/lib/api";
import { formatNumber } from "@/lib/utils";

/** Top-ups are listed by default; gift cards and anything else on request. */
function kindOf(kind: string | undefined): "topup" | "giftcard" | "other" {
  const k = (kind ?? "topup").toLowerCase();
  if (k === "topup") return "topup";
  if (k === "giftcard") return "giftcard";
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

interface ImportResult {
  game: { id: string; name: string } | null;
}

/**
 * Adds a new game straight from the RechargeGames list. The game comes in
 * switched off, linked, with its packages imported switched off and unpriced.
 */
export function ImportSupplierGameDialog({
  open,
  onClose,
  existingSlugs,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  /** Slugs of the shop's own games, which a new game cannot reuse. */
  existingSlugs: Set<string>;
  onImported: (gameId: string | null) => void;
}) {
  const { toast } = useToast();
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
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Unable to load RechargeGames games.");
      });
    return () => {
      cancelled = true;
    };
  }, [open, games]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (games ?? []).filter(
      (g) =>
        (showGiftCards || kindOf(g.kind) === "topup") &&
        (!term || g.name.toLowerCase().includes(term) || g.slug.includes(term)),
    );
  }, [games, search, showGiftCards]);

  async function add(game: SupplierGame) {
    setSaving(game.slug);
    try {
      const result = await apiFetch<ImportResult>("/admin/pricing/supplier-games/import", {
        method: "POST",
        json: { slug: game.slug },
      });
      toast(`${game.name} added, switched off. Add an image and turn it on: its packages come in then.`);
      setGames(null);
      onImported(result.game?.id ?? null);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to add the game.", "error");
    } finally {
      setSaving(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a game from RechargeGames"
      description="The game is added switched off. When you turn it on, its Bangladesh and global packages come in, switched off and with no price. Gift cards need no player ID: the customer gets the code on their order. Subscriptions ask the customer for their account login at checkout."
      size="lg"
    >
      <div className="flex flex-col gap-sm">
        <div className="flex flex-wrap items-center gap-sm">
          <input
            className="input flex-1 min-w-[200px]"
            placeholder="Search games, e.g. pubg"
            aria-label="Search RechargeGames games"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus
          />
          <label className="flex items-center gap-xs font-body text-body-sm text-secondary-text">
            <input type="checkbox" checked={showGiftCards} onChange={(e) => setShowGiftCards(e.target.checked)} />
            Show gift cards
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
              const added = g.linkedTo;
              const slugTaken = !added && existingSlugs.has(g.slug);
              return (
                <li key={g.slug} className="flex flex-wrap items-center gap-sm px-md py-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-label text-label-md text-primary-text">
                      {g.name} <span className="font-mono text-mono-sm text-secondary-text">{g.slug}</span>{" "}
                        {kindOf(g.kind) === "giftcard" ? <span className="badge-info">Gift card</span> : kindOf(g.kind) === "other" ? <span className="badge-neutral">{g.kind}</span> : null}
                    </p>
                    <p className="font-body text-body-sm text-secondary-text truncate">
                      {g.products !== null ? `${formatNumber(g.products)} packs` : "Packs: —"}
                      {g.regions.length ? ` · ${g.regions.join(", ")}` : ""}
                      {slugTaken ? " · a shop game uses this slug: link it from Pricing" : ""}
                    </p>
                  </div>
                  {added ? (
                    <span className="badge-success" title={`Added as ${added.name}`}>
                      Added · {added.name}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      onClick={() => void add(g)}
                      disabled={saving !== null || slugTaken}
                    >
                      {saving === g.slug ? "Adding…" : "Add"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
