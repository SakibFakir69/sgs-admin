"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

import { ConfirmDialog, Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  StatCard,
  TableLoading,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, buildQuery, useDebouncedValue, usePageTitle } from "@/lib/api";
import type {
  Paginated,
  PinBatch,
  PinItem,
  PinSummary,
} from "@/lib/types";
import { cn, formatBDT, formatDate, formatDateTime, formatNumber } from "@/lib/utils";

type TabKey = "batches" | "pins";

const PIN_STATUSES = [
  { value: "all", label: "All PINs" },
  { value: "available", label: "Available" },
  { value: "sold", label: "Sold" },
  { value: "void", label: "Void" },
];

function statusBadge(status: string) {
  if (status === "available") return "badge-success";
  if (status === "sold") return "badge-info";
  return "badge-neutral";
}

export function PinsClient() {
  const { toast } = useToast();
  usePageTitle("PIN inventory");

  const [tab, setTab] = useState<TabKey>("batches");
  const [summary, setSummary] = useState<PinSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [batches, setBatches] = useState<Paginated<PinBatch> | null>(null);
  const [batchesLoading, setBatchesLoading] = useState(true);
  const [batchesError, setBatchesError] = useState<string | null>(null);
  const [batchPage, setBatchPage] = useState(1);

  const [pinSearchInput, setPinSearchInput] = useState("");
  const [pinStatus, setPinStatus] = useState("all");
  const [pinAmount, setPinAmount] = useState("");
  const [pinPage, setPinPage] = useState(1);
  const pinSearch = useDebouncedValue(pinSearchInput.trim(), 350);
  const [pins, setPins] = useState<Paginated<PinItem> | null>(null);
  const [pinsLoading, setPinsLoading] = useState(true);
  const [pinsError, setPinsError] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [saving, setSaving] = useState(false);

  const [voidTarget, setVoidTarget] = useState<PinItem | null>(null);
  const [voiding, setVoiding] = useState(false);
  const [deleteBatchTarget, setDeleteBatchTarget] = useState<PinBatch | null>(null);
  const [deletingBatch, setDeletingBatch] = useState(false);

  const loadSummary = useCallback(async (silent = false) => {
    if (!silent) setSummaryLoading(true);
    setSummaryError(null);
    try {
      const data = await apiFetch<PinSummary>("/admin/pins/summary");
      setSummary(data);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : "Unable to load PIN summary.");
    } finally {
      setSummaryLoading(false);
    }
  }, []);

  const loadBatches = useCallback(
    async (silent = false) => {
      if (!silent) setBatchesLoading(true);
      setBatchesError(null);
      try {
        const data = await apiFetch<Paginated<PinBatch>>(
          `/admin/pins/batches${buildQuery({ page: batchPage, limit: 20 })}`,
        );
        setBatches(data);
      } catch (err) {
        setBatchesError(err instanceof Error ? err.message : "Unable to load PIN batches.");
      } finally {
        setBatchesLoading(false);
      }
    },
    [batchPage],
  );

  const loadPins = useCallback(
    async (silent = false) => {
      if (!silent) setPinsLoading(true);
      setPinsError(null);
      try {
        const data = await apiFetch<Paginated<PinItem>>(
          `/admin/pins${buildQuery({
            status: pinStatus === "all" ? undefined : pinStatus,
            amount: pinAmount ? Number(pinAmount) : undefined,
            search: pinSearch || undefined,
            page: pinPage,
            limit: 20,
          })}`,
        );
        setPins(data);
      } catch (err) {
        setPinsError(err instanceof Error ? err.message : "Unable to load PINs.");
      } finally {
        setPinsLoading(false);
      }
    },
    [pinStatus, pinAmount, pinSearch, pinPage],
  );

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  useEffect(() => {
    void loadPins();
  }, [loadPins]);

  useEffect(() => {
    setPinPage(1);
  }, [pinStatus, pinAmount, pinSearch]);

  useEffect(() => {
    const handler = () => {
      void loadSummary(true);
      void loadBatches(true);
      void loadPins(true);
    };
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [loadSummary, loadBatches, loadPins]);

  function openAdd() {
    setAmount("");
    setBuyPrice("");
    setQuantity("1");
    setAddOpen(true);
  }

  async function handleAdd(event: FormEvent) {
    event.preventDefault();
    const amountValue = Number(amount);
    const buyPriceValue = Number(buyPrice);
    const quantityValue = Math.trunc(Number(quantity));
    if (!Number.isFinite(amountValue) || amountValue <= 0) {
      toast("PIN amount must be greater than zero.", "error");
      return;
    }
    if (!Number.isFinite(buyPriceValue) || buyPriceValue < 0) {
      toast("Buy price must be zero or greater.", "error");
      return;
    }
    if (!Number.isFinite(quantityValue) || quantityValue < 1 || quantityValue > 500) {
      toast("Quantity must be between 1 and 500.", "error");
      return;
    }
    setSaving(true);
    try {
      await apiFetch("/admin/pins", {
        method: "POST",
        json: { amount: amountValue, buyPrice: buyPriceValue, quantity: quantityValue },
      });
      toast(`${quantityValue} PIN${quantityValue === 1 ? "" : "s"} added to inventory.`);
      setAddOpen(false);
      await Promise.all([loadSummary(true), loadBatches(true), loadPins(true)]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to add PIN stock.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmVoid() {
    if (!voidTarget) return;
    setVoiding(true);
    try {
      await apiFetch(`/admin/pins/${voidTarget.id}/void`, { method: "POST", json: {} });
      toast("PIN voided.");
      setVoidTarget(null);
      await Promise.all([loadSummary(true), loadBatches(true), loadPins(true)]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to void PIN.", "error");
    } finally {
      setVoiding(false);
    }
  }

  async function confirmDeleteBatch() {
    if (!deleteBatchTarget) return;
    setDeletingBatch(true);
    try {
      await apiFetch(`/admin/pins/batches/${deleteBatchTarget.id}`, { method: "DELETE" });
      toast("PIN batch deleted.");
      setDeleteBatchTarget(null);
      await Promise.all([loadSummary(true), loadBatches(true), loadPins(true)]);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete PIN batch.", "error");
    } finally {
      setDeletingBatch(false);
    }
  }

  const totals = summary?.totals;
  const batchRows = batches?.data ?? [];
  const pinRows = pins?.data ?? [];
  const amountOptions = summary?.byAmount ?? [];

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="PIN inventory"
        subtitle="Track PIN stock, buy prices and which PINs are available, sold or voided."
        actions={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void loadSummary(true);
                void loadBatches(true);
                void loadPins(true);
              }}
              disabled={summaryLoading || batchesLoading || pinsLoading}
            >
              <Icon name="refresh" className={summaryLoading || batchesLoading || pinsLoading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-primary" onClick={openAdd}>
              <Icon name="add" />
              Add PIN stock
            </button>
          </>
        }
      />

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard label="Available PINs" value={totals ? formatNumber(totals.availablePins) : "—"} icon="inventory_2" accent="lime" loading={summaryLoading && !summary} />
        <StatCard label="Sold PINs" value={totals ? formatNumber(totals.soldPins) : "—"} icon="local_shipping" accent="info" loading={summaryLoading && !summary} />
        <StatCard label="Voided PINs" value={totals ? formatNumber(totals.voidedPins) : "—"} icon="cancel" accent="warning" loading={summaryLoading && !summary} />
        <StatCard label="Stock value" value={totals ? formatBDT(totals.stockValue, { compact: true }) : "—"} icon="account_balance_wallet" accent="violet" loading={summaryLoading && !summary} />
      </section>

      {summaryError ? (
        <div className="rounded border border-danger/40 bg-danger-container p-sm font-body text-body-sm text-on-danger-container">
          {summaryError}
        </div>
      ) : null}

      {amountOptions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-xs">
          <span className="font-label text-label-sm text-secondary-text">Stock by amount:</span>
          {amountOptions.map((row) => (
            <span key={String(row.amount)} className="badge-violet">
              {row.amount === null ? "No amount" : formatBDT(row.amount)} · {formatNumber(row.availablePins)} available
            </span>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-xs border-b border-border">
        {(
          [
            { key: "batches", label: "Batches", icon: "inventory_2" },
            { key: "pins", label: "PINs", icon: "confirmation_number" },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "inline-flex items-center gap-xs px-md py-sm font-label text-label-md border-b-2 transition-colors cursor-pointer",
              tab === item.key
                ? "border-voltage-violet text-primary-text"
                : "border-transparent text-secondary-text hover:text-primary-text",
            )}
          >
            <Icon name={item.icon} />
            {item.label}
          </button>
        ))}
      </div>

      {tab === "batches" ? (
        batchesError && !batches ? (
          <ErrorState message={batchesError} onRetry={() => void loadBatches()} />
        ) : (
          <div className="table-shell">
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th className="text-right">Amount</th>
                    <th className="text-right">Buy price</th>
                    <th className="text-right">Quantity</th>
                    <th className="text-right">Remaining</th>
                    <th>Purchased</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {batchesLoading && !batches ? (
                    <TableLoading cols={7} rows={6} />
                  ) : batchRows.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState
                          icon="inventory_2"
                          title="No PIN batches yet"
                          description="Add PIN stock to start selling PIN-based packages."
                          action={
                            <button type="button" className="btn-primary" onClick={openAdd}>
                              <Icon name="add" />
                              Add PIN stock
                            </button>
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    batchRows.map((batch) => (
                      <tr key={batch.id}>
                        <td className="font-mono text-mono-sm text-secondary-text">{batch.id.slice(0, 8)}…</td>
                        <td className="text-right tabular-nums font-label text-label-md text-primary-text">
                          {batch.amount === null ? "—" : formatBDT(batch.amount)}
                        </td>
                        <td className="text-right tabular-nums">{formatBDT(batch.buyPrice)}</td>
                        <td className="text-right tabular-nums">{formatNumber(batch.quantity)}</td>
                        <td className="text-right tabular-nums">
                          <span className={cn(batch.quantityRemaining > 0 ? "text-acid-lime" : "text-secondary-text")}>
                            {formatNumber(batch.quantityRemaining)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-secondary-text">{formatDate(batch.purchasedAt)}</td>
                        <td>
                          <div className="flex items-center justify-end gap-xs">
                            <button
                              type="button"
                              className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                              onClick={() => setDeleteBatchTarget(batch)}
                              aria-label="Delete PIN batch"
                              disabled={batch.quantityRemaining !== batch.quantity}
                              title={
                                batch.quantityRemaining !== batch.quantity
                                  ? "Batches with used PINs cannot be deleted"
                                  : "Delete batch"
                              }
                            >
                              <Icon name="delete" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {batches ? (
              <Pagination
                page={batches.pagination.page}
                limit={batches.pagination.limit}
                total={batches.pagination.total}
                onPageChange={(next) => {
                  if (next >= 1) setBatchPage(next);
                }}
              />
            ) : null}
          </div>
        )
      ) : (
        <>
          <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_170px_170px] gap-sm">
            <div className="relative">
              <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
              <input
                type="search"
                value={pinSearchInput}
                onChange={(event) => setPinSearchInput(event.target.value)}
                placeholder="Search PIN code…"
                className="input pl-9 font-mono"
                aria-label="Search PINs"
              />
            </div>
            <select className="select" value={pinStatus} onChange={(event) => setPinStatus(event.target.value)} aria-label="Filter by PIN status">
              {PIN_STATUSES.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
            <select className="select" value={pinAmount} onChange={(event) => setPinAmount(event.target.value)} aria-label="Filter by amount">
              <option value="">All amounts</option>
              {amountOptions
                .filter((row) => row.amount !== null)
                .map((row) => (
                  <option key={String(row.amount)} value={String(row.amount)}>{formatBDT(row.amount ?? 0)}</option>
                ))}
            </select>
          </div>

          {pinsError && !pins ? (
            <ErrorState message={pinsError} onRetry={() => void loadPins()} />
          ) : (
            <div className="table-shell">
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>PIN</th>
                      <th className="text-right">Amount</th>
                      <th className="text-right">Buy price</th>
                      <th>Status</th>
                      <th>Order</th>
                      <th>Added</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {pinsLoading && !pins ? (
                      <TableLoading cols={7} rows={6} />
                    ) : pinRows.length === 0 ? (
                      <tr>
                        <td colSpan={7}>
                          <EmptyState
                            icon="confirmation_number"
                            title="No PINs found"
                            description={pinSearch || pinStatus !== "all" || pinAmount ? "Try a different search or filter." : "PINs will appear here after you add stock."}
                          />
                        </td>
                      </tr>
                    ) : (
                      pinRows.map((pin) => (
                        <tr key={pin.id}>
                          <td className="font-mono text-mono-sm text-secondary-text">{pin.id.slice(0, 8)}…</td>
                          <td className="text-right tabular-nums font-label text-label-md text-primary-text">
                            {pin.amount === null ? "—" : formatBDT(pin.amount)}
                          </td>
                          <td className="text-right tabular-nums">{formatBDT(pin.buyPrice)}</td>
                          <td>
                            <span className={cn("badge capitalize", statusBadge(pin.status))}>{pin.status}</span>
                          </td>
                          <td>
                            {pin.order ? (
                              <div className="min-w-0">
                                <Link
                                  href={`/orders/${pin.orderId}`}
                                  className="font-mono text-mono-sm text-acid-lime hover:underline"
                                >
                                  {pin.order.order_number}
                                </Link>
                                <p className="font-body text-body-sm text-secondary-text">
                                  {pin.order.player_id || "—"}
                                </p>
                              </div>
                            ) : (
                              <span className="text-secondary-text">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap text-secondary-text">{formatDateTime(pin.createdAt)}</td>
                          <td>
                            <div className="flex items-center justify-end gap-xs">
                              {pin.status === "available" ? (
                                <button
                                  type="button"
                                  className="btn-secondary btn-sm hover:border-danger hover:text-danger"
                                  onClick={() => setVoidTarget(pin)}
                                >
                                  <Icon name="cancel" />
                                  Void
                                </button>
                              ) : (
                                <span className="font-body text-body-sm text-secondary-text">
                                  {pin.soldAt ? formatDateTime(pin.soldAt) : "—"}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {pins ? (
                <Pagination
                  page={pins.pagination.page}
                  limit={pins.pagination.limit}
                  total={pins.pagination.total}
                  onPageChange={(next) => {
                    if (next >= 1) setPinPage(next);
                  }}
                />
              ) : null}
            </div>
          )}
        </>
      )}

      <Modal
        open={addOpen}
        onClose={() => (saving ? undefined : setAddOpen(false))}
        title="Add PIN stock"
        description="Each PIN is created as available stock with its own buy price."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setAddOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="pin-form" className="btn-primary" disabled={saving}>
              {saving ? "Adding…" : "Add stock"}
            </button>
          </>
        }
      >
        <form id="pin-form" className="flex flex-col gap-md" onSubmit={handleAdd}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
            <div>
              <label className="field-label" htmlFor="pin-amount">PIN amount (৳)</label>
              <input
                id="pin-amount"
                type="number"
                min={0.01}
                step="0.01"
                className="input"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="pin-buy-price">Buy price (৳)</label>
              <input
                id="pin-buy-price"
                type="number"
                min={0}
                step="0.01"
                className="input"
                value={buyPrice}
                onChange={(event) => setBuyPrice(event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="pin-quantity">Quantity</label>
              <input
                id="pin-quantity"
                type="number"
                min={1}
                max={500}
                className="input"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                required
              />
            </div>
          </div>
          <div className="rounded border border-border bg-midnight-ink p-sm flex items-center justify-between gap-sm">
            <span className="font-label text-label-md text-secondary-text">Total stock cost</span>
            <span className="font-display text-headline-sm text-primary-text tabular-nums">
              {formatBDT(Math.max(0, Number(quantity) || 0) * Math.max(0, Number(buyPrice) || 0))}
            </span>
          </div>
          <p className="font-body text-body-sm text-secondary-text">
            Quantity can be up to 500. PIN codes are generated automatically and can be attached to orders when delivered.
          </p>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Void this PIN?"
        message="The PIN will be marked void and can no longer be delivered to a customer. This cannot be undone."
        confirmLabel="Void PIN"
        loading={voiding}
        onConfirm={() => void confirmVoid()}
        onClose={() => setVoidTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteBatchTarget)}
        title="Delete PIN batch?"
        message="The batch and its unused PINs will be permanently deleted. Batches with sold or used PINs cannot be deleted."
        confirmLabel="Delete batch"
        loading={deletingBatch}
        onConfirm={() => void confirmDeleteBatch()}
        onClose={() => setDeleteBatchTarget(null)}
      />
    </div>
  );
}
