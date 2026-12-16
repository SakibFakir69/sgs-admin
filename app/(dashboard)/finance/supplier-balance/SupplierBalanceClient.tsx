"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  PageHeader,
  StatCard,
  TableLoading,
} from "@/components/ui/Primitives";
import { apiFetch, downloadCsv, usePageTitle } from "@/lib/api";
import type { SupplierBalanceResponse } from "@/lib/types";
import { cn, formatBDT, formatDate, formatNumber, toCsv } from "@/lib/utils";

type SortKey = "balance" | "totalAmount" | "supplier";

export function SupplierBalanceClient() {
  usePageTitle("Supplier balance");

  const [data, setData] = useState<SupplierBalanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [onlyOutstanding, setOnlyOutstanding] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("balance");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<SupplierBalanceResponse>("/admin/finance/supplier-balance");
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load supplier balances.");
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

  const rows = useMemo(() => {
    const list = data?.data ?? [];
    const term = search.trim().toLowerCase();
    return list
      .filter((row) => !onlyOutstanding || row.balance > 0.009)
      .filter((row) => !term || row.supplier.toLowerCase().includes(term))
      .sort((a, b) => {
        if (sortKey === "supplier") return a.supplier.localeCompare(b.supplier);
        return b[sortKey] - a[sortKey];
      });
  }, [data, search, onlyOutstanding, sortKey]);

  function exportCsv() {
    if (!data) return;
    const csv = toCsv(
      rows.map((row) => ({
        supplier: row.supplier,
        purchases: row.purchases,
        totalAmount: row.totalAmount,
        totalPaid: row.totalPaid,
        balance: row.balance,
        lastPurchaseAt: row.lastPurchaseAt ?? "",
      })),
      [
        { key: "supplier", label: "Supplier" },
        { key: "purchases", label: "Purchases" },
        { key: "totalAmount", label: "Total purchased" },
        { key: "totalPaid", label: "Total paid" },
        { key: "balance", label: "Outstanding" },
        { key: "lastPurchaseAt", label: "Last purchase" },
      ],
    );
    downloadCsv("supplier-balances.csv", csv);
  }

  const totals = data?.totals;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Supplier balance"
        subtitle="What you still owe each supplier for PIN stock purchases."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-secondary" onClick={exportCsv} disabled={!data}>
              <Icon name="download" />
              Export
            </button>
            <Link href="/finance/purchases" className="btn-primary">
              <Icon name="add_shopping_cart" />
              Purchases
            </Link>
          </>
        }
      />

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard label="Suppliers" value={totals ? formatNumber(totals.suppliers) : "—"} icon="store" accent="violet" loading={loading && !data} />
        <StatCard label="With balance" value={totals ? formatNumber(totals.outstandingSuppliers) : "—"} icon="pending_actions" accent={totals && totals.outstandingSuppliers > 0 ? "warning" : "lime"} loading={loading && !data} />
        <StatCard label="Total purchased" value={totals ? formatBDT(totals.totalAmount, { compact: true }) : "—"} icon="receipt_long" accent="info" loading={loading && !data} />
        <StatCard label="Outstanding balance" value={totals ? formatBDT(totals.totalBalance, { compact: true }) : "—"} icon="account_balance" accent={totals && totals.totalBalance > 0 ? "danger" : "lime"} hint={totals ? `${formatBDT(totals.totalPaid, { compact: true })} paid` : undefined} loading={loading && !data} />
      </section>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_180px_180px_auto] gap-sm md:items-center">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search supplier…"
            className="input pl-9"
            aria-label="Search suppliers"
          />
        </div>
        <select className="select" value={sortKey} onChange={(event) => setSortKey(event.target.value as SortKey)} aria-label="Sort suppliers">
          <option value="balance">Sort by balance</option>
          <option value="totalAmount">Sort by purchased</option>
          <option value="supplier">Sort by name</option>
        </select>
        <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer md:px-sm">
          <input
            type="checkbox"
            checked={onlyOutstanding}
            onChange={(event) => setOnlyOutstanding(event.target.checked)}
            className="accent-voltage-violet"
          />
          Only outstanding
        </label>
      </div>

      {error && !data ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Supplier</th>
                  <th className="text-right">Purchases</th>
                  <th className="text-right">Total purchased</th>
                  <th className="text-right">Paid</th>
                  <th className="text-right">Outstanding</th>
                  <th>Last purchase</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  <TableLoading cols={6} rows={6} />
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        icon="account_balance"
                        title={search || onlyOutstanding ? "No suppliers match these filters" : "No supplier balances yet"}
                        description="Record stock purchases with a supplier name to see balances here."
                      />
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.supplier}>
                      <td className="font-label text-label-md text-primary-text">{row.supplier}</td>
                      <td className="text-right tabular-nums">{formatNumber(row.purchases)}</td>
                      <td className="text-right tabular-nums">{formatBDT(row.totalAmount)}</td>
                      <td className="text-right tabular-nums text-secondary-text">{formatBDT(row.totalPaid)}</td>
                      <td className={cn("text-right tabular-nums font-label text-label-md", row.balance > 0.009 ? "text-on-danger-container" : "text-acid-lime")}>
                        {formatBDT(row.balance)}
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">{row.lastPurchaseAt ? formatDate(row.lastPurchaseAt) : "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
