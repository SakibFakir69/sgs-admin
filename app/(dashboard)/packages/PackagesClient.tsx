"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";

import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  TableLoading,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, buildQuery, useDebouncedValue, usePageTitle, useSearchParamState } from "@/lib/api";
import type { Game, Package, Paginated } from "@/lib/types";
import { cn, formatBDT } from "@/lib/utils";

interface PackageFormState {
  gameId: string;
  name: string;
  description: string;
  price: string;
  sellingPrice: string;
  currency: string;
  region: string;
  packageIdentifier: string;
  isActive: boolean;
  displayOrder: string;
  requiresPin: boolean;
}

const EMPTY_FORM: PackageFormState = {
  gameId: "",
  name: "",
  description: "",
  price: "",
  sellingPrice: "",
  currency: "BDT",
  region: "",
  packageIdentifier: "",
  isActive: true,
  displayOrder: "0",
  requiresPin: false,
};

export function PackagesClient() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  usePageTitle("Packages");

  const [games, setGames] = useState<Game[]>([]);
  const [result, setResult] = useState<Paginated<Package> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [gameFilter, setGameFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [searchInput, setSearchInput] = useSearchParamState("search");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Package | null>(null);
  const [form, setForm] = useState<PackageFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Package | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    apiFetch<Game[]>("/admin/games")
      .then((data) => setGames(data ?? []))
      .catch(() => undefined);
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<Paginated<Package>>(
          `/admin/packages${buildQuery({
            gameId: gameFilter || undefined,
            isActive: activeFilter || undefined,
            search: search || undefined,
            page,
            limit: 20,
          })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load packages.");
      } finally {
        setLoading(false);
      }
    },
    [gameFilter, activeFilter, search, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [gameFilter, activeFilter, search]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  useEffect(() => {
    if (searchParams.get("new") === "1") openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games.length]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      gameId: games[0]?.id ?? "",
      displayOrder: String(result?.pagination.total ?? 0),
    });
    setModalOpen(true);
  }

  function openEdit(pkg: Package) {
    setEditing(pkg);
    setForm({
      gameId: pkg.game_id,
      name: pkg.name,
      description: pkg.description ?? "",
      price: pkg.price === null || pkg.price === undefined ? "" : String(pkg.price),
      sellingPrice: String(pkg.selling_price ?? ""),
      currency: pkg.currency ?? "BDT",
      region: pkg.region ?? "",
      packageIdentifier: pkg.package_identifier ?? "",
      isActive: pkg.is_active,
      displayOrder: String(pkg.display_order ?? 0),
      requiresPin: pkg.requires_pin,
    });
    setModalOpen(true);
  }

  function updateForm<K extends keyof PackageFormState>(key: K, value: PackageFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form.gameId) {
      toast("Select a game.", "error");
      return;
    }
    if (!form.name.trim()) {
      toast("Package name is required.", "error");
      return;
    }
    const sellingPrice = Number(form.sellingPrice);
    if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
      toast("Selling price must be zero or greater.", "error");
      return;
    }
    let price: number | undefined;
    if (form.price.trim() !== "") {
      price = Number(form.price);
      if (!Number.isFinite(price) || price < 0) {
        toast("Cost price must be zero or greater.", "error");
        return;
      }
    }
    const currency = (form.currency || "BDT").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      toast("Currency must be a 3-letter code such as BDT or USD.", "error");
      return;
    }
    const identifier = form.packageIdentifier.trim();
    if (identifier && !/^[A-Za-z0-9._:-]+$/.test(identifier)) {
      toast("Package identifier contains invalid characters.", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        gameId: form.gameId,
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        price,
        sellingPrice,
        currency,
        region: form.region.trim() || undefined,
        packageIdentifier: identifier || undefined,
        isActive: form.isActive,
        displayOrder: Math.max(0, Math.trunc(Number(form.displayOrder) || 0)),
        requiresPin: form.requiresPin,
      };
      if (editing) {
        await apiFetch(`/admin/packages/${editing.id}`, { method: "PATCH", json: payload });
        toast("Package updated.");
      } else {
        await apiFetch("/admin/packages", { method: "POST", json: payload });
        toast("Package created.");
      }
      setModalOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save package.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(pkg: Package) {
    setBusyId(pkg.id);
    try {
      await apiFetch(`/admin/packages/${pkg.id}/${pkg.is_active ? "deactivate" : "activate"}`, {
        method: "POST",
        json: {},
      });
      toast(pkg.is_active ? "Package deactivated." : "Package activated.");
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to update package.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/packages/${deleteTarget.id}`, { method: "DELETE" });
      toast("Package deleted.");
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete package.", "error");
    } finally {
      setDeleting(false);
    }
  }

  const packages = result?.data ?? [];

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Packages"
        subtitle="Top-up packages, selling prices, supplier cost and PIN delivery requirements."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-primary" onClick={openCreate} disabled={games.length === 0}>
              <Icon name="add" />
              Add package
            </button>
          </>
        }
      />

      {games.length === 0 ? (
        <div className="rounded border border-warning/40 bg-warning-container p-md font-body text-body-sm text-on-warning-container">
          Create a game first before adding packages.
        </div>
      ) : null}

      <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_200px_180px_auto] gap-sm items-center">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search packages…"
            className="input pl-9"
            aria-label="Search packages"
          />
        </div>
        <select
          className="select"
          value={gameFilter}
          onChange={(event) => setGameFilter(event.target.value)}
          aria-label="Filter by game"
        >
          <option value="">All games</option>
          {games.map((game) => (
            <option key={game.id} value={game.id}>
              {game.name}
            </option>
          ))}
        </select>
        <select
          className="select"
          value={activeFilter}
          onChange={(event) => setActiveFilter(event.target.value)}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={() => {
            setSearchInput("");
            setGameFilter("");
            setActiveFilter("");
          }}
        >
          Clear filters
        </button>
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Package</th>
                  <th>Game</th>
                  <th className="text-right">Cost</th>
                  <th className="text-right">Selling</th>
                  <th>PIN</th>
                  <th>Status</th>
                  <th>Order</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={8} rows={6} />
                ) : packages.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        icon="diamond"
                        title="No packages found"
                        description={
                          games.length === 0
                            ? "Add a game first, then create packages for it."
                            : "Adjust filters or create a new package."
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  packages.map((pkg) => {
                    const cost = pkg.price === null || pkg.price === undefined ? null : Number(pkg.price);
                    const selling = Number(pkg.selling_price) || 0;
                    return (
                      <tr key={pkg.id}>
                        <td className="max-w-[240px]">
                          <p className="truncate font-label text-label-md text-primary-text">{pkg.name}</p>
                          <p className="truncate font-body text-body-sm text-secondary-text">
                            {pkg.region || pkg.package_identifier || pkg.description || "—"}
                          </p>
                        </td>
                        <td className="whitespace-nowrap font-label text-label-md text-secondary-text">
                          {pkg.games?.name || games.find((g) => g.id === pkg.game_id)?.name || "—"}
                        </td>
                        <td className="text-right tabular-nums text-secondary-text">
                          {cost === null ? "—" : formatBDT(cost)}
                        </td>
                        <td className="text-right font-label text-label-md text-primary-text tabular-nums">
                          {formatBDT(selling)}
                        </td>
                        <td>
                          {pkg.requires_pin ? (
                            <span className="badge-warning">Requires PIN</span>
                          ) : (
                            <span className="badge-neutral">Manual</span>
                          )}
                        </td>
                        <td>
                          <span className={cn("badge", pkg.is_active ? "badge-success" : "badge-neutral")}>
                            {pkg.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="tabular-nums text-secondary-text">{pkg.display_order}</td>
                        <td>
                          <div className="flex items-center justify-end gap-xs">
                            <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(pkg)}>
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => void toggleActive(pkg)}
                              disabled={busyId === pkg.id}
                            >
                              {pkg.is_active ? "Disable" : "Enable"}
                            </button>
                            <button
                              type="button"
                              className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                              onClick={() => setDeleteTarget(pkg)}
                              aria-label={`Delete ${pkg.name}`}
                            >
                              <Icon name="delete" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {result ? (
            <Pagination
              page={result.pagination.page}
              limit={result.pagination.limit}
              total={result.pagination.total}
              onPageChange={(next) => {
                if (next >= 1) setPage(next);
              }}
            />
          ) : null}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => (saving ? undefined : setModalOpen(false))}
        title={editing ? "Edit package" : "Add package"}
        description={editing ? `Update ${editing.name}` : "Create a top-up package for a game."}
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="package-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create package"}
            </button>
          </>
        }
      >
        <form id="package-form" className="flex flex-col gap-md" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="pkg-game">Game</label>
              <select
                id="pkg-game"
                className="select"
                value={form.gameId}
                onChange={(event) => updateForm("gameId", event.target.value)}
                required
              >
                <option value="">Select a game</option>
                {games.map((game) => (
                  <option key={game.id} value={game.id}>
                    {game.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="pkg-name">Package name</label>
              <input
                id="pkg-name"
                className="input"
                value={form.name}
                onChange={(event) => updateForm("name", event.target.value)}
                placeholder="e.g. 86 Diamonds"
                maxLength={120}
                required
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="pkg-description">Description</label>
            <textarea
              id="pkg-description"
              className="textarea"
              value={form.description}
              onChange={(event) => updateForm("description", event.target.value)}
              maxLength={1000}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-md">
            <div>
              <label className="field-label" htmlFor="pkg-price">Cost price</label>
              <input
                id="pkg-price"
                type="number"
                min={0}
                step="0.01"
                className="input"
                value={form.price}
                onChange={(event) => updateForm("price", event.target.value)}
                placeholder="Supplier cost"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="pkg-selling">Selling price</label>
              <input
                id="pkg-selling"
                type="number"
                min={0}
                step="0.01"
                className="input"
                value={form.sellingPrice}
                onChange={(event) => updateForm("sellingPrice", event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="pkg-currency">Currency</label>
              <input
                id="pkg-currency"
                className="input font-mono uppercase"
                value={form.currency}
                onChange={(event) => updateForm("currency", event.target.value)}
                maxLength={3}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="pkg-order">Display order</label>
              <input
                id="pkg-order"
                type="number"
                min={0}
                className="input"
                value={form.displayOrder}
                onChange={(event) => updateForm("displayOrder", event.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="pkg-region">Region (optional)</label>
              <input
                id="pkg-region"
                className="input"
                value={form.region}
                onChange={(event) => updateForm("region", event.target.value)}
                placeholder="e.g. Global / Bangladesh"
                maxLength={100}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="pkg-identifier">Supplier package identifier (optional)</label>
              <input
                id="pkg-identifier"
                className="input font-mono"
                value={form.packageIdentifier}
                onChange={(event) => updateForm("packageIdentifier", event.target.value)}
                placeholder="e.g. MLBB_86_DIAMONDS"
                maxLength={100}
              />
            </div>
          </div>

          <div className="flex flex-col gap-sm">
            <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => updateForm("isActive", event.target.checked)}
                className="accent-voltage-violet"
              />
              Active (available to customers)
            </label>
            <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer">
              <input
                type="checkbox"
                checked={form.requiresPin}
                onChange={(event) => updateForm("requiresPin", event.target.checked)}
                className="accent-voltage-violet"
              />
              Delivery requires a PIN from inventory
            </label>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete package?"
        message={`“${deleteTarget?.name ?? ""}” will be permanently removed from the catalog.`}
        confirmLabel="Delete package"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
