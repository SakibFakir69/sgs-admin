"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { Modal } from "@/components/ui/Modal";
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
import type { Package, Paginated, Purchase, PurchaseListResponse } from "@/lib/types";
import { cn, formatBDT, formatDate, formatInputDate, formatNumber, toCsv } from "@/lib/utils";

const STATUS_OPTIONS = [
  { value: "all", label: "All payment states" },
  { value: "unpaid", label: "Unpaid" },
  { value: "partial", label: "Partially paid" },
  { value: "paid", label: "Paid" },
];

interface PurchaseFormState {
  packageId: string;
  supplier: string;
  reference: string;
  quantity: string;
  unitCost: string;
  amountPaid: string;
  purchasedAt: string;
  note: string;
}

function emptyForm(): PurchaseFormState {
  return {
    packageId: "",
    supplier: "",
    reference: "",
    quantity: "1",
    unitCost: "",
    amountPaid: "0",
    purchasedAt: formatInputDate(new Date().toISOString()),
    note: "",
  };
}

function paymentBadge(status: string) {
  if (status === "paid") return "badge-success";
  if (status === "partial") return "badge-warning";
  return "badge-danger";
}

export function PurchasesClient() {
  const { toast } = useToast();
  usePageTitle("Purchases");

  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<PurchaseListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [packages, setPackages] = useState<Package[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<PurchaseFormState>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [paymentTarget, setPaymentTarget] = useState<Purchase | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [paymentNote, setPaymentNote] = useState("");
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    apiFetch<Paginated<Package>>("/admin/packages?limit=100")
      .then((data) => setPackages(data?.data ?? []))
      .catch(() => undefined);
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<PurchaseListResponse>(
          `/admin/finance/purchases${buildQuery({
            search: search || undefined,
            status,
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
    [search, status, from, to, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, status, from, to]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  const packageOptions = useMemo(
    () => [...packages].sort((a, b) => a.name.localeCompare(b.name)),
    [packages],
  );

  const computedTotal = useMemo(() => {
    const qty = Math.trunc(Number(form.quantity) || 0);
    const cost = Number(form.unitCost) || 0;
    return Math.max(0, qty) * Math.max(0, cost);
  }, [form.quantity, form.unitCost]);

  function updateForm<K extends keyof PurchaseFormState>(key: K, value: PurchaseFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function openCreate() {
    setForm(emptyForm());
    setCreateOpen(true);
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const quantity = Math.trunc(Number(form.quantity));
    const unitCost = Number(form.unitCost);
    const amountPaid = Number(form.amountPaid || 0);
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 500) {
      toast("Quantity must be between 1 and 500.", "error");
      return;
    }
    if (!Number.isFinite(unitCost) || unitCost < 0) {
      toast("Unit cost must be zero or greater.", "error");
      return;
    }
    if (!Number.isFinite(amountPaid) || amountPaid < 0) {
      toast("Amount paid must be zero or greater.", "error");
      return;
    }

    setSaving(true);
    try {
      await apiFetch("/admin/finance/purchases", {
        method: "POST",
        json: {
          packageId: form.packageId || undefined,
          supplier: form.supplier.trim() || undefined,
          reference: form.reference.trim() || undefined,
          note: form.note.trim() || undefined,
          quantity,
          unitCost,
          amountPaid,
          purchasedAt: form.purchasedAt || undefined,
        },
      });
      toast("Stock purchase recorded.");
      setCreateOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to record the purchase.", "error");
    } finally {
      setSaving(false);
    }
  }

  function openPayment(purchase: Purchase) {
    setPaymentTarget(purchase);
    setPaymentAmount(purchase.balance > 0 ? String(purchase.balance) : "");
    setPaymentMethod("");
    setPaymentNote("");
  }

  async function handlePayment(event: FormEvent) {
    event.preventDefault();
    if (!paymentTarget) return;
    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Enter a payment amount greater than zero.", "error");
      return;
    }
    if (amount > paymentTarget.balance + 0.009) {
      toast(`Payment cannot exceed the outstanding balance (${formatBDT(paymentTarget.balance)}).`, "error");
      return;
    }
    setPaying(true);
    try {
      await apiFetch(`/admin/finance/purchases/${paymentTarget.id}/payment`, {
        method: "POST",
        json: {
          amount,
          paymentMethod: paymentMethod.trim() || undefined,
          note: paymentNote.trim() || undefined,
        },
      });
      toast("Supplier payment recorded.");
      setPaymentTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to record the payment.", "error");
    } finally {
      setPaying(false);
    }
  }

  function exportCsv() {
    if (!result) return;
    const csv = toCsv(
      result.data.map((row) => ({
        id: row.id,
        package: row.package_name ?? "",
        supplier: row.supplier ?? "",
        reference: row.reference ?? "",
        quantity: row.quantity,
        unitCost: row.unit_cost,
        total: row.total_amount,
        paid: row.amount_paid,
        balance: row.balance,
        status: row.payment_status,
        purchasedAt: row.purchased_at,
      })),
      [
        { key: "package", label: "Package" },
        { key: "supplier", label: "Supplier" },
        { key: "reference", label: "Reference" },
        { key: "quantity", label: "Quantity" },
        { key: "unitCost", label: "Unit cost" },
        { key: "total", label: "Total" },
        { key: "paid", label: "Paid" },
        { key: "balance", label: "Balance" },
        { key: "status", label: "Payment status" },
        { key: "purchasedAt", label: "Purchased at" },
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
        subtitle="Record PIN stock bought from suppliers and track outstanding balances."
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
        <StatCard label="Total value" value={stats ? formatBDT(stats.totalAmount, { compact: true }) : "—"} icon="payments" accent="info" loading={loading && !result} />
        <StatCard label="Paid to suppliers" value={stats ? formatBDT(stats.totalPaid, { compact: true }) : "—"} icon="check_circle" accent="lime" loading={loading && !result} />
        <StatCard label="Outstanding" value={stats ? formatBDT(stats.totalBalance, { compact: true }) : "—"} icon="account_balance" accent={stats && stats.totalBalance > 0 ? "danger" : "violet"} hint={stats ? `${stats.unpaidCount} unpaid · ${stats.partialCount} partial` : undefined} loading={loading && !result} />
      </section>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_180px_150px_150px] gap-sm">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search supplier, reference, package or note…"
            className="input pl-9"
            aria-label="Search purchases"
          />
        </div>
        <select className="select" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by payment state">
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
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
                  <th>Package / supplier</th>
                  <th className="text-right">Quantity</th>
                  <th className="text-right">Unit cost</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Balance</th>
                  <th>Status</th>
                  <th>Purchased</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={8} rows={6} />
                ) : purchases.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        icon="add_shopping_cart"
                        title="No purchases found"
                        description="Record PIN stock purchases to track supplier balances and cost of goods."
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
                      <td className="max-w-[280px]">
                        <p className="truncate font-label text-label-md text-primary-text">
                          {purchase.package_name || "Unassigned package"}
                        </p>
                        <p className="truncate font-body text-body-sm text-secondary-text">
                          {purchase.supplier || "No supplier"}{purchase.game_name ? ` · ${purchase.game_name}` : ""}
                          {purchase.reference ? ` · ${purchase.reference}` : ""}
                        </p>
                      </td>
                      <td className="text-right tabular-nums">
                        {formatNumber(purchase.quantity)}
                        <span className="block font-body text-body-sm text-secondary-text">
                          {formatNumber(purchase.quantity_remaining)} left
                        </span>
                      </td>
                      <td className="text-right tabular-nums">{formatBDT(purchase.unit_cost)}</td>
                      <td className="text-right tabular-nums font-label text-label-md text-primary-text">
                        {formatBDT(purchase.total_amount)}
                      </td>
                      <td className={cn("text-right tabular-nums", purchase.balance > 0 ? "text-on-danger-container" : "text-secondary-text")}>
                        {formatBDT(purchase.balance)}
                        <span className="block font-body text-body-sm text-secondary-text">
                          {formatBDT(purchase.amount_paid)} paid
                        </span>
                      </td>
                      <td>
                        <span className={cn("badge capitalize", paymentBadge(purchase.payment_status))}>
                          {purchase.payment_status}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">{formatDate(purchase.purchased_at)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-xs">
                          {purchase.balance > 0 ? (
                            <button type="button" className="btn-lime btn-sm" onClick={() => openPayment(purchase)}>
                              <Icon name="payments" />
                              Pay
                            </button>
                          ) : null}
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
        open={createOpen}
        onClose={() => (saving ? undefined : setCreateOpen(false))}
        title="Record stock purchase"
        description="Adds PIN stock to inventory and records what you owe the supplier."
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="purchase-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : "Record purchase"}
            </button>
          </>
        }
      >
        <form id="purchase-form" className="flex flex-col gap-md" onSubmit={handleCreate}>
          <div>
            <label className="field-label" htmlFor="purchase-package">Package (optional)</label>
            <select
              id="purchase-package"
              className="select"
              value={form.packageId}
              onChange={(event) => updateForm("packageId", event.target.value)}
            >
              <option value="">Unassigned stock</option>
              {packageOptions.map((pkg) => (
                <option key={pkg.id} value={pkg.id}>{pkg.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="purchase-supplier">Supplier</label>
              <input
                id="purchase-supplier"
                className="input"
                value={form.supplier}
                onChange={(event) => updateForm("supplier", event.target.value)}
                maxLength={120}
                placeholder="e.g. Dhaka PIN House"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="purchase-reference">Reference</label>
              <input
                id="purchase-reference"
                className="input"
                value={form.reference}
                onChange={(event) => updateForm("reference", event.target.value)}
                maxLength={100}
                placeholder="Invoice / batch reference"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-md">
            <div>
              <label className="field-label" htmlFor="purchase-quantity">Quantity</label>
              <input
                id="purchase-quantity"
                type="number"
                min={1}
                max={500}
                className="input"
                value={form.quantity}
                onChange={(event) => updateForm("quantity", event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="purchase-unit-cost">Unit cost (৳)</label>
              <input
                id="purchase-unit-cost"
                type="number"
                min={0}
                step="0.01"
                className="input"
                value={form.unitCost}
                onChange={(event) => updateForm("unitCost", event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="purchase-paid">Amount paid (৳)</label>
              <input
                id="purchase-paid"
                type="number"
                min={0}
                step="0.01"
                className="input"
                value={form.amountPaid}
                onChange={(event) => updateForm("amountPaid", event.target.value)}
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

          <div className="rounded border border-border bg-midnight-ink p-sm flex items-center justify-between gap-sm">
            <span className="font-label text-label-md text-secondary-text">Purchase total</span>
            <span className="font-display text-headline-sm text-primary-text tabular-nums">{formatBDT(computedTotal)}</span>
          </div>

          <div>
            <label className="field-label" htmlFor="purchase-note">Note (optional)</label>
            <textarea
              id="purchase-note"
              className="textarea"
              value={form.note}
              onChange={(event) => updateForm("note", event.target.value)}
              maxLength={1000}
              placeholder="Anything worth remembering about this batch…"
            />
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(paymentTarget)}
        onClose={() => (paying ? undefined : setPaymentTarget(null))}
        title="Record supplier payment"
        description={paymentTarget ? `${paymentTarget.package_name || "Stock"} · outstanding ${formatBDT(paymentTarget.balance)}` : undefined}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setPaymentTarget(null)} disabled={paying}>
              Cancel
            </button>
            <button type="submit" form="payment-form" className="btn-primary" disabled={paying}>
              {paying ? "Saving…" : "Record payment"}
            </button>
          </>
        }
      >
        <form id="payment-form" className="flex flex-col gap-md" onSubmit={handlePayment}>
          <div>
            <label className="field-label" htmlFor="payment-amount">Amount (৳)</label>
            <input
              id="payment-amount"
              type="number"
              min={0.01}
              step="0.01"
              max={paymentTarget?.balance ?? undefined}
              className="input"
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
              required
            />
          </div>
          <div>
            <label className="field-label" htmlFor="payment-method">Payment method (optional)</label>
            <input
              id="payment-method"
              className="input"
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value)}
              maxLength={60}
              placeholder="bKash, bank transfer, cash…"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="payment-note">Note (optional)</label>
            <input
              id="payment-note"
              className="input"
              value={paymentNote}
              onChange={(event) => setPaymentNote(event.target.value)}
              maxLength={500}
              placeholder="Transaction reference"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
