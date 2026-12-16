/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";

import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, LoadingCard, PageHeader } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, usePageTitle, useSearchParamState } from "@/lib/api";
import type { Game } from "@/lib/types";
import { cn, slugify } from "@/lib/utils";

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
  const { toast } = useToast();
  usePageTitle("Games");

  const [games, setGames] = useState<Game[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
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

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<Game[]>("/admin/games");
      setGames(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load games.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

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

  function openEdit(game: Game) {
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
  }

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
      if (editing) {
        const updated = await apiFetch<Game>(`/admin/games/${editing.id}`, {
          method: "PATCH",
          json: payload,
        });
        gameId = updated.id;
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

      toast(editing ? "Game updated." : "Game created.");
      setModalOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save game.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(game: Game) {
    setBusyId(game.id);
    try {
      await apiFetch(`/admin/games/${game.id}/${game.is_active ? "deactivate" : "activate"}`, {
        method: "POST",
        json: {},
      });
      toast(game.is_active ? "Game deactivated." : "Game activated.");
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to update game.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function move(game: Game, direction: -1 | 1) {
    if (!games) return;
    const sorted = [...games].sort(
      (a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name),
    );
    const index = sorted.findIndex((item) => item.id === game.id);
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    [sorted[index], sorted[target]] = [sorted[target], sorted[index]];
    const items = sorted.map((item, i) => ({ id: item.id, displayOrder: i }));
    setBusyId(game.id);
    try {
      await apiFetch("/admin/games/reorder", { method: "POST", json: { items } });
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to reorder games.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/games/${deleteTarget.id}`, { method: "DELETE" });
      toast("Game deleted.");
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete game.", "error");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    if (!games) return null;
    const term = search.trim().toLowerCase();
    return [...games]
      .sort((a, b) => a.display_order - b.display_order || a.name.localeCompare(b.name))
      .filter(
        (game) =>
          !term ||
          game.name.toLowerCase().includes(term) ||
          game.slug.toLowerCase().includes(term),
      );
  }, [games, search]);

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Games"
        subtitle="Manage the game catalog, ordering, required player fields and game artwork."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Icon name="add" />
              Add game
            </button>
          </>
        }
      />

      <div className="card card-pad">
        <div className="relative">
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-md">
          {Array.from({ length: 3 }).map((_, i) => (
            <LoadingCard key={i} rows={3} />
          ))}
        </div>
      ) : error && !games ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : !filtered || filtered.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            icon="sports_esports"
            title={search ? "No games match your search" : "No games yet"}
            description="Add your first game to start creating packages."
            action={
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Icon name="add" />
                Add game
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-md">
          {filtered.map((game, index) => (
            <article key={game.id} className="card overflow-hidden flex flex-col">
              <div className="h-36 bg-midnight-ink border-b border-border flex items-center justify-center overflow-hidden">
                {game.image_url ? (
                  <img src={game.image_url} alt={game.name} className="w-full h-full object-cover" />
                ) : (
                  <Icon name="sports_esports" className="text-[44px] text-muted-text" />
                )}
              </div>
              <div className="p-md flex flex-col gap-sm flex-1">
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <h2 className="font-title text-title-lg text-primary-text truncate">{game.name}</h2>
                    <p className="font-mono text-mono-sm text-secondary-text truncate">{game.slug}</p>
                  </div>
                  <span className={cn("badge", game.is_active ? "badge-success" : "badge-neutral")}>
                    {game.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
                {game.description ? (
                  <p className="font-body text-body-sm text-secondary-text line-clamp-2">{game.description}</p>
                ) : null}
                <div className="flex flex-wrap gap-xs">
                  {game.requires_uid ? <span className="badge-violet">UID required</span> : null}
                  {game.requires_server_id ? <span className="badge-info">Server ID required</span> : null}
                  <span className="badge-neutral">Order #{game.display_order}</span>
                </div>
                <div className="mt-auto pt-sm border-t border-border flex flex-wrap items-center gap-xs">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => openEdit(game)}
                  >
                    <Icon name="edit" />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => void toggleActive(game)}
                    disabled={busyId === game.id}
                  >
                    <Icon name={game.is_active ? "visibility_off" : "visibility"} />
                    {game.is_active ? "Deactivate" : "Activate"}
                  </button>
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      className="btn-icon w-8 h-8"
                      onClick={() => void move(game, -1)}
                      disabled={index === 0 || busyId === game.id}
                      aria-label={`Move ${game.name} up`}
                    >
                      <Icon name="arrow_upward" />
                    </button>
                    <button
                      type="button"
                      className="btn-icon w-8 h-8"
                      onClick={() => void move(game, 1)}
                      disabled={index === filtered.length - 1 || busyId === game.id}
                      aria-label={`Move ${game.name} down`}
                    >
                      <Icon name="arrow_downward" />
                    </button>
                    <button
                      type="button"
                      className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                      onClick={() => setDeleteTarget(game)}
                      aria-label={`Delete ${game.name}`}
                    >
                      <Icon name="delete" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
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
