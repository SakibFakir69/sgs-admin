"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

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
import { apiFetch, buildQuery, downloadCsv, useDebouncedValue, usePageTitle } from "@/lib/api";
import type { Purchase, PurchaseListResponse } from "@/lib/types";
import { formatBDT, formatDate, formatInputDate, formatNumber, toCsv } from "@/lib/utils";

const SUPPLIER_SUGGESTIONS = ["Shell", "UniPin", "Mobily", "Razer Gold", "Other"];

interface PurchaseFormState {
  supplier: string;
  amount: string;
  cost: string;
  reference: string;
  purchasedAt: string;
  note: string;
}

function emptyForm(): PurchaseFormState {
  return {
    supplier: "",
    amount: "",
    cost: "",
    reference: "",
    purchasedAt: formatInputDate(new Date().toISOString()),
    note: "",
  };
}

export function PurchasesClient() {
  const { toast } = useToast();
  usePageTitle("Purchases");

  const [searchInput, setSearchInput] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<PurchaseListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Purchase | null>(null);
  const [form, setForm] = useState<PurchaseFormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Purchase | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<PurchaseListResponse>(
          `/admin/finance/purchases${buildQuery({
            search: search || undefined,
            from: from || undefined,
            to: to || undefined,
            page,
            limit: 20,
          })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load purchases.");
      } finally {
        setLoading(false);
      }
    },
    [search, from, to, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, from, to]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  function updateForm<K extends keyof PurchaseFormState>(key: K, value: PurchaseFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setModalOpen(true);
  }

  function openEdit(purchase: Purchase) {
    setEditing(purchase);
    setForm({
      supplier: purchase.supplier,
      amount: String(purchase.amount),
      cost: String(purchase.cost),
      reference: purchase.reference ?? "",
      purchasedAt: formatInputDate(purchase.purchased_at),
      note: purchase.note ?? "",
    });
    setModalOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const supplier = form.supplier.trim();
    const amount = Number(form.amount);
    const cost = Number(form.cost);
    if (supplier.length < 2) {
      toast("Enter the supplier name (e.g. Shell or UniPin).", "error");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Amount must be greater than zero.", "error");
      return;
    }
    if (!Number.isFinite(cost) || cost <= 0) {
      toast("Cost must be greater than zero.", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        supplier,
        amount,
        cost,
        reference: form.reference.trim() || null,
        note: form.note.trim() || null,
        purchasedAt: form.purchasedAt || undefined,
      };
      if (editing) {
        await apiFetch(`/admin/finance/purchases/${editing.id}`, {
          method: "PATCH",
          json: payload,
        });
        toast("Purchase updated.");
      } else {
        await apiFetch("/admin/finance/purchases", { method: "POST", json: payload });
        toast("Purchase recorded.");
      }
      setModalOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save the purchase.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/finance/purchases/${deleteTarget.id}`, { method: "DELETE" });
      toast("Purchase deleted.");
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete the purchase.", "error");
    } finally {
      setDeleting(false);
    }
  }

  function exportCsv() {
    if (!result) return;
    const csv = toCsv(
      result.data.map((row) => ({
        supplier: row.supplier,
        amount: row.amount,
        cost: row.cost,
        reference: row.reference ?? "",
        purchasedAt: row.purchased_at,
        note: row.note ?? "",
      })),
      [
        { key: "supplier", label: "Supplier" },
        { key: "amount", label: "Amount" },
        { key: "cost", label: "Cost" },
        { key: "reference", label: "Reference" },
        { key: "purchasedAt", label: "Purchased at" },
        { key: "note", label: "Note" },
      ],
    );
    downloadCsv("purchases.csv", csv);
  }

  const purchases = result?.data ?? [];
  const stats = result?.stats;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Purchases"
        subtitle="History of what you bought from suppliers such as Shell or UniPin."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-secondary" onClick={exportCsv} disabled={!result}>
              <Icon name="download" />
              Export
            </button>
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Icon name="add_shopping_cart" />
              New purchase
            </button>
          </>
        }
      />

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard label="Total purchases" value={stats ? formatNumber(stats.totalPurchases) : "—"} icon="receipt_long" accent="violet" loading={loading && !result} />
        <StatCard label="Total spend" value={stats ? formatBDT(stats.totalAmount, { compact: true }) : "—"} icon="payments" accent="info" loading={loading && !result} />
        <StatCard label="This month" value={stats ? formatBDT(stats.thisMonth, { compact: true }) : "—"} icon="calendar_today" accent="lime" loading={loading && !result} />
        <StatCard label="Suppliers" value={stats ? formatNumber(stats.suppliers) : "—"} icon="store" accent="warning" loading={loading && !result} />
      </section>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_160px_160px] gap-sm">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search supplier, reference or note…"
            className="input pl-9"
            aria-label="Search purchases"
          />
        </div>
        <input type="date" className="input" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="Purchased from" />
        <input type="date" className="input" value={to} onChange={(event) => setTo(event.target.value)} aria-label="Purchased to" />
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th>Reference</th>
                  <th>Note</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Cost</th>
                  <th>Purchased</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={7} rows={6} />
                ) : purchases.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        icon="add_shopping_cart"
                        title="No purchases found"
                        description="Record what you buy from suppliers like Shell or UniPin to build your purchase history."
                        action={
                          <button type="button" className="btn-primary" onClick={openCreate}>
                            <Icon name="add_shopping_cart" />
                            New purchase
                          </button>
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  purchases.map((purchase) => (
                    <tr key={purchase.id}>
                      <td className="font-label text-label-md text-primary-text whitespace-nowrap">
                        {purchase.supplier}
                      </td>
                      <td className="text-secondary-text">{purchase.reference || "—"}</td>
                      <td className="max-w-[280px] truncate text-secondary-text" title={purchase.note ?? undefined}>
                        {purchase.note || "—"}
                      </td>
                      <td className="text-right tabular-nums text-secondary-text whitespace-nowrap">
                        {formatBDT(purchase.amount)}
                      </td>
                      <td className="text-right tabular-nums font-label text-label-md text-primary-text whitespace-nowrap">
                        {formatBDT(purchase.cost)}
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">{formatDate(purchase.purchased_at)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-xs">
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => openEdit(purchase)}
                            aria-label={`Edit purchase from ${purchase.supplier}`}
                            title="Edit"
                          >
                            <Icon name="edit" />
                          </button>
                          <button
                            type="button"
                            className="btn-icon text-on-danger-container"
                            onClick={() => setDeleteTarget(purchase)}
                            aria-label={`Delete purchase from ${purchase.supplier}`}
                            title="Delete"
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
        title={editing ? "Edit purchase" : "New purchase"}
        description="Log the amount bought from a supplier and what it cost."
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="purchase-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Record purchase"}
            </button>
          </>
        }
      >
        <form id="purchase-form" className="flex flex-col gap-md" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
            <div>
              <label className="field-label" htmlFor="purchase-supplier">Supplier</label>
              <input
                id="purchase-supplier"
                className="input"
                list="purchase-supplier-options"
                value={form.supplier}
                onChange={(event) => updateForm("supplier", event.target.value)}
                maxLength={120}
                placeholder="e.g. Shell or UniPin"
                required
              />
              <datalist id="purchase-supplier-options">
                {SUPPLIER_SUGGESTIONS.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label" htmlFor="purchase-amount">Amount</label>
              <input
                id="purchase-amount"
                type="number"
                min={0.01}
                step="0.01"
                className="input"
                value={form.amount}
                onChange={(event) => updateForm("amount", event.target.value)}
                placeholder="0.00"
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="purchase-cost">Cost (৳)</label>
              <input
                id="purchase-cost"
                type="number"
                min={0.01}
                step="0.01"
                className="input"
                value={form.cost}
                onChange={(event) => updateForm("cost", event.target.value)}
                placeholder="0.00"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="purchase-reference">Reference (optional)</label>
              <input
                id="purchase-reference"
                className="input"
                value={form.reference}
                onChange={(event) => updateForm("reference", event.target.value)}
                maxLength={100}
                placeholder="Invoice / order number"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="purchase-date">Purchased on</label>
              <input
                id="purchase-date"
                type="date"
                className="input"
                value={form.purchasedAt}
                onChange={(event) => updateForm("purchasedAt", event.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="purchase-note">Note (optional)</label>
            <textarea
              id="purchase-note"
              className="textarea"
              value={form.note}
              onChange={(event) => updateForm("note", event.target.value)}
              maxLength={1000}
              placeholder="Anything worth remembering about this purchase…"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete purchase?"
        message={
          deleteTarget
            ? `${deleteTarget.supplier} · Amount ${formatBDT(deleteTarget.amount)} · Cost ${formatBDT(deleteTarget.cost)} on ${formatDate(deleteTarget.purchased_at)} will be permanently deleted.`
            : ""
        }
        confirmLabel="Delete purchase"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
