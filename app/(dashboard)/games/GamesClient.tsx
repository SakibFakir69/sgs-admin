"use client";

import { memo, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { GameImage } from "@/components/ui/GameImage";
import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Icon, type IconName } from "@/components/ui/Icon";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/Primitives";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, usePageTitle, useSearchParamState } from "@/lib/api";
import { adminApi, rtkErrorMessage, useGetGamesQuery, useSetGameActiveMutation } from "@/lib/redux/api";
import { useAppDispatch } from "@/lib/redux/store";
import type { Game } from "@/lib/types";
import { cn, formatNumber, slugify } from "@/lib/utils";

import { ImportSupplierGameDialog } from "./ImportSupplierGameDialog";

type StatusFilter = "all" | "active" | "inactive";

/** A game is live for customers only when it is both active and published. */
export function isGameLive(game: Pick<Game, "is_active" | "is_published">): boolean {
  return Boolean(game.is_active) && game.is_published !== false;
}

function packageCount(game: Game): number | null {
  const value = game.package_count ?? game.packages_count;
  return typeof value === "number" ? value : null;
}

function sortGames(list: Game[]): Game[] {
  return [...list].sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name));
}

interface GameFormState {
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  isActive: boolean;
  displayOrder: string;
  requiresUid: boolean;
  requiresServerId: boolean;
}

const EMPTY_FORM: GameFormState = {
  name: "",
  slug: "",
  description: "",
  imageUrl: "",
  isActive: true,
  displayOrder: "0",
  requiresUid: true,
  requiresServerId: false,
};

export function GamesClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [importOpen, setImportOpen] = useState(false);
  const pathname = usePathname();
  const { toast } = useToast();
  usePageTitle("Games");
  const statusParam = searchParams.get("status");
  const status: StatusFilter = statusParam === "active" || statusParam === "inactive" ? statusParam : "all";
  const [setGameActive] = useSetGameActiveMutation();
  const dispatch = useAppDispatch();
  const [pendingToggles, setPendingToggles] = useState<Record<string, boolean>>({});

  const { data: gamesData, error: queryError, isFetching: loading, refetch } = useGetGamesQuery(undefined, {
    refetchOnMountOrArgChange: 30,
  });
  const games = gamesData ?? null;
  const error = queryError ? rtkErrorMessage(queryError, "Unable to load games.") : null;
  const [search, setSearch] = useSearchParamState("search");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Game | null>(null);
  const [form, setForm] = useState<GameFormState>(EMPTY_FORM);
  const [slugTouched, setSlugTouched] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Game | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const handler = () => void refetch();
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [refetch]);

  useEffect(() => {
    if (searchParams.get("new") === "1") openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, displayOrder: String(games?.length ?? 0) });
    setSlugTouched(false);
    setFile(null);
    setModalOpen(true);
  }

  const openEdit = useCallback((game: Game) => {
    setEditing(game);
    setForm({
      name: game.name,
      slug: game.slug,
      description: game.description ?? "",
      imageUrl: game.image_url ?? "",
      isActive: game.is_active,
      displayOrder: String(game.display_order ?? 0),
      requiresUid: game.requires_uid,
      requiresServerId: game.requires_server_id,
    });
    setSlugTouched(true);
    setFile(null);
    setModalOpen(true);
  }, []);

  function updateForm<K extends keyof GameFormState>(key: K, value: GameFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim()) {
      toast("Game name is required.", "error");
      return;
    }
    const slug = (form.slug || slugify(form.name)).trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      toast("Slug must be lowercase letters, numbers and single hyphens.", "error");
      return;
    }
    const imageUrl = form.imageUrl.trim();
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
      toast("Image URL must start with http:// or https://.", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug,
        description: form.description.trim() || undefined,
        imageUrl: imageUrl || undefined,
        isActive: form.isActive,
        displayOrder: Math.max(0, Math.trunc(Number(form.displayOrder) || 0)),
        requiresUid: form.requiresUid,
        requiresServerId: form.requiresServerId,
      };

      let gameId: string;
      let activation: { packages_imported?: number; sync_error?: string | null } = {};
      if (editing) {
        const updated = await apiFetch<Game & typeof activation>(`/admin/games/${editing.id}`, {
          method: "PATCH",
          json: payload,
        });
        gameId = updated.id;
        if (form.isActive && !editing.is_active) activation = updated;
      } else {
        const created = await apiFetch<Game>("/admin/games", {
          method: "POST",
          json: payload,
        });
        gameId = created.id;
      }

      if (file) {
        const body = new FormData();
        body.append("image", file);
        await apiFetch(`/admin/games/${gameId}/image`, { method: "POST", body });
      }

      if (activation.sync_error) {
        toast(`Game saved and switched on, but importing its packages failed: ${activation.sync_error}`, "error");
      } else if (activation.packages_imported) {
        toast(
          `Game saved and switched on. ${formatNumber(activation.packages_imported)} package${activation.packages_imported === 1 ? "" : "s"} imported: set prices in Pricing to put it on sale.`,
        );
      } else {
        toast(editing ? "Game updated." : "Game created.");
      }
      // Packages and prices may have changed with the game.
      dispatch(adminApi.util.invalidateTags([{ type: "Package", id: "LIST" }, "Pricing"]));
      setModalOpen(false);
      await refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save game.", "error");
    } finally {
      setSaving(false);
    }
  }

  const setStatus = useCallback(
    (next: StatusFilter) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === "all") params.delete("status");
      else params.set("status", next);
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const toggleActive = useCallback(
    async (game: Game, next: boolean) => {
      setPendingToggles((prev) => ({ ...prev, [game.id]: true }));
      try {
        const result = (await setGameActive({ id: game.id, active: next }).unwrap()) as Game & {
          packages_imported?: number;
          sync_error?: string | null;
        };
        if (!next) {
          toast(`${game.name} deactivated.`);
        } else if (result.sync_error) {
          toast(`${game.name} is now active, but importing its packages failed: ${result.sync_error}`, "error");
        } else if (result.packages_imported) {
          toast(
            `${game.name} is now active. ${formatNumber(result.packages_imported)} package${result.packages_imported === 1 ? "" : "s"} imported: set prices in Pricing to put it on sale.`,
          );
        } else {
          toast(`${game.name} is now active.`);
        }
      } catch (err) {
        toast(rtkErrorMessage(err, "Unable to update game."), "error");
      } finally {
        setPendingToggles((prev) => {
          const copy = { ...prev };
          delete copy[game.id];
          return copy;
        });
      }
    },
    [setGameActive, toast],
  );

  const move = useCallback(async (game: Game, direction: -1 | 1) => {
    if (!games) return;
    const sorted = sortGames(games);
    const index = sorted.findIndex((item) => item.id === game.id);
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    [sorted[index], sorted[target]] = [sorted[target], sorted[index]];
    const items = sorted.map((item, i) => ({ id: item.id, displayOrder: i }));
    setBusyId(game.id);
    try {
      await apiFetch("/admin/games/reorder", { method: "POST", json: { items } });
      await refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to reorder games.", "error");
    } finally {
      setBusyId(null);
    }
  }, [games, refetch, toast]);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/games/${deleteTarget.id}`, { method: "DELETE" });
      toast("Game deleted.");
      setDeleteTarget(null);
      await refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete game.", "error");
    } finally {
      setDeleting(false);
    }
  }

  const counts = useMemo(() => {
    const list = games ?? [];
    const active = list.filter(isGameLive).length;
    return { total: list.length, active, inactive: list.length - active };
  }, [games]);

  const sortedGames = useMemo(() => (games ? sortGames(games) : null), [games]);

  const filtered = useMemo(() => {
    if (!sortedGames) return null;
    const term = search.trim().toLowerCase();
    return sortedGames.filter((game) => {
      const live = isGameLive(game);
      if (status === "active" && !live) return false;
      if (status === "inactive" && live) return false;
      return !term || game.name.toLowerCase().includes(term) || game.slug.toLowerCase().includes(term);
    });
  }, [sortedGames, search, status]);

  // Reordering only makes sense against the full, unfiltered list.
  const canReorder = status === "all" && !search.trim();
  const orderIndex = useMemo(() => {
    const map = new Map<string, number>();
    sortedGames?.forEach((game, index) => map.set(game.id, index));
    return map;
  }, [sortedGames]);

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Games"
        subtitle="Manage the game catalog, ordering, required player fields and game artwork."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void refetch()} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-secondary" onClick={() => setImportOpen(true)}>
              <Icon name="download" />
              Add from RechargeGames
            </button>
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Icon name="add" />
              Add game
            </button>
          </>
        }
      />

      <ImportSupplierGameDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        existingSlugs={new Set((gamesData ?? []).map((g) => g.slug.toLowerCase()))}
        onImported={() => {
          setImportOpen(false);
          void refetch();
        }}
      />

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-md" aria-label="Game counts">
        {(
          [
            { key: "all", label: "Total games", value: counts.total, icon: "sports_esports", tone: "text-voltage-violet", hint: "In the catalog" },
            { key: "active", label: "Active", value: counts.active, icon: "check_circle", tone: "text-acid-lime", hint: "Live on the storefront" },
            { key: "inactive", label: "Inactive", value: counts.inactive, icon: "visibility_off", tone: "text-secondary-text", hint: "Hidden from customers" },
          ] as Array<{ key: StatusFilter; label: string; value: number; icon: IconName; tone: string; hint: string }>
        ).map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setStatus(card.key)}
            aria-pressed={status === card.key}
            className={cn(
              "card card-pad text-left flex flex-col gap-sm transition-colors cursor-pointer hover:border-voltage-violet/60",
              status === card.key && "border-voltage-violet ring-1 ring-voltage-violet/40",
            )}
          >
            <span className="flex items-center justify-between gap-sm">
              <span className="font-label text-label-md text-secondary-text">{card.label}</span>
              <Icon name={card.icon} className={cn("text-title-lg", card.tone)} />
            </span>
            {loading && !games ? (
              <span className="skeleton h-8 w-16" />
            ) : (
              <span className={cn("font-display text-display-sm tabular-nums", card.key === "active" ? "text-acid-lime" : "text-primary-text")}>
                {formatNumber(card.value)}
              </span>
            )}
            <span className="font-body text-body-sm text-secondary-text">{card.hint}</span>
          </button>
        ))}
      </section>

      <div className="card card-pad flex flex-col md:flex-row md:items-center gap-sm">
        <div role="tablist" aria-label="Filter games by status" className="flex items-center gap-xs rounded border border-border bg-midnight-ink p-1 self-start">
          {(["all", "active", "inactive"] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={status === key}
              onClick={() => setStatus(key)}
              className={cn(
                "px-md py-xs rounded font-label text-label-md capitalize transition-colors cursor-pointer whitespace-nowrap",
                status === key ? "bg-voltage-violet text-white" : "text-secondary-text hover:text-primary-text",
              )}
            >
              {key} <span className="tabular-nums opacity-80">({key === "all" ? counts.total : key === "active" ? counts.active : counts.inactive})</span>
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search games by name or slug…"
            className="input pl-9"
            aria-label="Search games"
          />
        </div>
      </div>

      {loading && !games ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-md">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card overflow-hidden">
              <div className="skeleton h-36 rounded-none" />
              <div className="p-md flex flex-col gap-sm">
                <div className="skeleton h-5 w-2/3" />
                <div className="skeleton h-3 w-1/3" />
                <div className="skeleton h-8 w-full mt-sm" />
              </div>
            </div>
          ))}
        </div>
      ) : error && !games ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : !filtered || filtered.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            icon="sports_esports"
            title={
              search
                ? "No games match your search"
                : status === "active"
                  ? "No active games"
                  : status === "inactive"
                    ? "No inactive games"
                    : "No games yet"
            }
            description={
              status !== "all" && !search
                ? "Switch the filter to see other games."
                : "Add your first game to start creating packages."
            }
            action={
              status !== "all" || search ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setSearch("");
                    setStatus("all");
                  }}
                >
                  Show all games
                </button>
              ) : (
                <button type="button" className="btn-primary" onClick={openCreate}>
                  <Icon name="add" />
                  Add game
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          {!canReorder ? (
            <p className="font-body text-body-sm text-secondary-text -mt-sm">
              Clear the search and status filter to change the display order.
            </p>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-md">
            {filtered.map((game) => {
              const index = orderIndex.get(game.id) ?? 0;
              return (
                <GameCard
                  key={game.id}
                  game={game}
                  toggling={Boolean(pendingToggles[game.id])}
                  busy={busyId === game.id}
                  canMoveUp={canReorder && index > 0}
                  canMoveDown={canReorder && index < (sortedGames?.length ?? 0) - 1}
                  showReorder={canReorder}
                  onToggle={toggleActive}
                  onEdit={openEdit}
                  onMove={move}
                  onDelete={setDeleteTarget}
                />
              );
            })}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => (saving ? undefined : setModalOpen(false))}
        title={editing ? "Edit game" : "Add game"}
        description={editing ? `Update ${editing.name}` : "Create a new game for the storefront catalog."}
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="game-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create game"}
            </button>
          </>
        }
      >
        <form id="game-form" className="flex flex-col gap-md" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="game-name">Name</label>
              <input
                id="game-name"
                className="input"
                value={form.name}
                onChange={(event) => {
                  const value = event.target.value;
                  updateForm("name", value);
                  if (!slugTouched) updateForm("slug", slugify(value));
                }}
                placeholder="e.g. Mobile Legends"
                maxLength={100}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="game-slug">Slug</label>
              <input
                id="game-slug"
                className="input font-mono"
                value={form.slug}
                onChange={(event) => {
                  setSlugTouched(true);
                  updateForm("slug", event.target.value);
                }}
                placeholder="mobile-legends"
                maxLength={100}
                required
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="game-description">Description</label>
            <textarea
              id="game-description"
              className="textarea"
              value={form.description}
              onChange={(event) => updateForm("description", event.target.value)}
              maxLength={2000}
              placeholder="Short description shown on the storefront"
            />
          </div>

          <div>
            <label className="field-label" htmlFor="game-image-url">Image URL</label>
            <input
              id="game-image-url"
              className="input"
              value={form.imageUrl}
              onChange={(event) => updateForm("imageUrl", event.target.value)}
              placeholder="https://…"
              maxLength={2048}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="game-image-file">Or upload an image (jpg, png, webp, gif · max 5MB)</label>
            <input
              id="game-image-file"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="input"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            {file ? <p className="mt-xs font-body text-body-sm text-secondary-text">Selected: {file.name}</p> : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="game-order">Display order</label>
              <input
                id="game-order"
                type="number"
                min={0}
                className="input"
                value={form.displayOrder}
                onChange={(event) => updateForm("displayOrder", event.target.value)}
              />
            </div>
            <div className="flex flex-col justify-end gap-sm">
              <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => updateForm("isActive", event.target.checked)}
                  className="accent-voltage-violet"
                />
                Active (visible in storefront)
              </label>
              <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.requiresUid}
                  onChange={(event) => updateForm("requiresUid", event.target.checked)}
                  className="accent-voltage-violet"
                />
                Requires player UID
              </label>
              <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.requiresServerId}
                  onChange={(event) => updateForm("requiresServerId", event.target.checked)}
                  className="accent-voltage-violet"
                />
                Requires server ID
              </label>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete game?"
        message={`“${deleteTarget?.name ?? ""}” will be permanently removed. Games with packages may fail to delete until packages are removed.`}
        confirmLabel="Delete game"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

const GameCard = memo(function GameCard({
  game,
  toggling,
  busy,
  canMoveUp,
  canMoveDown,
  showReorder,
  onToggle,
  onEdit,
  onMove,
  onDelete,
}: {
  game: Game;
  toggling: boolean;
  busy: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  showReorder: boolean;
  onToggle: (game: Game, next: boolean) => void;
  onEdit: (game: Game) => void;
  onMove: (game: Game, direction: -1 | 1) => void;
  onDelete: (game: Game) => void;
}) {
  const live = isGameLive(game);
  const pkgCount = packageCount(game);
  const unpublished = game.is_active && game.is_published === false;
  return (
    <article className={cn("card overflow-hidden flex flex-col transition-opacity", !live && "opacity-90")}>
      <div className="relative">
        <GameImage
          src={game.image_url}
          name={game.name}
          className={cn("h-36 w-full border-0 border-b", !live && "grayscale-[60%]")}
          rounded="rounded-none"
          textClass="text-display-sm"
        />
        <span className={cn("absolute top-sm left-sm badge shadow", live ? "badge-success" : "badge-neutral")}>
          {live ? "Active" : "Inactive"}
        </span>
      </div>
      <div className="p-md flex flex-col gap-sm flex-1">
        <div className="flex items-start justify-between gap-sm">
          <div className="min-w-0">
            <h2 className="font-title text-title-lg text-primary-text truncate" title={game.name}>
              {game.name}
            </h2>
            <p className="font-mono text-mono-sm text-secondary-text truncate">{game.slug}</p>
          </div>
          <Switch
            checked={live}
            disabled={toggling}
            onChange={(next) => onToggle(game, next)}
            label={live ? `Deactivate ${game.name}` : `Activate ${game.name}`}
          />
        </div>
        <div className="flex flex-wrap gap-xs">
          {pkgCount !== null ? (
            <span className="badge-neutral" title="Bangladesh, global and allowed-region packages">
              {formatNumber(pkgCount)} package{pkgCount === 1 ? "" : "s"}
            </span>
          ) : null}
          {typeof game.live_package_count === "number" ? (
            <span
              className={live && game.live_package_count > 0 ? "badge-success" : "badge-warning"}
              title="Switched on, in stock and priced: what customers can buy"
            >
              {formatNumber(game.live_package_count)} on sale
            </span>
          ) : null}
          {game.requires_account ? (
            <span className="badge-info">Subscription · account login</span>
          ) : !game.requires_uid && game.supplier_game_slug ? (
            <span className="badge-info">Gift card · code</span>
          ) : null}
          {game.requires_uid ? <span className="badge-violet">UID required</span> : null}
          {game.requires_server_id ? <span className="badge-info">Server ID required</span> : null}
          {unpublished ? <span className="badge-warning">Unpublished</span> : null}
        </div>
        {game.description ? (
          <p className="font-body text-body-sm text-secondary-text line-clamp-2">{game.description}</p>
        ) : null}
        <div className="mt-auto pt-sm border-t border-border flex flex-wrap items-center gap-xs">
          <button type="button" className="btn-secondary btn-sm" onClick={() => onEdit(game)}>
            <Icon name="edit" />
            Edit
          </button>
          {live ? (
            <Link href={`/pricing?game=${encodeURIComponent(game.id)}`} className="btn-ghost btn-sm">
              <Icon name="tune" />
              Pricing
            </Link>
          ) : null}
          <div className="ml-auto flex items-center gap-1">
            {showReorder ? (
              <>
                <button
                  type="button"
                  className="btn-icon w-8 h-8"
                  onClick={() => onMove(game, -1)}
                  disabled={!canMoveUp || busy}
                  aria-label={`Move ${game.name} up`}
                >
                  <Icon name="arrow_upward" />
                </button>
                <button
                  type="button"
                  className="btn-icon w-8 h-8"
                  onClick={() => onMove(game, 1)}
                  disabled={!canMoveDown || busy}
                  aria-label={`Move ${game.name} down`}
                >
                  <Icon name="arrow_downward" />
                </button>
              </>
            ) : null}
            <button
              type="button"
              className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
              onClick={() => onDelete(game)}
              aria-label={`Delete ${game.name}`}
            >
              <Icon name="delete" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
});
