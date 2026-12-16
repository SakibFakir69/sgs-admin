"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { useAdmin } from "@/components/shell/AppShell";
import { AreaChart, StatusBars } from "@/components/ui/Charts";
import { Icon, type IconName } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  LoadingCard,
  PageHeader,
  StatCard,
  StatusBadge,
  TableLoading,
} from "@/components/ui/Primitives";
import { apiFetch, buildQuery, downloadCsv, usePageTitle } from "@/lib/api";
import type { DashboardOverview } from "@/lib/types";
import {
  cn,
  formatBDT,
  formatDateTime,
  formatInputDate,
  formatNumber,
  formatPercent,
  timeAgo,
  toCsv,
} from "@/lib/utils";

const RANGE_OPTIONS = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
  { key: "custom", label: "Custom" },
];

function changeTone(change: number | null | undefined): "success" | "danger" | "neutral" {
  if (change === null || change === undefined) return "neutral";
  if (change > 0) return "success";
  if (change < 0) return "danger";
  return "neutral";
}

function changeLabel(change: number | null | undefined): string | undefined {
  if (change === null || change === undefined) return undefined;
  return formatPercent(change);
}

const ORDER_TABS = [
  { key: "all", label: "All Orders" },
  { key: "submitted", label: "Needs Verification" },
  { key: "confirmed", label: "Ready to Deliver" },
  { key: "delivered", label: "Completed" },
];

const DEFAULT_TO_DATE = formatInputDate(new Date().toISOString());
const DEFAULT_FROM_DATE = formatInputDate(new Date(Date.now() - 30 * 86400000).toISOString());

export function OverviewClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, refreshNav } = useAdmin();
  usePageTitle("Overview");

  const rangeKey = searchParams.get("range") ?? "monthly";
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orderTab, setOrderTab] = useState("all");
  const [customFrom, setCustomFrom] = useState(fromParam ?? DEFAULT_FROM_DATE);
  const [customTo, setCustomTo] = useState(toParam ?? DEFAULT_TO_DATE);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const query = buildQuery({
          range: rangeKey,
          from: rangeKey === "custom" ? customFrom : undefined,
          to: rangeKey === "custom" ? customTo : undefined,
        });
        const overview = await apiFetch<DashboardOverview>(`/admin/dashboard${query}`);
        setData(overview);
        refreshNav();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load dashboard.");
      } finally {
        setLoading(false);
      }
    },
    [rangeKey, customFrom, customTo, refreshNav],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  function selectRange(key: string) {
    const params = new URLSearchParams();
    params.set("range", key);
    if (key === "custom") {
      params.set("from", customFrom);
      params.set("to", customTo);
    }
    router.push(`/?${params.toString()}`);
  }

  function applyCustomRange() {
    if (!customFrom || !customTo) return;
    const params = new URLSearchParams({ range: "custom", from: customFrom, to: customTo });
    router.push(`/?${params.toString()}`);
  }

  const series = useMemo(
    () =>
      (data?.salesSeries ?? []).map((point) => ({
        label: point.month ? point.date : point.date.slice(5),
        primary: point.sales,
        secondary: point.profit,
      })),
    [data],
  );

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    if (orderTab === "all") return data.recentOrders;
    return data.recentOrders.filter((order) => order.status === orderTab);
  }, [data, orderTab]);

  function exportCsv() {
    if (!data) return;
    const csv = toCsv(
      data.salesSeries.map((row) => ({
        date: row.date,
        orders: row.orders,
        sales: row.sales,
        profit: row.profit,
      })),
      [
        { key: "date", label: "Date" },
        { key: "orders", label: "Orders" },
        { key: "sales", label: "Sales (BDT)" },
        { key: "profit", label: "Gross Profit (BDT)" },
      ],
    );
    downloadCsv(`overview-${data.range.key}-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  }

  const quickActions: Array<{ label: string; href: string; icon: IconName }> = [
    { label: "Verify Payment", href: "/orders?status=submitted", icon: "fact_check" },
    { label: "Add Purchase", href: "/finance/purchases", icon: "add_shopping_cart" },
    { label: "Add Game", href: "/games?new=1", icon: "sports_esports" },
    { label: "Add Package", href: "/packages?new=1", icon: "diamond" },
    { label: "Add Expense", href: "/finance/expenses?new=1", icon: "receipt_long" },
    { label: "Send Notification", href: "/notifications?new=1", icon: "campaign" },
  ];

  const statusItems = data
    ? [
        { label: "Pending", value: data.statusCounts.pending ?? 0, className: "bg-secondary-text" },
        { label: "Submitted", value: data.statusCounts.submitted ?? 0, className: "bg-warning" },
        { label: "Confirmed", value: data.statusCounts.confirmed ?? 0, className: "bg-info" },
        { label: "Delivered", value: data.statusCounts.delivered ?? 0, className: "bg-success" },
        { label: "Rejected", value: data.statusCounts.rejected ?? 0, className: "bg-danger" },
        { label: "Failed", value: data.statusCounts.failed ?? 0, className: "bg-danger/40" },
      ]
    : [];

  if (loading && !data) {
    return (
      <div className="flex flex-col gap-lg lg:gap-xl">
        <PageHeader title="Overview" subtitle="Loading the latest operational summary…" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-md">
          {Array.from({ length: 6 }).map((_, i) => (
            <LoadingCard key={i} rows={2} />
          ))}
        </div>
      </div>
    );
  }

  if (error && !data) {
    return <ErrorState message={error} onRetry={() => void load()} />;
  }

  if (!data) return null;

  const periodLabel =
    data.range.key === "daily"
      ? "previous 24 hours"
      : data.range.key === "weekly"
        ? "previous period"
        : "previous period";

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Overview"
        subtitle={`${data.range.label} · Real-time operational summary for manual top-ups, PIN stock and BDT cash flow.`}
        actions={
          <>
            <div className="flex items-center rounded border border-border bg-surface p-0.5">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => selectRange(option.key)}
                  className={cn(
                    "px-sm py-1.5 rounded-sm font-label text-label-md transition-colors cursor-pointer",
                    rangeKey === option.key
                      ? "bg-violet-container text-on-violet-container border border-voltage-violet"
                      : "text-secondary-text hover:text-primary-text border border-transparent",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-secondary" onClick={exportCsv}>
              <Icon name="download" />
              Export CSV
            </button>
          </>
        }
      />

      {rangeKey === "custom" ? (
        <div className="card card-pad flex flex-wrap items-end gap-md">
          <div>
            <label className="field-label" htmlFor="overview-from">From</label>
            <input
              id="overview-from"
              type="date"
              className="input"
              value={customFrom}
              max={customTo || undefined}
              onChange={(event) => setCustomFrom(event.target.value)}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="overview-to">To</label>
            <input
              id="overview-to"
              type="date"
              className="input"
              value={customTo}
              min={customFrom || undefined}
              onChange={(event) => setCustomTo(event.target.value)}
            />
          </div>
          <button type="button" className="btn-primary" onClick={applyCustomRange}>
            Apply range
          </button>
        </div>
      ) : null}

      {data.attention.total > 0 ? (
        <section className="rounded-md border border-voltage-violet/50 bg-violet-container/70 p-md lg:px-lg flex flex-col lg:flex-row lg:items-center justify-between gap-md">
          <div className="flex items-start gap-md min-w-0">
            <span className="w-10 h-10 rounded bg-midnight-ink/60 border border-voltage-violet flex items-center justify-center text-acid-lime shrink-0">
              <Icon name="bolt" className="text-title-lg" />
            </span>
            <div className="min-w-0">
              <p className="font-title text-title-lg text-primary-text">
                {data.attention.total} order{data.attention.total === 1 ? "" : "s"} need your attention right now
              </p>
              <p className="mt-xs font-body text-body-sm text-on-violet-container">
                {data.attention.verify} manual TrxID{data.attention.verify === 1 ? "" : "s"} awaiting verification and{" "}
                {data.attention.deliver} confirmed order{data.attention.deliver === 1 ? "" : "s"} ready for delivery.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-sm">
            <Link href="/orders?status=submitted" className="btn-lime">
              <Icon name="fact_check" />
              Verify {data.attention.verify}
            </Link>
            <Link href="/orders?status=confirmed" className="btn-secondary">
              <Icon name="send" />
              Deliver {data.attention.deliver}
            </Link>
          </div>
        </section>
      ) : null}

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-md">
        <StatCard
          label="Total Sales"
          value={formatBDT(data.kpis.sales.value)}
          icon="payments"
          accent="lime"
          trend={changeLabel(data.kpis.sales.change)}
          trendTone={changeTone(data.kpis.sales.change)}
          hint={`vs ${formatBDT(data.kpis.sales.previous)} ${periodLabel}`}
        />
        <StatCard
          label="Total Orders"
          value={formatNumber(data.kpis.orders.value)}
          icon="shopping_bag"
          accent="violet"
          trend={changeLabel(data.kpis.orders.change)}
          trendTone={changeTone(data.kpis.orders.change)}
          hint={`${formatNumber(data.kpis.deliveredOrders.value)} delivered · avg ${formatBDT(data.kpis.averageOrderValue.value)}`}
        />
        <StatCard
          label="Total Customers"
          value={formatNumber(data.kpis.customers.total)}
          icon="group"
          accent="info"
          trend={changeLabel(data.kpis.customers.change)}
          trendTone={changeTone(data.kpis.customers.change)}
          hint={`+${formatNumber(data.kpis.customers.value)} new in this period`}
        />
        <StatCard
          label="Gross Profit"
          value={formatBDT(data.kpis.grossProfit.value)}
          icon="trending_up"
          accent="lime"
          trend={changeLabel(data.kpis.grossProfit.change)}
          trendTone={changeTone(data.kpis.grossProfit.change)}
          hint={`${data.kpis.grossProfit.margin.toFixed(1)}% margin vs ${formatBDT(data.kpis.grossProfit.previous)} previous`}
        />
        <StatCard
          label="Pending Orders"
          value={formatNumber(data.kpis.pendingOrders.value)}
          icon="pending_actions"
          accent="warning"
          hint={`${data.attention.deliver} confirmed, ready to deliver`}
        />
        <StatCard
          label="Pending Payments"
          value={formatNumber(data.kpis.pendingPayments.value)}
          icon="fact_check"
          accent="warning"
          hint="bKash, Nagad & Rocket TrxIDs awaiting verification"
        />
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[1.65fr_1fr] gap-md">
        <article className="card card-pad flex flex-col gap-md min-w-0">
          <header className="flex flex-wrap items-start justify-between gap-sm">
            <div>
              <h2 className="section-title">Sales &amp; Gross Profit</h2>
              <p className="section-subtitle">{data.range.label} · BDT revenue vs gross profit after supplier costs</p>
            </div>
            {data.revenue.uncostedOrders > 0 ? (
              <span className="badge-warning" title="Delivered orders without a recorded cost are counted at full value">
                <Icon name="warning" />
                {data.revenue.uncostedOrders} uncosted
              </span>
            ) : null}
          </header>
          <AreaChart data={series} primaryLabel="Sales" secondaryLabel="Gross Profit" height={260} />
        </article>

        <article className="card card-pad flex flex-col gap-md min-w-0">
          <header>
            <h2 className="section-title">Revenue Overview</h2>
            <p className="section-subtitle">{data.range.label} P&amp;L summary (BDT)</p>
          </header>
          <dl className="flex flex-col gap-sm">
            {[
              { label: "Sales Revenue", value: formatBDT(data.revenue.sales), tone: "text-primary-text" },
              { label: "Supplier Cost (COGS)", value: `-${formatBDT(data.revenue.cogs)}`, tone: "text-secondary-text" },
              { label: "Gross Profit", value: formatBDT(data.revenue.grossProfit), tone: "text-acid-lime" },
              { label: "Operating Expenses", value: `-${formatBDT(data.revenue.expenses)}`, tone: "text-on-danger-container" },
              { label: "Net Operating Profit", value: formatBDT(data.revenue.netProfit), tone: data.revenue.netProfit >= 0 ? "text-acid-lime" : "text-danger" },
            ].map((row, index) => (
              <div
                key={row.label}
                className={cn(
                  "flex items-center justify-between gap-sm py-xs",
                  index === 4 && "border-t border-border pt-sm mt-xs",
                )}
              >
                <dt className="font-body text-body-sm text-secondary-text">{row.label}</dt>
                <dd className={cn("font-label text-label-lg tabular-nums", row.tone)}>{row.value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-auto rounded border border-border bg-midnight-ink p-md flex flex-col gap-sm">
            <div className="flex items-center justify-between gap-sm">
              <span className="flex items-center gap-xs font-label text-label-md text-secondary-text">
                <Icon name="account_balance_wallet" className="text-voltage-violet" />
                Supplier Outstanding Balance
              </span>
              <span className="font-title text-title-md text-primary-text tabular-nums">{formatBDT(data.revenue.supplierBalance)}</span>
            </div>
            <div className="flex items-center justify-between gap-sm">
              <span className="font-label text-label-md text-secondary-text">Active Investments</span>
              <span className="font-title text-title-md text-primary-text tabular-nums">{formatBDT(data.revenue.investments)}</span>
            </div>
            <div className="flex items-center justify-between gap-sm">
              <span className="font-label text-label-md text-secondary-text">Available PIN stock value</span>
              <span className="font-title text-title-md text-acid-lime tabular-nums">{formatBDT(data.inventory.stockValue)}</span>
            </div>
          </div>
        </article>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[1fr_1.15fr] gap-md">
        <article className="card card-pad flex flex-col gap-md min-w-0">
          <header className="flex items-start justify-between gap-sm">
            <div>
              <h2 className="section-title">Order Status Pipeline</h2>
              <p className="section-subtitle">Live distribution across {formatNumber(data.statusTotal)} orders</p>
            </div>
            <Link href="/orders" className="btn-ghost btn-sm">
              View all <Icon name="chevron_right" />
            </Link>
          </header>
          <StatusBars items={statusItems} />
          <div className="grid grid-cols-3 gap-sm mt-xs">
            <div className="rounded border border-border bg-midnight-ink p-sm">
              <p className="font-label text-label-sm text-secondary-text">Available PINs</p>
              <p className="font-title text-title-md text-primary-text tabular-nums">{formatNumber(data.inventory.availablePins)}</p>
            </div>
            <div className="rounded border border-border bg-midnight-ink p-sm">
              <p className="font-label text-label-sm text-secondary-text">Sold PINs</p>
              <p className="font-title text-title-md text-primary-text tabular-nums">{formatNumber(data.inventory.soldPins)}</p>
            </div>
            <div className="rounded border border-border bg-midnight-ink p-sm">
              <p className="font-label text-label-sm text-secondary-text">Delivered</p>
              <p className="font-title text-title-md text-acid-lime tabular-nums">{formatNumber(data.statusCounts.delivered ?? 0)}</p>
            </div>
          </div>
        </article>

        <article className="card card-pad flex flex-col gap-md min-w-0">
          <header>
            <h2 className="section-title">Quick Actions</h2>
            <p className="section-subtitle">Frequent daily workflows</p>
          </header>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-sm">
            {quickActions.map((action) => (
              <Link
                key={action.label}
                href={action.href}
                className="group rounded border border-border bg-midnight-ink p-md flex flex-col gap-sm hover:border-voltage-violet transition-colors"
              >
                <span className="w-8 h-8 rounded bg-surface border border-border flex items-center justify-center text-secondary-text group-hover:text-acid-lime group-hover:border-voltage-violet transition-colors">
                  <Icon name={action.icon} />
                </span>
                <span className="font-label text-label-md text-primary-text">{action.label}</span>
              </Link>
            ))}
          </div>

          <div className="mt-auto">
            <h3 className="eyebrow mb-sm">Top Games · {data.range.label}</h3>
            {data.topGames.length === 0 ? (
              <p className="font-body text-body-sm text-secondary-text">No delivered orders in this period yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {data.topGames.map((game, index) => (
                  <li key={game.gameId} className="flex items-center justify-between gap-sm py-sm">
                    <span className="flex items-center gap-sm min-w-0">
                      <span className="w-5 text-center font-label text-label-md text-muted-text">{index + 1}</span>
                      <span className="font-label text-label-md text-primary-text truncate">{game.name}</span>
                    </span>
                    <span className="flex items-center gap-md shrink-0">
                      <span className="font-body text-body-sm text-secondary-text tabular-nums">{game.orders} orders</span>
                      <span className="font-label text-label-md text-primary-text tabular-nums">{formatBDT(game.revenue)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </article>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-[1.65fr_1fr] gap-md">
        <article className="table-shell min-w-0">
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-sm px-md py-md border-b border-border">
            <div>
              <h2 className="section-title">Recent Orders</h2>
              <p className="section-subtitle">Latest orders across every workflow stage</p>
            </div>
            <div className="flex flex-wrap items-center gap-xs">
              {ORDER_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setOrderTab(tab.key)}
                  className={cn(
                    "px-sm py-1 rounded-sm font-label text-label-sm border transition-colors cursor-pointer",
                    orderTab === tab.key
                      ? "bg-violet-container text-on-violet-container border-voltage-violet"
                      : "border-border text-secondary-text hover:text-primary-text",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </header>
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Product</th>
                  <th>Customer</th>
                  <th className="text-right">Amount</th>
                  <th>Payment</th>
                  <th>Created</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !data ? (
                  <TableLoading cols={7} rows={5} />
                ) : filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        icon="shopping_bag"
                        title="No orders in this view"
                        description="Orders will appear here as soon as customers start checking out."
                      />
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <Link href={`/orders/${order.id}`} className="font-mono text-mono-sm text-acid-lime hover:underline">
                          {order.order_number}
                        </Link>
                      </td>
                      <td className="max-w-[200px]">
                        <p className="truncate font-label text-label-md text-primary-text">{order.product_name}</p>
                        {order.player_id ? (
                          <p className="truncate font-mono text-mono-sm text-secondary-text">UID: {order.player_id}</p>
                        ) : null}
                      </td>
                      <td>
                        <p className="truncate font-label text-label-md text-primary-text">
                          {order.customer_name || "Guest customer"}
                        </p>
                        <p className="truncate font-body text-body-sm text-secondary-text">
                          {order.customer_email || "—"}
                        </p>
                      </td>
                      <td className="text-right font-label text-label-md tabular-nums">{formatBDT(order.amount)}</td>
                      <td>
                        <StatusBadge status={order.status} method={order.payment_method ?? undefined} />
                      </td>
                      <td className="font-body text-body-sm text-secondary-text whitespace-nowrap">
                        {formatDateTime(order.created_at)}
                      </td>
                      <td>
                        <Link href={`/orders/${order.id}`} className="btn-secondary btn-sm">
                          Details
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>

        <article className="card card-pad flex flex-col gap-md min-w-0">
          <header className="flex items-start justify-between gap-sm">
            <div>
              <h2 className="section-title">Operational Activity</h2>
              <p className="section-subtitle">Latest admin actions and order events</p>
            </div>
            <Link href="/activity-logs" className="btn-ghost btn-sm">
              Full log <Icon name="chevron_right" />
            </Link>
          </header>
          {data.activity.length === 0 ? (
            <EmptyState
              icon="history"
              title="No activity yet"
              description="Admin actions and order updates will stream here."
            />
          ) : (
            <ol className="flex flex-col">
              {data.activity.map((item, index) => (
                <li key={`${item.source}-${item.id}`} className="flex gap-sm py-sm">
                  <div className="flex flex-col items-center">
                    <span
                      className={cn(
                        "w-8 h-8 rounded border flex items-center justify-center shrink-0",
                        item.source === "activity"
                          ? "bg-violet-container border-voltage-violet/50 text-on-violet-container"
                          : "bg-surface border-border text-secondary-text",
                      )}
                    >
                      <Icon
                        name={
                          item.action.includes("payment")
                            ? "payments"
                            : item.action.includes("deliver")
                              ? "check_circle"
                              : item.action.includes("order")
                                ? "shopping_bag"
                                : "history"
                        }
                        className="text-title-md"
                      />
                    </span>
                    {index < data.activity.length - 1 ? <span className="flex-1 w-px bg-border my-xs" /> : null}
                  </div>
                  <div className="min-w-0 pb-sm">
                    <p className="font-body text-body-sm text-primary-text break-words">
                      {item.description || item.action}
                    </p>
                    <p className="mt-xs font-label text-label-sm text-secondary-text">
                      {item.actor_name || (item.actor_role ? item.actor_role.replace("_", " ") : "system")}
                      {" · "}
                      {timeAgo(item.created_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-auto font-body text-body-sm text-muted-text">
            Signed in as {profile.name || profile.email}
          </p>
        </article>
      </section>
    </div>
  );
}
