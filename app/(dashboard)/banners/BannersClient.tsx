/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, LoadingCard, PageHeader } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, usePageTitle, useSearchParamState } from "@/lib/api";
import type { Banner } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

interface BannerFormState {
  title: string;
  subtitle: string;
  linkUrl: string;
  displayOrder: string;
  isActive: boolean;
}

const EMPTY_FORM: BannerFormState = {
  title: "",
  subtitle: "",
  linkUrl: "",
  displayOrder: "0",
  isActive: true,
};

export function BannersClient() {
  const { toast } = useToast();
  usePageTitle("Banners");

  const [banners, setBanners] = useState<Banner[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useSearchParamState("search");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Banner | null>(null);
  const [form, setForm] = useState<BannerFormState>(EMPTY_FORM);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Banner | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<Banner[]>("/banners");
      setBanners(data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load banners.");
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

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, displayOrder: String(banners?.length ?? 0) });
    setFile(null);
    setModalOpen(true);
  }

  function openEdit(banner: Banner) {
    setEditing(banner);
    setForm({
      title: banner.title ?? "",
      subtitle: banner.subtitle ?? "",
      linkUrl: banner.link_url ?? "",
      displayOrder: String(banner.display_order ?? 0),
      isActive: banner.is_active,
    });
    setFile(null);
    setModalOpen(true);
  }

  function updateForm<K extends keyof BannerFormState>(key: K, value: BannerFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const linkUrl = form.linkUrl.trim();
    if (linkUrl && !/^https?:\/\//i.test(linkUrl) && !linkUrl.startsWith("/")) {
      toast("Link URL must start with http(s):// or /.", "error");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/banners/${editing.id}`, {
          method: "PATCH",
          json: {
            title: form.title.trim(),
            subtitle: form.subtitle.trim(),
            linkUrl: linkUrl,
            displayOrder: Math.max(0, Math.trunc(Number(form.displayOrder) || 0)),
            isActive: form.isActive,
          },
        });
        toast("Banner updated.");
      } else {
        if (!file) {
          toast("Choose an image file for the new banner.", "error");
          setSaving(false);
          return;
        }
        const body = new FormData();
        body.append("image", file);
        if (form.title.trim()) body.append("title", form.title.trim());
        if (form.subtitle.trim()) body.append("subtitle", form.subtitle.trim());
        if (linkUrl) body.append("linkUrl", linkUrl);
        await apiFetch("/banners", { method: "POST", body });
        toast("Banner uploaded.");
      }
      setModalOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save banner.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(banner: Banner) {
    setBusyId(banner.id);
    try {
      await apiFetch(`/banners/${banner.id}/${banner.is_active ? "deactivate" : "activate"}`, {
        method: "POST",
        json: {},
      });
      toast(banner.is_active ? "Banner deactivated." : "Banner activated.");
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to update banner.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function move(banner: Banner, direction: -1 | 1) {
    if (!banners) return;
    const sorted = [...banners].sort(
      (a, b) => a.display_order - b.display_order || a.created_at.localeCompare(b.created_at),
    );
    const index = sorted.findIndex((item) => item.id === banner.id);
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    const [a, b] = [sorted[index], sorted[target]];
    sorted[index] = b;
    sorted[target] = a;
    setBusyId(banner.id);
    try {
      await Promise.all(
        sorted.map((item, i) =>
          item.display_order === i
            ? Promise.resolve()
            : apiFetch(`/banners/${item.id}`, { method: "PATCH", json: { displayOrder: i } }),
        ),
      );
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to reorder banners.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/banners/${deleteTarget.id}`, { method: "DELETE" });
      toast("Banner deleted.");
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete banner.", "error");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = useMemo(() => {
    if (!banners) return null;
    const term = search.trim().toLowerCase();
    return [...banners]
      .sort((a, b) => a.display_order - b.display_order || a.created_at.localeCompare(b.created_at))
      .filter(
        (banner) =>
          !term ||
          (banner.title ?? "").toLowerCase().includes(term) ||
          (banner.subtitle ?? "").toLowerCase().includes(term) ||
          (banner.link_url ?? "").toLowerCase().includes(term),
      );
  }, [banners, search]);

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Banners"
        subtitle="Manage promotional banners shown on the storefront homepage."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Icon name="upload" />
              Upload banner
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
            placeholder="Search banners by title, subtitle or link…"
            className="input pl-9"
            aria-label="Search banners"
          />
        </div>
      </div>

      {loading && !banners ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
          {Array.from({ length: 2 }).map((_, i) => (
            <LoadingCard key={i} rows={3} />
          ))}
        </div>
      ) : error && !banners ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : !filtered || filtered.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            icon="image"
            title={search ? "No banners match your search" : "No banners yet"}
            description="Upload a promotional image to display on the storefront."
            action={
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Icon name="upload" />
                Upload banner
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
          {filtered.map((banner, index) => (
            <article key={banner.id} className="card overflow-hidden flex flex-col">
              <div className="h-44 bg-midnight-ink border-b border-border flex items-center justify-center overflow-hidden">
                <img src={banner.image_url} alt={banner.title || "Banner"} className="w-full h-full object-cover" />
              </div>
              <div className="p-md flex flex-col gap-sm flex-1">
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <h2 className="font-title text-title-lg text-primary-text truncate">
                      {banner.title || "Untitled banner"}
                    </h2>
                    {banner.subtitle ? (
                      <p className="font-body text-body-sm text-secondary-text line-clamp-2">{banner.subtitle}</p>
                    ) : null}
                  </div>
                  <span className={cn("badge", banner.is_active ? "badge-success" : "badge-neutral")}>
                    {banner.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-xs font-body text-body-sm text-secondary-text">
                  {banner.link_url ? (
                    <span className="inline-flex items-center gap-xs truncate max-w-full">
                      <Icon name="open_in_new" />
                      <span className="truncate">{banner.link_url}</span>
                    </span>
                  ) : (
                    <span>No link</span>
                  )}
                  <span>· Order #{banner.display_order}</span>
                  <span>· {formatDateTime(banner.created_at)}</span>
                </div>
                <div className="mt-auto pt-sm border-t border-border flex flex-wrap items-center gap-xs">
                  <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(banner)}>
                    <Icon name="edit" />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => void toggleActive(banner)}
                    disabled={busyId === banner.id}
                  >
                    <Icon name={banner.is_active ? "visibility_off" : "visibility"} />
                    {banner.is_active ? "Deactivate" : "Activate"}
                  </button>
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      className="btn-icon w-8 h-8"
                      onClick={() => void move(banner, -1)}
                      disabled={index === 0 || busyId === banner.id}
                      aria-label="Move banner up"
                    >
                      <Icon name="arrow_upward" />
                    </button>
                    <button
                      type="button"
                      className="btn-icon w-8 h-8"
                      onClick={() => void move(banner, 1)}
                      disabled={index === filtered.length - 1 || busyId === banner.id}
                      aria-label="Move banner down"
                    >
                      <Icon name="arrow_downward" />
                    </button>
                    <button
                      type="button"
                      className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                      onClick={() => setDeleteTarget(banner)}
                      aria-label="Delete banner"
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
        title={editing ? "Edit banner" : "Upload banner"}
        description={editing ? "Update banner text, link and visibility." : "Upload an image (jpg, png, webp, gif · max 5MB)."}
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="banner-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Upload banner"}
            </button>
          </>
        }
      >
        <form id="banner-form" className="flex flex-col gap-md" onSubmit={handleSubmit}>
          {!editing ? (
            <div>
              <label className="field-label" htmlFor="banner-image">Image file</label>
              <input
                id="banner-image"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="input"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                required
              />
              {file ? (
                <p className="mt-xs font-body text-body-sm text-secondary-text">
                  Selected: {file.name} ({Math.round(file.size / 1024)} KB)
                </p>
              ) : null}
            </div>
          ) : (
            <div className="rounded border border-border bg-midnight-ink overflow-hidden h-40">
              <img src={editing.image_url} alt={editing.title || "Banner"} className="w-full h-full object-cover" />
            </div>
          )}

          <div>
            <label className="field-label" htmlFor="banner-title">Title (optional)</label>
            <input
              id="banner-title"
              className="input"
              value={form.title}
              onChange={(event) => updateForm("title", event.target.value)}
              maxLength={150}
              placeholder="e.g. Eid Mega Sale"
            />
          </div>

          <div>
            <label className="field-label" htmlFor="banner-subtitle">Subtitle (optional)</label>
            <input
              id="banner-subtitle"
              className="input"
              value={form.subtitle}
              onChange={(event) => updateForm("subtitle", event.target.value)}
              maxLength={300}
              placeholder="Short supporting text"
            />
          </div>

          <div>
            <label className="field-label" htmlFor="banner-link">Link URL (optional)</label>
            <input
              id="banner-link"
              className="input"
              value={form.linkUrl}
              onChange={(event) => updateForm("linkUrl", event.target.value)}
              maxLength={2048}
              placeholder="https://… or /games/mobile-legends"
            />
          </div>

          {editing ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
              <div>
                <label className="field-label" htmlFor="banner-order">Display order</label>
                <input
                  id="banner-order"
                  type="number"
                  min={0}
                  className="input"
                  value={form.displayOrder}
                  onChange={(event) => updateForm("displayOrder", event.target.value)}
                />
              </div>
              <div className="flex items-end pb-xs">
                <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(event) => updateForm("isActive", event.target.checked)}
                    className="accent-voltage-violet"
                  />
                  Active (visible on storefront)
                </label>
              </div>
            </div>
          ) : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete banner?"
        message="The banner image and its metadata will be permanently deleted."
        confirmLabel="Delete banner"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
