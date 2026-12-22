"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";

import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import { GameImage } from "@/components/ui/GameImage";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  TableLoading,
} from "@/components/ui/Primitives";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, useDebouncedValue, usePageTitle, useSearchParamState } from "@/lib/api";
import { rtkErrorMessage, useGetGamesQuery, useGetPackagesByGameQuery, useGetUsdtRateQuery } from "@/lib/redux/api";
import type { Package } from "@/lib/types";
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
};

/** Parses a money input and rounds it to paisa; null when it is not a number. */
function toMoney(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) / 100 : null;
}

export function PackagesClient() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  usePageTitle("Packages");

  const { data: gamesData } = useGetGamesQuery();
  // Cost of a supplier package = its USD price × the USDT rate.
  const { data: rateData } = useGetUsdtRateQuery();
  const usdtRate = rateData?.usdtRate && rateData.usdtRate > 0 ? rateData.usdtRate : null;
  const games = gamesData ?? [];

  const [gameFilter, setGameFilter] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [searchInput, setSearchInput] = useSearchParamState("search");
  const search = useDebouncedValue(searchInput.trim(), 350);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Package | null>(null);
  // Supplier packages are bought for their own game: moving one would sell
  // one game and deliver another's top-up.
  const gameLocked = Boolean(editing?.supplier_product_key);
  const [form, setForm] = useState<PackageFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Package | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data: result, error: queryError, isFetching: loading, refetch } = useGetPackagesByGameQuery(
    { includeInactive: showInactive, search: search || undefined },
    { refetchOnMountOrArgChange: 30 },
  );
  const error = queryError ? rtkErrorMessage(queryError, "Unable to load packages.") : null;

  const groups = useMemo(
    () => (result?.data ?? []).filter((row) => !gameFilter || row.game.id === gameFilter),
    [result, gameFilter],
  );
  const packageCount = groups.reduce((sum, row) => sum + row.packages.length, 0);

  useEffect(() => {
    const handler = () => void refetch();
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [refetch]);

  useEffect(() => {
    if (searchParams.get("new") === "1") openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games.length]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      gameId: games[0]?.id ?? "",
      displayOrder: String(packageCount),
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
    const name = form.name.trim();
    if (!name) {
      toast("Package name is required.", "error");
      return;
    }
    if (/<\s*[a-z!/?]/i.test(name) || /<\s*[a-z!/?]/i.test(form.description)) {
      toast("Name and description cannot contain HTML.", "error");
      return;
    }
    const sellingPrice = toMoney(form.sellingPrice);
    if (sellingPrice === null || sellingPrice < 0) {
      toast("Selling price must be zero or greater.", "error");
      return;
    }
    let price: number | undefined;
    if (form.price.trim() !== "") {
      const parsed = toMoney(form.price);
      if (parsed === null || parsed < 0) {
        toast("Cost price must be zero or greater.", "error");
        return;
      }
      price = parsed;
    }
    const currency = (form.currency || "BDT").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
      toast("Currency must be a 3-letter code such as BDT.", "error");
      return;
    }
    const identifier = form.packageIdentifier.trim();
    // Supplier keys look like "legends/global/86 diamonds".
    if (identifier && !/^[A-Za-z0-9 ._:/()+&-]+$/.test(identifier)) {
      toast("Package identifier may contain letters, numbers, spaces and . _ : / ( ) + & -", "error");
      return;
    }
    const displayOrder = Math.max(0, Math.trunc(Number(form.displayOrder) || 0));

    const full = {
      gameId: form.gameId,
      name,
      description: form.description.trim(),
      price,
      sellingPrice,
      currency,
      region: form.region.trim(),
      packageIdentifier: identifier,
      isActive: form.isActive,
      displayOrder,
    };

    setSaving(true);
    try {
      if (editing) {
        // Send only what changed. Re-sending an unchanged selling price would
        // switch an automatically priced package to manual pricing.
        const before = {
          gameId: editing.game_id,
          name: editing.name,
          description: editing.description ?? "",
          price: editing.price === null || editing.price === undefined ? undefined : Number(editing.price),
          sellingPrice: Number(editing.selling_price) || 0,
          currency: (editing.currency ?? "BDT").toUpperCase(),
          region: editing.region ?? "",
          packageIdentifier: editing.package_identifier ?? "",
          isActive: editing.is_active,
          displayOrder: editing.display_order ?? 0,
        };
        const changes = Object.fromEntries(
          Object.entries(full).filter(([key, value]) => value !== before[key as keyof typeof before]),
        );
        if (Object.keys(changes).length === 0) {
          toast("Nothing changed.");
          setModalOpen(false);
          return;
        }
        await apiFetch(`/admin/packages/${editing.id}`, { method: "PATCH", json: changes });
        toast("Package updated.");
      } else {
        await apiFetch("/admin/packages", {
          method: "POST",
          json: {
            ...full,
            description: full.description || undefined,
            region: full.region || undefined,
            packageIdentifier: full.packageIdentifier || undefined,
          },
        });
        toast("Package created.");
      }
      setModalOpen(false);
      await refetch();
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
      await refetch();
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
      await refetch();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete package.", "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Packages"
        subtitle="Bangladesh-server and global packages, grouped by game."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void refetch()} disabled={loading}>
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

      <div className="grid grid-cols-2 md:grid-cols-3 gap-sm">
        <div className="card card-pad">
          <p className="font-label text-label-sm text-secondary-text">Games</p>
          <p className="font-display text-title-lg text-primary-text tabular-nums">{groups.length}</p>
        </div>
        <div className="card card-pad">
          <p className="font-label text-label-sm text-secondary-text">
            {showInactive ? "Packages" : "Active packages"}
          </p>
          <p className="font-display text-title-lg text-primary-text tabular-nums">{packageCount}</p>
        </div>
        <div className="card card-pad col-span-2 md:col-span-1">
          <p className="font-label text-label-sm text-secondary-text">Other countries (hidden)</p>
          <p className="font-display text-title-lg text-secondary-text tabular-nums">
            {result?.totals.hiddenForeign ?? 0}
          </p>
        </div>
      </div>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_220px_auto] gap-sm items-center">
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
          {(result?.data ?? []).map((row) => (
            <option key={row.game.id} value={row.game.id}>
              {row.game.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-sm font-body text-body-sm text-secondary-text whitespace-nowrap">
          <Switch checked={showInactive} onChange={setShowInactive} label="Show inactive games and packages" size="sm" />
          Show inactive
        </label>
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void refetch()} />
      ) : loading && !result ? (
        <div className="table-shell">
          <table className="data-table">
            <tbody>
              <TableLoading cols={5} rows={6} />
            </tbody>
          </table>
        </div>
      ) : groups.length === 0 ? (
        <div className="card card-pad">
          <EmptyState
            icon="diamond"
            title={showInactive ? "No packages found" : "No active packages"}
            description={
              showInactive
                ? "Adjust the search, or add a package."
                : "Switch on a game in Games and its packages in Pricing, or turn on Show inactive."
            }
          />
        </div>
      ) : (
        <div className="flex flex-col gap-md">
          {groups.map(({ game, packages }) => (
            <section key={game.id} className="table-shell">
              <header className="flex items-center gap-md px-md py-sm border-b border-border">
                <GameImage src={game.image_url} name={game.name} className="w-10 h-10" textClass="text-label-md" />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-label text-label-lg text-primary-text">{game.name}</h2>
                  <p className="font-body text-body-sm text-secondary-text">
                    {packages.length} {packages.length === 1 ? "package" : "packages"}
                  </p>
                </div>
                <span className={cn("badge", game.is_active ? "badge-success" : "badge-neutral")}>
                  {game.is_active ? "Game active" : "Game off"}
                </span>
              </header>
              {packages.length === 0 ? (
                <p className="px-md py-sm font-body text-body-sm text-secondary-text">No packages.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Package</th>
                        <th className="text-right">Cost</th>
                        <th className="text-right">Selling</th>
                        <th className="text-right">Profit</th>
                        <th>Status</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {packages.map((pkg) => {
                        // Cost: the saved BDT cost, else the supplier USD price × the
                        // USDT rate. A cost of 0 is unknown, never free: no profit then.
                        const usd = Number(pkg.supplier_price) > 0 ? Number(pkg.supplier_price) : null;
                        const cost =
                          Number(pkg.price) > 0
                            ? Number(pkg.price)
                            : usd !== null && usdtRate !== null
                              ? Math.round(usd * usdtRate * 100) / 100
                              : null;
                        const selling = Number(pkg.selling_price) || 0;
                        const profit = cost === null || selling <= 0 ? null : selling - cost;
                        const missing =
                          cost !== null
                            ? null
                            : usd !== null
                              ? "Set the USDT rate in Settings → Supplier pricing"
                              : "Add the cost: edit this package";
                        return (
                          <tr key={pkg.id}>
                            <td className="max-w-[280px]">
                              <p className="truncate font-label text-label-md text-primary-text">{pkg.name}</p>
                              <p className="truncate font-body text-body-sm text-secondary-text">
                                {pkg.region || "No region"}
                                {pkg.supplier_available === false ? " · not on supplier" : ""}
                              </p>
                            </td>
                            <td className="text-right tabular-nums text-secondary-text">
                              {cost !== null ? (
                                formatBDT(cost)
                              ) : usd !== null ? (
                                <span title={missing ?? undefined}>
                                  ${usd.toFixed(2)}
                                  <span className="block font-body text-body-sm text-warning">Set USDT rate</span>
                                </span>
                              ) : (
                                <span className="font-body text-body-sm text-warning" title={missing ?? undefined}>
                                  No cost
                                </span>
                              )}
                            </td>
                            <td className="text-right font-label text-label-md text-primary-text tabular-nums">
                              {selling > 0 ? formatBDT(selling) : "—"}
                            </td>
                            <td
                              className={cn(
                                "text-right tabular-nums",
                                profit === null ? "text-secondary-text" : profit < 0 ? "text-danger" : "text-success",
                              )}
                              title={missing ?? undefined}
                            >
                              {profit !== null ? formatBDT(profit) : selling <= 0 ? "Set a price" : "Needs cost"}
                            </td>
                            <td>
                              <Switch
                                checked={pkg.is_active}
                                onChange={() => void toggleActive(pkg)}
                                disabled={busyId === pkg.id}
                                label={`${pkg.is_active ? "Deactivate" : "Activate"} ${pkg.name}`}
                                size="sm"
                              />
                            </td>
                            <td>
                              <div className="flex items-center justify-end gap-xs">
                                <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(pkg)}>
                                  Edit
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
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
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
                disabled={gameLocked}
                aria-describedby={gameLocked ? "pkg-game-locked" : undefined}
                required
              >
                <option value="">Select a game</option>
                {games.map((game) => (
                  <option key={game.id} value={game.id}>
                    {game.name}
                  </option>
                ))}
              </select>
              {gameLocked ? (
                <p id="pkg-game-locked" className="mt-xs font-body text-body-sm text-secondary-text">
                  This package comes from the supplier for this game, so it cannot move to another game.
                </p>
              ) : null}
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
                placeholder="e.g. legends/global/86 diamonds"
                maxLength={200}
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
