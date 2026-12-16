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
  StatusBadge,
  TableLoading,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, buildQuery, useDebouncedValue, usePageTitle } from "@/lib/api";
import type {
  CheckTrxResponse,
  DuplicateTransactionsResponse,
  PaymentAccount,
  TransactionsResponse,
} from "@/lib/types";
import { cn, formatBDT, formatDateTime, formatNumber } from "@/lib/utils";

type TabKey = "transactions" | "accounts" | "verify";

const TABS: Array<{ key: TabKey; label: string; icon: "receipt_long" | "account_balance_wallet" | "verified" }> = [
  { key: "transactions", label: "Transactions", icon: "receipt_long" },
  { key: "accounts", label: "Receiving accounts", icon: "account_balance_wallet" },
  { key: "verify", label: "Verify TrxID", icon: "verified" },
];

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "submitted", label: "Submitted" },
  { value: "confirmed", label: "Confirmed" },
  { value: "delivered", label: "Delivered" },
  { value: "rejected", label: "Rejected" },
  { value: "failed", label: "Failed" },
];

const METHOD_OPTIONS = [
  { value: "", label: "All methods" },
  { value: "bkash", label: "bKash" },
  { value: "nagad", label: "Nagad" },
  { value: "bank", label: "Bank" },
];

const ACCOUNT_TYPES = ["personal", "agent", "merchant", "business"];

interface AccountFormState {
  method: "bkash" | "nagad" | "bank";
  accountNumber: string;
  accountName: string;
  accountType: string;
  instructions: string;
  isActive: boolean;
  displayOrder: string;
}

const EMPTY_ACCOUNT: AccountFormState = {
  method: "bkash",
  accountNumber: "",
  accountName: "",
  accountType: "personal",
  instructions: "",
  isActive: true,
  displayOrder: "0",
};

export function PaymentsClient() {
  const { toast } = useToast();
  usePageTitle("Payments");
  const [tab, setTab] = useState<TabKey>("transactions");

  // Transactions
  const [txStatus, setTxStatus] = useState("all");
  const [txMethod, setTxMethod] = useState("");
  const [txSearchInput, setTxSearchInput] = useState("");
  const [txPage, setTxPage] = useState(1);
  const txSearch = useDebouncedValue(txSearchInput.trim(), 350);
  const [transactions, setTransactions] = useState<TransactionsResponse | null>(null);
  const [txLoading, setTxLoading] = useState(true);
  const [txError, setTxError] = useState<string | null>(null);

  // Accounts
  const [accounts, setAccounts] = useState<PaymentAccount[] | null>(null);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentAccount | null>(null);
  const [form, setForm] = useState<AccountFormState>(EMPTY_ACCOUNT);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PaymentAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Verify
  const [trxInput, setTrxInput] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<CheckTrxResponse | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateTransactionsResponse | null>(null);
  const [duplicatesLoading, setDuplicatesLoading] = useState(false);
  const [duplicatesError, setDuplicatesError] = useState<string | null>(null);

  const loadTransactions = useCallback(async () => {
    setTxLoading(true);
    setTxError(null);
    try {
      const data = await apiFetch<TransactionsResponse>(
        `/admin/payments/transactions${buildQuery({
          status: txStatus,
          paymentMethod: txMethod || undefined,
          search: txSearch || undefined,
          page: txPage,
          limit: 20,
        })}`,
      );
      setTransactions(data);
    } catch (err) {
      setTxError(err instanceof Error ? err.message : "Unable to load transactions.");
    } finally {
      setTxLoading(false);
    }
  }, [txStatus, txMethod, txSearch, txPage]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    setTxPage(1);
  }, [txStatus, txMethod, txSearch]);

  const loadAccounts = useCallback(async (silent = false) => {
    if (!silent) setAccountsLoading(true);
    setAccountsError(null);
    try {
      const data = await apiFetch<PaymentAccount[]>("/admin/payments/accounts");
      setAccounts(data ?? []);
    } catch (err) {
      setAccountsError(err instanceof Error ? err.message : "Unable to load payment accounts.");
    } finally {
      setAccountsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const loadDuplicates = useCallback(async () => {
    setDuplicatesLoading(true);
    setDuplicatesError(null);
    try {
      const data = await apiFetch<DuplicateTransactionsResponse>("/admin/payments/duplicates");
      setDuplicates(data);
    } catch (err) {
      setDuplicatesError(err instanceof Error ? err.message : "Unable to check duplicates.");
    } finally {
      setDuplicatesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "verify") void loadDuplicates();
  }, [tab, loadDuplicates]);

  useEffect(() => {
    const handler = () => {
      void loadTransactions();
      void loadAccounts(true);
      if (tab === "verify") void loadDuplicates();
    };
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [loadTransactions, loadAccounts, loadDuplicates, tab]);

  function refresh() {
    if (tab === "transactions") void loadTransactions();
    else if (tab === "accounts") void loadAccounts();
    else {
      void loadDuplicates();
      setCheckResult(null);
    }
  }

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_ACCOUNT, displayOrder: String(accounts?.length ?? 0) });
    setModalOpen(true);
  }

  function openEdit(account: PaymentAccount) {
    setEditing(account);
    setForm({
      method: account.method,
      accountNumber: account.account_number,
      accountName: account.account_name ?? "",
      accountType: account.account_type,
      instructions: account.instructions ?? "",
      isActive: account.is_active,
      displayOrder: String(account.display_order ?? 0),
    });
    setModalOpen(true);
  }

  function updateForm<K extends keyof AccountFormState>(key: K, value: AccountFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const number = form.accountNumber.trim();
    if (number.length < 4) {
      toast("Account number must be at least 4 characters.", "error");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        method: form.method,
        accountNumber: number,
        accountName: form.accountName.trim() || undefined,
        accountType: form.accountType,
        instructions: form.instructions.trim() || undefined,
        isActive: form.isActive,
        displayOrder: Math.max(0, Math.trunc(Number(form.displayOrder) || 0)),
      };
      if (editing) {
        await apiFetch(`/admin/payments/accounts/${editing.id}`, { method: "PATCH", json: payload });
        toast("Payment account updated.");
      } else {
        await apiFetch("/admin/payments/accounts", { method: "POST", json: payload });
        toast("Payment account created.");
      }
      setModalOpen(false);
      await loadAccounts(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save payment account.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleAccount(account: PaymentAccount) {
    setBusyId(account.id);
    try {
      await apiFetch(
        `/admin/payments/accounts/${account.id}/${account.is_active ? "deactivate" : "activate"}`,
        { method: "POST", json: {} },
      );
      toast(account.is_active ? "Account deactivated." : "Account activated.");
      await loadAccounts(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to update account.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function moveAccount(account: PaymentAccount, direction: -1 | 1) {
    if (!accounts) return;
    const sorted = [...accounts].sort(
      (a, b) => a.display_order - b.display_order || a.created_at.localeCompare(b.created_at),
    );
    const index = sorted.findIndex((item) => item.id === account.id);
    const target = index + direction;
    if (target < 0 || target >= sorted.length) return;
    [sorted[index], sorted[target]] = [sorted[target], sorted[index]];
    const items = sorted.map((item, i) => ({ id: item.id, displayOrder: i }));
    setBusyId(account.id);
    try {
      await apiFetch("/admin/payments/accounts/reorder", { method: "POST", json: { items } });
      await loadAccounts(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to reorder accounts.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/payments/accounts/${deleteTarget.id}`, { method: "DELETE" });
      toast("Payment account deleted.");
      setDeleteTarget(null);
      await loadAccounts(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete account.", "error");
    } finally {
      setDeleting(false);
    }
  }

  async function checkTrx(event: FormEvent) {
    event.preventDefault();
    const value = trxInput.trim();
    if (!value) {
      toast("Enter a transaction ID to verify.", "error");
      return;
    }
    setChecking(true);
    setCheckResult(null);
    try {
      const result = await apiFetch<CheckTrxResponse>(
        `/admin/payments/check-trx${buildQuery({ trxId: value })}`,
      );
      setCheckResult(result);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to verify transaction.", "error");
    } finally {
      setChecking(false);
    }
  }

  const accountItems = [...(accounts ?? [])].sort(
    (a, b) => a.display_order - b.display_order || a.created_at.localeCompare(b.created_at),
  );
  const transactionsList = transactions?.data ?? [];

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Payments"
        subtitle="Verify customer transactions, manage receiving numbers and guard against duplicate TrxIDs."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={refresh}>
              <Icon name="refresh" className={txLoading || accountsLoading ? "animate-spin" : undefined} />
              Refresh
            </button>
            {tab === "accounts" ? (
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Icon name="add" />
                Add account
              </button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-xs border-b border-border">
        {TABS.map((item) => (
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

      {tab === "transactions" ? (
        <>
          <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_180px_180px] gap-sm">
            <div className="relative">
              <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
              <input
                type="search"
                value={txSearchInput}
                onChange={(event) => setTxSearchInput(event.target.value)}
                placeholder="Search order number, TrxID or sender number…"
                className="input pl-9"
                aria-label="Search transactions"
              />
            </div>
            <select
              className="select"
              value={txStatus}
              onChange={(event) => setTxStatus(event.target.value)}
              aria-label="Filter by status"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              className="select"
              value={txMethod}
              onChange={(event) => setTxMethod(event.target.value)}
              aria-label="Filter by method"
            >
              {METHOD_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {txError && !transactions ? (
            <ErrorState message={txError} onRetry={() => void loadTransactions()} />
          ) : (
            <div className="table-shell">
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Transaction</th>
                      <th>Sender</th>
                      <th className="text-right">Amount</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {txLoading && !transactions ? (
                      <TableLoading cols={7} rows={6} />
                    ) : transactionsList.length === 0 ? (
                      <tr>
                        <td colSpan={7}>
                          <EmptyState
                            icon="payments"
                            title="No transactions found"
                            description="Submitted payments with a TrxID will appear here."
                          />
                        </td>
                      </tr>
                    ) : (
                      transactionsList.map((tx) => (
                        <tr key={tx.id}>
                          <td>
                            <Link
                              href={`/orders/${tx.id}`}
                              className="font-mono text-mono-sm text-acid-lime hover:underline"
                            >
                              {tx.order_number}
                            </Link>
                            <p className="font-body text-body-sm text-secondary-text truncate max-w-[180px]">
                              {tx.product_name}
                            </p>
                          </td>
                          <td>
                            <p className="font-label text-label-md text-primary-text capitalize">
                              {tx.payment_method || "—"}
                            </p>
                            <p className="font-mono text-mono-sm text-secondary-text">{tx.payment_id || "—"}</p>
                          </td>
                          <td className="font-mono text-mono-sm text-secondary-text">{tx.sender_number || "—"}</td>
                          <td className="text-right font-label text-label-md text-primary-text tabular-nums">
                            {formatBDT(Number(tx.amount) || 0)}
                          </td>
                          <td>
                            <StatusBadge status={tx.status} method={tx.payment_method ?? undefined} />
                          </td>
                          <td className="whitespace-nowrap text-secondary-text">{formatDateTime(tx.created_at)}</td>
                          <td>
                            <Link href={`/orders/${tx.id}`} className="btn-secondary btn-sm">
                              Open
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {transactions ? (
                <Pagination
                  page={transactions.pagination.page}
                  limit={transactions.pagination.limit}
                  total={transactions.pagination.total}
                  onPageChange={(next) => {
                    if (next >= 1) setTxPage(next);
                  }}
                />
              ) : null}
            </div>
          )}
        </>
      ) : null}

      {tab === "accounts" ? (
        accountsError && !accounts ? (
          <ErrorState message={accountsError} onRetry={() => void loadAccounts()} />
        ) : accountsLoading && !accounts ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="card card-pad flex flex-col gap-sm">
                <div className="skeleton h-4 w-1/3" />
                <div className="skeleton h-6 w-1/2" />
                <div className="skeleton h-3 w-2/3" />
              </div>
            ))}
          </div>
        ) : accountItems.length === 0 ? (
          <div className="card card-pad">
            <EmptyState
              icon="account_balance_wallet"
              title="No receiving accounts yet"
              description="Add bKash, Nagad or bank receiving numbers so customers know where to send payments."
              action={
                <button type="button" className="btn-primary" onClick={openCreate}>
                  <Icon name="add" />
                  Add account
                </button>
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
            {accountItems.map((account, index) => (
              <article key={account.id} className="card card-pad flex flex-col gap-sm">
                <div className="flex items-start justify-between gap-sm">
                  <div className="flex items-center gap-sm min-w-0">
                    <span className="w-9 h-9 rounded bg-violet-container border border-voltage-violet text-on-violet-container flex items-center justify-center shrink-0">
                      <Icon name={account.method === "bank" ? "account_balance" : "payments"} />
                    </span>
                    <div className="min-w-0">
                      <p className="font-mono text-title-md text-primary-text break-all">{account.account_number}</p>
                      <p className="font-body text-body-sm text-secondary-text truncate">
                        {account.account_name || "No account name"} · {account.account_type}
                      </p>
                    </div>
                  </div>
                  <span className={cn("badge", account.is_active ? "badge-success" : "badge-neutral")}>
                    {account.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-xs">
                  <span className="badge-violet capitalize">{account.method}</span>
                  <span className="badge-neutral">Order #{account.display_order}</span>
                </div>
                {account.instructions ? (
                  <p className="font-body text-body-sm text-secondary-text whitespace-pre-line">{account.instructions}</p>
                ) : null}
                <div className="mt-auto pt-sm border-t border-border flex flex-wrap items-center gap-xs">
                  <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(account)}>
                    <Icon name="edit" />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => void toggleAccount(account)}
                    disabled={busyId === account.id}
                  >
                    <Icon name={account.is_active ? "visibility_off" : "visibility"} />
                    {account.is_active ? "Deactivate" : "Activate"}
                  </button>
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      className="btn-icon w-8 h-8"
                      onClick={() => void moveAccount(account, -1)}
                      disabled={index === 0 || busyId === account.id}
                      aria-label="Move account up"
                    >
                      <Icon name="arrow_upward" />
                    </button>
                    <button
                      type="button"
                      className="btn-icon w-8 h-8"
                      onClick={() => void moveAccount(account, 1)}
                      disabled={index === accountItems.length - 1 || busyId === account.id}
                      aria-label="Move account down"
                    >
                      <Icon name="arrow_downward" />
                    </button>
                    <button
                      type="button"
                      className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                      onClick={() => setDeleteTarget(account)}
                      aria-label="Delete account"
                    >
                      <Icon name="delete" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : null}

      {tab === "verify" ? (
        <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_1fr] gap-md">
          <article className="card card-pad flex flex-col gap-md">
            <div>
              <h2 className="section-title">Verify a transaction ID</h2>
              <p className="section-subtitle">
                Check whether a TrxID has already been used on another order before confirming payment.
              </p>
            </div>
            <form onSubmit={checkTrx} className="flex flex-col sm:flex-row gap-sm">
              <div className="relative flex-1">
                <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
                <input
                  className="input pl-9 font-mono"
                  value={trxInput}
                  onChange={(event) => setTrxInput(event.target.value)}
                  placeholder="e.g. BKA8F2K9L1"
                  maxLength={100}
                  aria-label="Transaction ID"
                />
              </div>
              <button type="submit" className="btn-primary" disabled={checking}>
                <Icon name="verified" />
                {checking ? "Checking…" : "Check TrxID"}
              </button>
            </form>

            {checkResult ? (
              checkResult.used && checkResult.order ? (
                <div className="rounded border border-warning/40 bg-warning-container p-md flex flex-col gap-sm">
                  <p className="font-label text-label-md text-on-warning-container">
                    This TrxID is already used on an order.
                  </p>
                  <div className="font-body text-body-sm text-on-warning-container/90 grid grid-cols-1 sm:grid-cols-2 gap-xs">
                    <span>Order: <strong>{checkResult.order.order_number}</strong></span>
                    <span>Status: <strong className="capitalize">{checkResult.order.status}</strong></span>
                    <span>Amount: <strong>{formatBDT(Number(checkResult.order.amount) || 0)}</strong></span>
                    <span>Player: <strong>{checkResult.order.player_id || "—"}</strong></span>
                  </div>
                  <Link href={`/orders/${checkResult.order.id}`} className="btn-secondary btn-sm self-start">
                    <Icon name="open_in_new" />
                    Open order
                  </Link>
                </div>
              ) : (
                <div className="rounded border border-success/30 bg-success-container p-md">
                  <p className="font-label text-label-md text-on-success-container">
                    This TrxID has not been used on any order yet.
                  </p>
                </div>
              )
            ) : null}
          </article>

          <article className="card card-pad flex flex-col gap-md">
            <div className="flex items-start justify-between gap-sm">
              <div>
                <h2 className="section-title">Duplicate TrxID check</h2>
                <p className="section-subtitle">Any transaction IDs attached to more than one order.</p>
              </div>
              <button type="button" className="btn-secondary btn-sm" onClick={() => void loadDuplicates()} disabled={duplicatesLoading}>
                <Icon name="refresh" className={duplicatesLoading ? "animate-spin" : undefined} />
                Scan
              </button>
            </div>

            {duplicatesError ? (
              <p className="font-body text-body-sm text-danger">{duplicatesError}</p>
            ) : duplicatesLoading && !duplicates ? (
              <div className="flex flex-col gap-sm">
                <div className="skeleton h-4 w-1/2" />
                <div className="skeleton h-4 w-2/3" />
              </div>
            ) : duplicates ? (
              <>
                <div className="grid grid-cols-2 gap-sm">
                  <StatCard label="Duplicate TrxIDs" value={formatNumber(duplicates.count)} icon="warning" accent={duplicates.count > 0 ? "warning" : "lime"} />
                  <StatCard label="Affected orders" value={formatNumber(duplicates.duplicates.reduce((sum, item) => sum + item.count, 0))} icon="receipt_long" accent="info" />
                </div>
                {duplicates.duplicates.length === 0 ? (
                  <div className="rounded border border-success/30 bg-success-container p-md">
                    <p className="font-label text-label-md text-on-success-container">No duplicate transactions found.</p>
                  </div>
                ) : (
                  <ul className="flex flex-col gap-sm max-h-[420px] overflow-y-auto">
                    {duplicates.duplicates.map((group) => (
                      <li key={group.trxId} className="rounded border border-border bg-midnight-ink p-sm">
                        <div className="flex items-center justify-between gap-sm">
                          <span className="font-mono text-mono-md text-primary-text">{group.trxId}</span>
                          <span className="badge-warning">{group.count} orders</span>
                        </div>
                        <ul className="mt-sm flex flex-col gap-xs">
                          {group.orders.map((order) => (
                            <li key={order.id} className="flex items-center justify-between gap-sm">
                              <Link href={`/orders/${order.id}`} className="font-mono text-mono-sm text-acid-lime hover:underline">
                                {order.order_number}
                              </Link>
                              <span className="font-body text-body-sm text-secondary-text">
                                {formatBDT(Number(order.amount) || 0)} · {order.status}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : null}
          </article>
        </div>
      ) : null}

      <Modal
        open={modalOpen}
        onClose={() => (saving ? undefined : setModalOpen(false))}
        title={editing ? "Edit payment account" : "Add payment account"}
        description="Customers will see active accounts on the checkout payment instructions."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="account-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Add account"}
            </button>
          </>
        }
      >
        <form id="account-form" className="flex flex-col gap-md" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="account-method">Method</label>
              <select
                id="account-method"
                className="select"
                value={form.method}
                onChange={(event) => updateForm("method", event.target.value as AccountFormState["method"])}
              >
                <option value="bkash">bKash</option>
                <option value="nagad">Nagad</option>
                <option value="bank">Bank</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="account-type">Account type</label>
              <select
                id="account-type"
                className="select"
                value={form.accountType}
                onChange={(event) => updateForm("accountType", event.target.value)}
              >
                {ACCOUNT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="account-number">Account number</label>
            <input
              id="account-number"
              className="input font-mono"
              value={form.accountNumber}
              onChange={(event) => updateForm("accountNumber", event.target.value)}
              placeholder="01XXXXXXXXX or bank account number"
              maxLength={50}
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="account-name">Account name (optional)</label>
            <input
              id="account-name"
              className="input"
              value={form.accountName}
              onChange={(event) => updateForm("accountName", event.target.value)}
              placeholder="Account holder or merchant name"
              maxLength={120}
            />
          </div>

          <div>
            <label className="field-label" htmlFor="account-instructions">Payment instructions (optional)</label>
            <textarea
              id="account-instructions"
              className="textarea"
              value={form.instructions}
              onChange={(event) => updateForm("instructions", event.target.value)}
              placeholder="e.g. Send money, then submit the TrxID on checkout."
              maxLength={1000}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="account-order">Display order</label>
              <input
                id="account-order"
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
                Active (shown to customers)
              </label>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete payment account?"
        message={`${deleteTarget?.account_number ?? ""} will be removed. Existing orders keep their payment history.`}
        confirmLabel="Delete account"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
