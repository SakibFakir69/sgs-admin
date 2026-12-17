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
import { formatBDT, formatDate, formatNumber, toCsv } from "@/lib/utils";

type SortKey = "totalAmount" | "purchases" | "supplier";

export function SupplierBalanceClient() {
  usePageTitle("Supplier spend");

  const [data, setData] = useState<SupplierBalanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("totalAmount");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<SupplierBalanceResponse>("/admin/finance/supplier-balance");
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load supplier spending.");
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
      .filter((row) => !term || row.supplier.toLowerCase().includes(term))
      .sort((a, b) => {
        if (sortKey === "supplier") return a.supplier.localeCompare(b.supplier);
        return b[sortKey] - a[sortKey];
      });
  }, [data, search, sortKey]);

  function exportCsv() {
    if (!data) return;
    const csv = toCsv(
      rows.map((row) => ({
        supplier: row.supplier,
        purchases: row.purchases,
        totalAmount: row.totalAmount,
        lastPurchaseAt: row.lastPurchaseAt ?? "",
      })),
      [
        { key: "supplier", label: "Supplier" },
        { key: "purchases", label: "Purchases" },
        { key: "totalAmount", label: "Total spent" },
        { key: "lastPurchaseAt", label: "Last purchase" },
      ],
    );
    downloadCsv("supplier-spend.csv", csv);
  }

  const totals = data?.totals;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Supplier spend"
        subtitle="How much you have spent with each supplier, e.g. Shell or UniPin."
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
        <StatCard label="Purchases" value={totals ? formatNumber(totals.purchases) : "—"} icon="receipt_long" accent="info" loading={loading && !data} />
        <StatCard label="Total spend" value={totals ? formatBDT(totals.totalAmount, { compact: true }) : "—"} icon="payments" accent="warning" loading={loading && !data} />
        <StatCard label="This month" value={totals ? formatBDT(totals.thisMonth, { compact: true }) : "—"} icon="calendar_today" accent="lime" loading={loading && !data} />
      </section>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_200px] gap-sm">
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
          <option value="totalAmount">Sort by total spent</option>
          <option value="purchases">Sort by purchases</option>
          <option value="supplier">Sort by name</option>
        </select>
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
                  <th className="text-right">Total spent</th>
                  <th>Last purchase</th>
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  <TableLoading cols={4} rows={6} />
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      <EmptyState
                        icon="store"
                        title={search ? "No suppliers match this search" : "No supplier spending yet"}
                        description="Record purchases from suppliers like Shell or UniPin to see totals here."
                      />
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr key={row.supplier}>
                      <td className="font-label text-label-md text-primary-text">{row.supplier}</td>
                      <td className="text-right tabular-nums">{formatNumber(row.purchases)}</td>
                      <td className="text-right tabular-nums font-label text-label-md text-primary-text">
                        {formatBDT(row.totalAmount)}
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
