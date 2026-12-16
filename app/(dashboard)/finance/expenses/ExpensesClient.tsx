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
import type { Expense, ExpenseListResponse } from "@/lib/types";
import { formatBDT, formatDate, formatInputDate, formatNumber, toCsv } from "@/lib/utils";

const CATEGORIES = [
  "Ads",
  "Hosting",
  "Staff",
  "Software",
  "Logistics",
  "Utilities",
  "Rent",
  "Marketing",
  "Equipment",
  "Other",
] as const;

interface ExpenseFormState {
  title: string;
  category: string;
  amount: string;
  paymentMethod: string;
  vendor: string;
  reference: string;
  expenseDate: string;
  notes: string;
}

function emptyForm(): ExpenseFormState {
  return {
    title: "",
    category: "Other",
    amount: "",
    paymentMethod: "",
    vendor: "",
    reference: "",
    expenseDate: formatInputDate(new Date().toISOString()),
    notes: "",
  };
}

export function ExpensesClient() {
  const { toast } = useToast();
  usePageTitle("Expenses");

  const [searchInput, setSearchInput] = useState("");
  const [category, setCategory] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<ExpenseListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState<ExpenseFormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<ExpenseListResponse>(
          `/admin/finance/expenses${buildQuery({
            search: search || undefined,
            category,
            from: from || undefined,
            to: to || undefined,
            page,
            limit: 20,
          })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load expenses.");
      } finally {
        setLoading(false);
      }
    },
    [search, category, from, to, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, category, from, to]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setModalOpen(true);
  }

  function openEdit(expense: Expense) {
    setEditing(expense);
    setForm({
      title: expense.title,
      category: expense.category,
      amount: String(expense.amount),
      paymentMethod: expense.payment_method ?? "",
      vendor: expense.vendor ?? "",
      reference: expense.reference ?? "",
      expenseDate: formatInputDate(expense.expense_date),
      notes: expense.notes ?? "",
    });
    setModalOpen(true);
  }

  function updateForm<K extends keyof ExpenseFormState>(key: K, value: ExpenseFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (form.title.trim().length < 2) {
      toast("Expense title must be at least 2 characters.", "error");
      return;
    }
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Expense amount must be greater than zero.", "error");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category,
        amount,
        paymentMethod: form.paymentMethod.trim() || null,
        vendor: form.vendor.trim() || null,
        reference: form.reference.trim() || null,
        expenseDate: form.expenseDate || undefined,
        notes: form.notes.trim() || null,
      };
      if (editing) {
        await apiFetch(`/admin/finance/expenses/${editing.id}`, { method: "PATCH", json: payload });
        toast("Expense updated.");
      } else {
        await apiFetch("/admin/finance/expenses", { method: "POST", json: payload });
        toast("Expense recorded.");
      }
      setModalOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save the expense.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/finance/expenses/${deleteTarget.id}`, { method: "DELETE" });
      toast("Expense deleted.");
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete the expense.", "error");
    } finally {
      setDeleting(false);
    }
  }

  function exportCsv() {
    if (!result) return;
    const csv = toCsv(
      result.data.map((row) => ({
        title: row.title,
        category: row.category,
        amount: row.amount,
        paymentMethod: row.payment_method ?? "",
        vendor: row.vendor ?? "",
        reference: row.reference ?? "",
        expenseDate: row.expense_date,
        notes: row.notes ?? "",
      })),
      [
        { key: "title", label: "Title" },
        { key: "category", label: "Category" },
        { key: "amount", label: "Amount" },
        { key: "paymentMethod", label: "Payment method" },
        { key: "vendor", label: "Vendor" },
        { key: "reference", label: "Reference" },
        { key: "expenseDate", label: "Date" },
        { key: "notes", label: "Notes" },
      ],
    );
    downloadCsv("expenses.csv", csv);
  }

  const expenses = result?.data ?? [];
  const stats = result?.stats;
  const topCategory = stats?.byCategory[0];

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Expenses"
        subtitle="Track operating costs so profit & loss reflects the real business."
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
              <Icon name="add" />
              New expense
            </button>
          </>
        }
      />

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard label="Expenses" value={stats ? formatNumber(stats.total) : "—"} icon="receipt_long" accent="violet" loading={loading && !result} />
        <StatCard label="Total recorded" value={stats ? formatBDT(stats.totalAmount, { compact: true }) : "—"} icon="payments" accent="info" loading={loading && !result} />
        <StatCard label="This month" value={stats ? formatBDT(stats.thisMonth, { compact: true }) : "—"} icon="calendar_today" accent="warning" loading={loading && !result} />
        <StatCard label="Top category" value={topCategory ? topCategory.category : "—"} icon="analytics" accent="lime" hint={topCategory ? formatBDT(topCategory.amount) : undefined} loading={loading && !result} />
      </section>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[1fr_170px_150px_150px] gap-sm">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search title, vendor, reference or notes…"
            className="input pl-9"
            aria-label="Search expenses"
          />
        </div>
        <select className="select" value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Filter by category">
          <option value="all">All categories</option>
          {CATEGORIES.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <input type="date" className="input" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="From date" />
        <input type="date" className="input" value={to} onChange={(event) => setTo(event.target.value)} aria-label="To date" />
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Expense</th>
                  <th>Category</th>
                  <th className="text-right">Amount</th>
                  <th>Vendor / reference</th>
                  <th>Date</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={6} rows={6} />
                ) : expenses.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        icon="receipt_long"
                        title="No expenses found"
                        description="Record ads, hosting, salaries and other operating costs here."
                        action={
                          <button type="button" className="btn-primary" onClick={openCreate}>
                            <Icon name="add" />
                            New expense
                          </button>
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  expenses.map((expense) => (
                    <tr key={expense.id}>
                      <td className="max-w-[260px]">
                        <p className="truncate font-label text-label-md text-primary-text">{expense.title}</p>
                        {expense.notes ? (
                          <p className="truncate font-body text-body-sm text-secondary-text">{expense.notes}</p>
                        ) : null}
                      </td>
                      <td>
                        <span className="badge-violet">{expense.category}</span>
                      </td>
                      <td className="text-right tabular-nums font-label text-label-md text-primary-text">
                        {formatBDT(expense.amount)}
                      </td>
                      <td className="max-w-[200px]">
                        <p className="truncate font-body text-body-sm text-primary-text">{expense.vendor || "—"}</p>
                        <p className="truncate font-mono text-mono-sm text-secondary-text">
                          {expense.reference || expense.payment_method || "—"}
                        </p>
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">{formatDate(expense.expense_date)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-xs">
                          <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(expense)}>
                            <Icon name="edit" />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                            onClick={() => setDeleteTarget(expense)}
                            aria-label={`Delete ${expense.title}`}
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
        title={editing ? "Edit expense" : "New expense"}
        description="Operating costs count against net profit in the profit & loss statement."
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="expense-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Record expense"}
            </button>
          </>
        }
      >
        <form id="expense-form" className="flex flex-col gap-md" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-md">
            <div>
              <label className="field-label" htmlFor="expense-title">Title</label>
              <input
                id="expense-title"
                className="input"
                value={form.title}
                onChange={(event) => updateForm("title", event.target.value)}
                maxLength={150}
                placeholder="e.g. Facebook ads — December"
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="expense-category">Category</label>
              <select
                id="expense-category"
                className="select"
                value={form.category}
                onChange={(event) => updateForm("category", event.target.value)}
              >
                {CATEGORIES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-md">
            <div>
              <label className="field-label" htmlFor="expense-amount">Amount (৳)</label>
              <input
                id="expense-amount"
                type="number"
                min={0.01}
                step="0.01"
                className="input"
                value={form.amount}
                onChange={(event) => updateForm("amount", event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="expense-date">Date</label>
              <input
                id="expense-date"
                type="date"
                className="input"
                value={form.expenseDate}
                onChange={(event) => updateForm("expenseDate", event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="expense-method">Payment method</label>
              <input
                id="expense-method"
                className="input"
                value={form.paymentMethod}
                onChange={(event) => updateForm("paymentMethod", event.target.value)}
                maxLength={60}
                placeholder="bKash, bank…"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="expense-reference">Reference</label>
              <input
                id="expense-reference"
                className="input"
                value={form.reference}
                onChange={(event) => updateForm("reference", event.target.value)}
                maxLength={100}
                placeholder="Invoice no."
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="expense-vendor">Vendor</label>
            <input
              id="expense-vendor"
              className="input"
              value={form.vendor}
              onChange={(event) => updateForm("vendor", event.target.value)}
              maxLength={120}
              placeholder="Who was paid"
            />
          </div>

          <div>
            <label className="field-label" htmlFor="expense-notes">Notes</label>
            <textarea
              id="expense-notes"
              className="textarea"
              value={form.notes}
              onChange={(event) => updateForm("notes", event.target.value)}
              maxLength={1000}
              placeholder="Optional details…"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete expense?"
        message={`“${deleteTarget?.title ?? ""}” will be permanently deleted and removed from profit & loss.`}
        confirmLabel="Delete expense"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
