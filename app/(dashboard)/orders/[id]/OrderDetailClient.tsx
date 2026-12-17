"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { Modal } from "@/components/ui/Modal";
import { Icon } from "@/components/ui/Icon";
import {
  EmptyState,
  ErrorState,
  LoadingCard,
  PageHeader,
  StatusBadge,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAdmin } from "@/components/shell/AppShell";
import { apiFetch, usePageTitle } from "@/lib/api";
import type { AuditLog, OrderDetail } from "@/lib/types";
import { cn, formatBDT, formatDateTime } from "@/lib/utils";

type ActionKind = "confirm" | "reject" | "deliver" | "fail";

export function OrderDetailClient() {
  const params = useParams<{ id: string }>();
  const { toast } = useToast();
  const { refreshNav } = useAdmin();
  usePageTitle("Order detail");

  const id = params.id;
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [history, setHistory] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<ActionKind | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const [detail, logs] = await Promise.all([
          apiFetch<OrderDetail>(`/admin/orders/${id}`),
          apiFetch<AuditLog[]>(`/admin/orders/${id}/history`),
        ]);
        setOrder(detail);
        setHistory(logs);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load order.");
      } finally {
        setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  const notes = (() => {
    if (!order?.notes) return null;
    try {
      const parsed = JSON.parse(order.notes);
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    } catch {
      // ignore
    }
    return { memo: order.notes };
  })();

  function openAction(kind: ActionKind) {
    setAction(kind);
    setReason("");
    setModalOpen(true);
  }

  async function submitAction() {
    if (!action || !order) return;
    if ((action === "reject" || action === "fail") && !reason.trim()) {
      toast("Enter a reason before continuing.", "error");
      return;
    }
    setSubmitting(true);
    try {
      let body: Record<string, unknown> | undefined;
      if (action === "reject" || action === "fail") body = { reason: reason.trim() };
      await apiFetch(`/admin/orders/${order.id}/${action}`, {
        method: "POST",
        json: body ?? {},
      });
      toast(
        action === "confirm"
          ? "Payment confirmed. Order is ready for delivery."
          : action === "deliver"
            ? "Order marked as delivered."
            : action === "reject"
              ? "Payment rejected."
              : "Order marked as failed.",
      );
      setModalOpen(false);
      setAction(null);
      await load(true);
      refreshNav();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Action failed.", "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading && !order) {
    return <LoadingCard rows={8} />;
  }
  if (error && !order) {
    return (
      <ErrorState
        message={error}
        onRetry={() => void load()}
        backHref="/orders"
        backLabel="Back to orders"
      />
    );
  }
  if (!order) return null;

  const amount = Number(order.amount) || 0;
  const cost = order.cost_price === null || order.cost_price === undefined ? null : Number(order.cost_price);
  const canConfirm = order.status === "submitted";
  const canReject = order.status === "submitted" || order.status === "pending";
  const canDeliver = order.status === "confirmed";
  const canFail = order.status === "confirmed";
  const deliverLabel =
    action === "confirm"
      ? "Confirm payment"
      : action === "reject"
        ? "Reject payment"
        : action === "deliver"
          ? "Mark delivered"
          : "Mark failed";

  const actionConfig: Record<ActionKind, { title: string; description: string; tone: string }> = {
    confirm: {
      title: "Confirm payment",
      description: `Confirm that the TrxID ${order.payment_id || ""} matches the ${order.payment_method || "payment"} statement for ${formatBDT(amount)}. The order will move to Confirmed and become ready for delivery.`,
      tone: "btn-lime",
    },
    reject: {
      title: "Reject payment",
      description: "The order will be marked as rejected and the customer will not receive a top-up.",
      tone: "btn-danger-solid",
    },
    deliver: {
      title: "Deliver order",
      description: "Mark this manual top-up as delivered. Make sure the customer's game account has been topped up.",
      tone: "btn-lime",
    },
    fail: {
      title: "Mark order as failed",
      description: "Use this when the payment was confirmed but the top-up could not be completed.",
      tone: "btn-danger-solid",
    },
  };

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Order detail"
        subtitle={order.order_number}
        badge={<StatusBadge status={order.status} method={order.payment_method ?? undefined} />}
        actions={
          <>
            <Link href="/orders" className="btn-secondary">
              <Icon name="arrow_back" />
              Back to orders
            </Link>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
          </>
        }
      />

      {error ? (
        <div className="rounded border border-danger/40 bg-danger-container p-sm font-body text-body-sm text-on-danger-container">
          {error}
        </div>
      ) : null}

      <section className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-md">
        <div className="flex flex-col gap-md min-w-0">
          <article className="card card-pad flex flex-col gap-md">
            <div className="flex flex-wrap items-start justify-between gap-sm">
              <div>
                <h2 className="section-title">Order summary</h2>
                <p className="section-subtitle">Created {formatDateTime(order.created_at)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-sm">
                {canConfirm ? (
                  <button type="button" className="btn-lime" onClick={() => void openAction("confirm")}>
                    <Icon name="fact_check" />
                    Confirm payment
                  </button>
                ) : null}
                {canDeliver ? (
                  <button type="button" className="btn-lime" onClick={() => void openAction("deliver")}>
                    <Icon name="send" />
                    Deliver order
                  </button>
                ) : null}
                {canReject ? (
                  <button type="button" className="btn-danger" onClick={() => void openAction("reject")}>
                    <Icon name="cancel" />
                    Reject
                  </button>
                ) : null}
                {canFail ? (
                  <button type="button" className="btn-danger" onClick={() => void openAction("fail")}>
                    <Icon name="error" />
                    Mark failed
                  </button>
                ) : null}
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
              {[
                { label: "Product", value: order.product_name },
                { label: "Player ID", value: order.player_id || "—", mono: true },
                { label: "Game", value: order.game?.name || "—" },
                { label: "Package", value: order.package?.name || "—" },
                { label: "Quantity", value: String(order.quantity ?? 1) },
                { label: "Amount", value: formatBDT(amount) },
                { label: "Cost price", value: cost === null ? "Not recorded" : formatBDT(cost) },
                {
                  label: "Profit",
                  value: order.profit === null || order.profit === undefined ? "—" : formatBDT(order.profit),
                },
                { label: "Payment method", value: order.payment_method || "—" },
                { label: "TrxID", value: order.payment_id || "—", mono: true },
                { label: "Sender number", value: order.sender_number || "—", mono: true },
                { label: "Delivered at", value: order.completed_at ? formatDateTime(order.completed_at) : "—" },
              ].map((row) => (
                <div key={row.label} className="rounded border border-border bg-midnight-ink p-sm">
                  <dt className="font-label text-label-sm text-secondary-text">{row.label}</dt>
                  <dd className={cn("mt-xs font-label text-label-md text-primary-text break-words", row.mono && "font-mono")}>
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>

            {notes && Object.keys(notes).length > 0 ? (
              <div className="rounded border border-border bg-midnight-ink p-md">
                <h3 className="eyebrow mb-sm">Order notes</h3>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                  {Object.entries(notes).map(([key, value]) => (
                    <div key={key}>
                      <dt className="font-label text-label-sm text-secondary-text capitalize">{key}</dt>
                      <dd className="font-body text-body-sm text-primary-text break-words">
                        {value === null || value === undefined || value === "" ? "—" : String(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
          </article>

          <article className="table-shell">
            <header className="px-md py-md border-b border-border">
              <h2 className="section-title">Audit history</h2>
              <p className="section-subtitle">Every status change and action on this order</p>
            </header>
            {history.length === 0 ? (
              <EmptyState icon="history" title="No history yet" description="Order events will appear here." />
            ) : (
              <ul className="divide-y divide-border">
                {history.map((log) => (
                  <li key={log.id} className="px-md py-sm flex items-start gap-sm">
                    <span className="w-8 h-8 rounded border border-border bg-surface flex items-center justify-center text-secondary-text shrink-0 mt-0.5">
                      <Icon name="history" className="text-title-md" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-label text-label-md text-primary-text">
                        {log.action.replace(/_/g, " ")}
                        {log.from_status || log.to_status ? (
                          <span className="ml-sm font-body text-body-sm text-secondary-text">
                            {log.from_status ? `${log.from_status} → ` : ""}
                            {log.to_status ?? ""}
                          </span>
                        ) : null}
                      </p>
                      <p className="font-body text-body-sm text-secondary-text">
                        {log.actor_role || "system"} · {formatDateTime(log.created_at)}
                      </p>
                      {log.metadata && Object.keys(log.metadata).length > 0 ? (
                        <pre className="mt-xs rounded bg-midnight-ink border border-border p-sm font-mono text-mono-sm text-secondary-text overflow-x-auto whitespace-pre-wrap break-words">
                          {JSON.stringify(log.metadata, null, 2)}
                        </pre>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </article>
        </div>

        <div className="flex flex-col gap-md min-w-0">
          <article className="card card-pad flex flex-col gap-sm">
            <h2 className="section-title">Customer</h2>
            {order.customer ? (
              <>
                <p className="font-label text-label-lg text-primary-text break-all">
                  {order.customer.name || "Unnamed customer"}
                </p>
                <p className="font-body text-body-sm text-secondary-text break-all">{order.customer.email}</p>
                <div className="flex flex-wrap items-center gap-sm">
                  <span
                    className={cn(
                      "badge",
                      order.customer.status === "active"
                        ? "badge-success"
                        : order.customer.status === "suspended"
                          ? "badge-danger"
                          : "badge-neutral",
                    )}
                  >
                    {order.customer.status}
                  </span>
                  {order.customer.is_deleted ? <span className="badge-danger badge">Deleted</span> : null}
                </div>
                <Link href={`/customers/${order.customer.id}`} className="btn-secondary btn-sm self-start mt-xs">
                  <Icon name="person" />
                  View customer
                </Link>
              </>
            ) : (
              <p className="font-body text-body-sm text-secondary-text">Customer record not found.</p>
            )}
          </article>

          <article className="card card-pad flex flex-col gap-sm">
            <h2 className="section-title">Payment timeline</h2>
            {history.filter((log) => log.action.startsWith("payment") || log.action.includes("deliver")).length === 0 ? (
              <p className="font-body text-body-sm text-secondary-text">No payment events recorded yet.</p>
            ) : (
              <ul className="flex flex-col gap-sm">
                {history
                  .filter((log) => log.action.startsWith("payment") || log.action.includes("deliver"))
                  .map((log) => (
                    <li key={log.id} className="rounded border border-border bg-midnight-ink p-sm">
                      <p className="font-label text-label-md text-primary-text capitalize">
                        {log.action.replace(/_/g, " ")}
                      </p>
                      <p className="font-body text-body-sm text-secondary-text">{formatDateTime(log.created_at)}</p>
                    </li>
                  ))}
              </ul>
            )}
          </article>

        </div>
      </section>

      <Modal
        open={modalOpen}
        onClose={() => (submitting ? undefined : setModalOpen(false))}
        title={action ? actionConfig[action].title : ""}
        description={action ? actionConfig[action].description : undefined}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={submitting}>
              Cancel
            </button>
            <button
              type="button"
              className={action ? actionConfig[action].tone : "btn-primary"}
              onClick={() => void submitAction()}
              disabled={submitting}
            >
              {submitting ? "Working…" : deliverLabel}
            </button>
          </>
        }
      >
        {action === "reject" || action === "fail" ? (
          <div>
            <label className="field-label" htmlFor="order-reason">
              Reason
            </label>
            <textarea
              id="order-reason"
              className="textarea"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={
                action === "reject"
                  ? "e.g. TrxID not found in bKash statement"
                  : "e.g. Game server maintenance prevented top-up"
              }
              maxLength={500}
            />
          </div>
        ) : null}

        {action === "confirm" ? (
          <p className="font-body text-body-sm text-secondary-text">
            This action is recorded in the order audit trail.
          </p>
        ) : null}
      </Modal>

    </div>
  );
}
