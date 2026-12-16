"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { ConfirmDialog } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  LoadingCard,
  PageHeader,
  Pagination,
  StatCard,
  StatusBadge,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, buildQuery, usePageTitle } from "@/lib/api";
import type {
  CustomerDetailResponse,
  Order,
  Paginated,
  SupportTicket,
} from "@/lib/types";
import { cn, formatBDT, formatDate, formatDateTime, formatNumber } from "@/lib/utils";

type TabKey = "orders" | "support";

export function CustomerDetailClient() {
  const params = useParams<{ id: string }>();
  const { toast } = useToast();
  usePageTitle("Customer detail");
  const id = params.id;

  const [detail, setDetail] = useState<CustomerDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabKey>("orders");
  const [ordersPage, setOrdersPage] = useState(1);
  const [supportPage, setSupportPage] = useState(1);
  const [orders, setOrders] = useState<Paginated<Order> | null>(null);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [support, setSupport] = useState<Paginated<SupportTicket> | null>(null);
  const [supportLoading, setSupportLoading] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<"active" | "suspended" | null>(null);

  const loadDetail = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<CustomerDetailResponse>(`/admin/customers/${id}`);
        setDetail(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load customer.");
      } finally {
        setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const data = await apiFetch<Paginated<Order>>(
        `/admin/customers/${id}/orders${buildQuery({ page: ordersPage, limit: 10 })}`,
      );
      setOrders(data);
    } catch {
      setOrders({ data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } });
    } finally {
      setOrdersLoading(false);
    }
  }, [id, ordersPage]);

  const loadSupport = useCallback(async () => {
    setSupportLoading(true);
    try {
      const data = await apiFetch<Paginated<SupportTicket>>(
        `/admin/customers/${id}/support${buildQuery({ page: supportPage, limit: 10 })}`,
      );
      setSupport(data);
    } catch {
      setSupport({ data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } });
    } finally {
      setSupportLoading(false);
    }
  }, [id, supportPage]);

  useEffect(() => {
    if (tab === "orders") void loadOrders();
  }, [tab, loadOrders]);

  useEffect(() => {
    if (tab === "support") void loadSupport();
  }, [tab, loadSupport]);

  useEffect(() => {
    const handler = () => {
      void loadDetail(true);
      if (tab === "orders") void loadOrders();
      if (tab === "support") void loadSupport();
    };
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [loadDetail, loadOrders, loadSupport, tab]);

  async function updateStatus(next: "active" | "suspended") {
    if (!detail) return;
    setStatusSaving(true);
    try {
      await apiFetch(`/admin/customers/${detail.customer.id}/status`, {
        method: "PATCH",
        json: { status: next },
      });
      toast(next === "active" ? "Customer account activated." : "Customer account suspended.");
      setConfirmStatus(null);
      await loadDetail(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to update customer status.", "error");
    } finally {
      setStatusSaving(false);
    }
  }

  if (loading && !detail) return <LoadingCard rows={8} />;
  if (error && !detail)
    return (
      <ErrorState
        message={error}
        onRetry={() => void loadDetail()}
        backHref="/customers"
        backLabel="Back to customers"
      />
    );
  if (!detail) return null;

  const { customer, stats } = detail;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title={customer.name || "Unnamed customer"}
        subtitle={customer.email}
        badge={
          <div className="flex flex-wrap items-center gap-xs">
            <span
              className={cn(
                "badge",
                customer.status === "active"
                  ? "badge-success"
                  : customer.status === "suspended"
                    ? "badge-danger"
                    : "badge-neutral",
              )}
            >
              {customer.status}
            </span>
            {customer.is_deleted ? <span className="badge-danger">Deleted</span> : null}
          </div>
        }
        actions={
          <>
            <Link href="/customers" className="btn-secondary">
              <Icon name="arrow_back" />
              Back to customers
            </Link>
            {customer.status === "active" ? (
              <button
                type="button"
                className="btn-danger"
                onClick={() => setConfirmStatus("suspended")}
                disabled={statusSaving}
              >
                <Icon name="cancel" />
                Suspend account
              </button>
            ) : (
              <button
                type="button"
                className="btn-lime"
                onClick={() => setConfirmStatus("active")}
                disabled={statusSaving || customer.is_deleted}
              >
                <Icon name="check_circle" />
                Activate account
              </button>
            )}
          </>
        }
      />

      {error ? (
        <div className="rounded border border-danger/40 bg-danger-container p-sm font-body text-body-sm text-on-danger-container">
          {error}
        </div>
      ) : null}

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard label="Total orders" value={formatNumber(stats.totalOrders)} icon="shopping_bag" accent="violet" />
        <StatCard label="Delivered orders" value={formatNumber(stats.deliveredOrders)} icon="local_shipping" accent="lime" />
        <StatCard label="Total spent" value={formatBDT(stats.totalSpent)} icon="payments" accent="info" />
        <StatCard label="Support tickets" value={formatNumber(stats.supportTickets)} icon="support_agent" accent="warning" />
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[280px_1fr] gap-md">
        <aside className="card card-pad flex flex-col gap-md self-start">
          <h2 className="section-title">Profile</h2>
          <dl className="flex flex-col gap-sm">
            {[
              { label: "Email", value: customer.email, mono: true },
              { label: "Name", value: customer.name || "—" },
              { label: "Customer ID", value: customer.id, mono: true },
              { label: "Status", value: customer.status },
              { label: "Joined", value: formatDate(customer.created_at) },
              { label: "Last updated", value: formatDateTime(customer.updated_at) },
            ].map((row) => (
              <div key={row.label} className="rounded border border-border bg-midnight-ink p-sm">
                <dt className="font-label text-label-sm text-secondary-text">{row.label}</dt>
                <dd className={cn("mt-xs font-body text-body-sm text-primary-text break-all", row.mono && "font-mono")}>
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </aside>

        <div className="min-w-0 flex flex-col gap-md">
          <div className="flex flex-wrap items-center gap-xs border-b border-border">
            {(
              [
                { key: "orders", label: "Order history", icon: "shopping_bag" },
                { key: "support", label: "Support history", icon: "support_agent" },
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

          {tab === "orders" ? (
            <div className="table-shell">
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Product</th>
                      <th className="text-right">Amount</th>
                      <th>Status</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ordersLoading ? (
                      Array.from({ length: 4 }).map((_, i) => (
                        <tr key={i}>
                          <td colSpan={5} className="p-md">
                            <div className="skeleton h-4 w-full" />
                          </td>
                        </tr>
                      ))
                    ) : !orders || orders.data.length === 0 ? (
                      <tr>
                        <td colSpan={5}>
                          <EmptyState icon="shopping_bag" title="No orders yet" description="This customer has not placed any orders." />
                        </td>
                      </tr>
                    ) : (
                      orders.data.map((order) => (
                        <tr key={order.id}>
                          <td>
                            <Link href={`/orders/${order.id}`} className="font-mono text-mono-sm text-acid-lime hover:underline">
                              {order.order_number}
                            </Link>
                          </td>
                          <td className="max-w-[220px]">
                            <p className="truncate font-label text-label-md text-primary-text">{order.product_name}</p>
                            <p className="truncate font-mono text-mono-sm text-secondary-text">{order.player_id || "—"}</p>
                          </td>
                          <td className="text-right tabular-nums">{formatBDT(Number(order.amount) || 0)}</td>
                          <td>
                            <StatusBadge status={order.status} method={order.payment_method ?? undefined} />
                          </td>
                          <td className="whitespace-nowrap text-secondary-text">{formatDateTime(order.created_at)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {orders ? (
                <Pagination
                  page={orders.pagination.page}
                  limit={orders.pagination.limit}
                  total={orders.pagination.total}
                  onPageChange={(next) => {
                    if (next >= 1) setOrdersPage(next);
                  }}
                />
              ) : null}
            </div>
          ) : (
            <div className="table-shell">
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Status</th>
                      <th>Created</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {supportLoading ? (
                      Array.from({ length: 4 }).map((_, i) => (
                        <tr key={i}>
                          <td colSpan={4} className="p-md">
                            <div className="skeleton h-4 w-full" />
                          </td>
                        </tr>
                      ))
                    ) : !support || support.data.length === 0 ? (
                      <tr>
                        <td colSpan={4}>
                          <EmptyState icon="support_agent" title="No support tickets" description="This customer has not opened any tickets." />
                        </td>
                      </tr>
                    ) : (
                      support.data.map((ticket) => (
                        <tr key={ticket.id}>
                          <td>
                            <p className="font-label text-label-md text-primary-text">{ticket.subject}</p>
                            <p className="truncate font-body text-body-sm text-secondary-text max-w-[320px]">{ticket.message}</p>
                          </td>
                          <td>
                            <span className={cn("badge", ticket.status === "resolved" ? "badge-success" : ticket.status === "open" ? "badge-warning" : "badge-info")}>
                              {ticket.status.replace("_", " ")}
                            </span>
                          </td>
                          <td className="whitespace-nowrap text-secondary-text">{formatDateTime(ticket.created_at)}</td>
                          <td>
                            <Link href={`/support/${ticket.id}`} className="btn-secondary btn-sm">
                              Open
                            </Link>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              {support ? (
                <Pagination
                  page={support.pagination.page}
                  limit={support.pagination.limit}
                  total={support.pagination.total}
                  onPageChange={(next) => {
                    if (next >= 1) setSupportPage(next);
                  }}
                />
              ) : null}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(confirmStatus)}
        title={confirmStatus === "suspended" ? "Suspend customer account?" : "Activate customer account?"}
        message={
          confirmStatus === "suspended"
            ? `${customer.email} will be suspended and blocked from placing new orders.`
            : `${customer.email} will be able to place orders again.`
        }
        confirmLabel={confirmStatus === "suspended" ? "Suspend account" : "Activate account"}
        tone={confirmStatus === "suspended" ? "danger" : "primary"}
        loading={statusSaving}
        onConfirm={() => confirmStatus && void updateStatus(confirmStatus)}
        onClose={() => setConfirmStatus(null)}
      />
    </div>
  );
}
