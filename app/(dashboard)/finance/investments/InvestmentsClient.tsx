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
import type { Investment, InvestmentListResponse } from "@/lib/types";
import { cn, formatBDT, formatDate, formatInputDate, formatNumber, toCsv } from "@/lib/utils";

const TYPES = ["capital", "equity", "loan", "other"] as const;
const STATUSES = ["active", "returned", "withdrawn"] as const;

interface InvestmentFormState {
  investorName: string;
  amount: string;
  investmentType: (typeof TYPES)[number];
  status: (typeof STATUSES)[number];
  expectedReturn: string;
  investedAt: string;
  notes: string;
}

function emptyForm(): InvestmentFormState {
  return {
    investorName: "",
    amount: "",
    investmentType: "capital",
    status: "active",
    expectedReturn: "",
    investedAt: formatInputDate(new Date().toISOString()),
    notes: "",
  };
}

function statusBadge(status: string) {
  if (status === "active") return "badge-success";
  if (status === "returned") return "badge-info";
  return "badge-neutral";
}

export function InvestmentsClient() {
  const { toast } = useToast();
  usePageTitle("Investments");

  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<InvestmentListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Investment | null>(null);
  const [form, setForm] = useState<InvestmentFormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Investment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<InvestmentListResponse>(
          `/admin/finance/investments${buildQuery({
            search: search || undefined,
            status,
            type,
            page,
            limit: 20,
          })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load investments.");
      } finally {
        setLoading(false);
      }
    },
    [search, status, type, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, status, type]);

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

  function openEdit(investment: Investment) {
    setEditing(investment);
    setForm({
      investorName: investment.investor_name,
      amount: String(investment.amount),
      investmentType: investment.investment_type,
      status: investment.status,
      expectedReturn:
        investment.expected_return === null || investment.expected_return === undefined
          ? ""
          : String(investment.expected_return),
      investedAt: formatInputDate(investment.invested_at),
      notes: investment.notes ?? "",
    });
    setModalOpen(true);
  }

  function updateForm<K extends keyof InvestmentFormState>(key: K, value: InvestmentFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (form.investorName.trim().length < 2) {
      toast("Investor name must be at least 2 characters.", "error");
      return;
    }
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Investment amount must be greater than zero.", "error");
      return;
    }
    let expectedReturn: number | null = null;
    if (form.expectedReturn.trim() !== "") {
      expectedReturn = Number(form.expectedReturn);
      if (!Number.isFinite(expectedReturn) || expectedReturn < 0) {
        toast("Expected return must be zero or greater, or left empty.", "error");
        return;
      }
    }
    setSaving(true);
    try {
      const payload = {
        investorName: form.investorName.trim(),
        amount,
        investmentType: form.investmentType,
        status: form.status,
        expectedReturn,
        investedAt: form.investedAt || undefined,
        notes: form.notes.trim() || null,
      };
      if (editing) {
        await apiFetch(`/admin/finance/investments/${editing.id}`, { method: "PATCH", json: payload });
        toast("Investment updated.");
      } else {
        await apiFetch("/admin/finance/investments", { method: "POST", json: payload });
        toast("Investment recorded.");
      }
      setModalOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save the investment.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/finance/investments/${deleteTarget.id}`, { method: "DELETE" });
      toast("Investment deleted.");
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete the investment.", "error");
    } finally {
      setDeleting(false);
    }
  }

  function exportCsv() {
    if (!result) return;
    const csv = toCsv(
      result.data.map((row) => ({
        investor: row.investor_name,
        amount: row.amount,
        type: row.investment_type,
        status: row.status,
        expectedReturn: row.expected_return ?? "",
        investedAt: row.invested_at,
        notes: row.notes ?? "",
      })),
      [
        { key: "investor", label: "Investor" },
        { key: "amount", label: "Amount" },
        { key: "type", label: "Type" },
        { key: "status", label: "Status" },
        { key: "expectedReturn", label: "Expected return" },
        { key: "investedAt", label: "Invested at" },
        { key: "notes", label: "Notes" },
      ],
    );
    downloadCsv("investments.csv", csv);
  }

  const investments = result?.data ?? [];
  const stats = result?.stats;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Investments"
        subtitle="Capital put into the business by investors and its current status."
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
              New investment
            </button>
          </>
        }
      />

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard label="Investors" value={stats ? formatNumber(stats.investors) : "—"} icon="group" accent="violet" loading={loading && !result} />
        <StatCard label="Total invested" value={stats ? formatBDT(stats.totalInvested, { compact: true }) : "—"} icon="savings" accent="info" loading={loading && !result} />
        <StatCard label="Active capital" value={stats ? formatBDT(stats.activeInvested, { compact: true }) : "—"} icon="trending_up" accent="lime" loading={loading && !result} />
        <StatCard label="Returned / withdrawn" value={stats ? formatBDT(stats.returnedAmount + stats.withdrawnAmount, { compact: true }) : "—"} icon="account_balance_wallet" accent="warning" loading={loading && !result} />
      </section>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_170px_170px] gap-sm">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search investor or notes…"
            className="input pl-9"
            aria-label="Search investments"
          />
        </div>
        <select className="select" value={type} onChange={(event) => setType(event.target.value)} aria-label="Filter by type">
          <option value="all">All types</option>
          {TYPES.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        <select className="select" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          {STATUSES.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Investor</th>
                  <th>Type</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Expected return</th>
                  <th>Status</th>
                  <th>Invested</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={7} rows={6} />
                ) : investments.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        icon="savings"
                        title="No investments recorded"
                        description="Add investor capital to track funding and returns."
                        action={
                          <button type="button" className="btn-primary" onClick={openCreate}>
                            <Icon name="add" />
                            New investment
                          </button>
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  investments.map((investment) => (
                    <tr key={investment.id}>
                      <td className="max-w-[240px]">
                        <p className="truncate font-label text-label-md text-primary-text">{investment.investor_name}</p>
                        {investment.notes ? (
                          <p className="truncate font-body text-body-sm text-secondary-text">{investment.notes}</p>
                        ) : null}
                      </td>
                      <td>
                        <span className="badge-violet capitalize">{investment.investment_type}</span>
                      </td>
                      <td className="text-right tabular-nums font-label text-label-md text-primary-text">
                        {formatBDT(investment.amount)}
                      </td>
                      <td className="text-right tabular-nums text-secondary-text">
                        {investment.expected_return === null ? "—" : formatBDT(investment.expected_return)}
                      </td>
                      <td>
                        <span className={cn("badge capitalize", statusBadge(investment.status))}>{investment.status}</span>
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">{formatDate(investment.invested_at)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-xs">
                          <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(investment)}>
                            <Icon name="edit" />
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                            onClick={() => setDeleteTarget(investment)}
                            aria-label={`Delete investment by ${investment.investor_name}`}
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
        title={editing ? "Edit investment" : "New investment"}
        description="Track who funded the business and how that funding is classified."
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="investment-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Record investment"}
            </button>
          </>
        }
      >
        <form id="investment-form" className="flex flex-col gap-md" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="investment-investor">Investor name</label>
              <input
                id="investment-investor"
                className="input"
                value={form.investorName}
                onChange={(event) => updateForm("investorName", event.target.value)}
                maxLength={120}
                placeholder="Full name or company"
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="investment-amount">Amount (৳)</label>
              <input
                id="investment-amount"
                type="number"
                min={0.01}
                step="0.01"
                className="input"
                value={form.amount}
                onChange={(event) => updateForm("amount", event.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-md">
            <div>
              <label className="field-label" htmlFor="investment-type">Type</label>
              <select
                id="investment-type"
                className="select"
                value={form.investmentType}
                onChange={(event) => updateForm("investmentType", event.target.value as InvestmentFormState["investmentType"])}
              >
                {TYPES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="investment-status">Status</label>
              <select
                id="investment-status"
                className="select"
                value={form.status}
                onChange={(event) => updateForm("status", event.target.value as InvestmentFormState["status"])}
              >
                {STATUSES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="investment-expected">Expected return (৳)</label>
              <input
                id="investment-expected"
                type="number"
                min={0}
                step="0.01"
                className="input"
                value={form.expectedReturn}
                onChange={(event) => updateForm("expectedReturn", event.target.value)}
                placeholder="Optional"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="investment-date">Invested on</label>
              <input
                id="investment-date"
                type="date"
                className="input"
                value={form.investedAt}
                onChange={(event) => updateForm("investedAt", event.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="investment-notes">Notes</label>
            <textarea
              id="investment-notes"
              className="textarea"
              value={form.notes}
              onChange={(event) => updateForm("notes", event.target.value)}
              maxLength={1000}
              placeholder="Terms, agreement reference or other details…"
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete investment?"
        message={`The investment by ${deleteTarget?.investor_name ?? ""} will be permanently deleted.`}
        confirmLabel="Delete investment"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
