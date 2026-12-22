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

type ActionKind =
  | "confirm"
  | "reject"
  | "deliver"
  | "fail"
  | "retry"
  | "refund";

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
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const [giftCodes, setGiftCodes] = useState("");
  const [supplierChecked, setSupplierChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [supplierAction, setSupplierAction] = useState<"submit" | "sync" | null>(null);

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
  // A gift card not sent to a supplier: the admin types the code to send.
  const needsHandCodes =
    notes?.delivery === "code" && !order?.supplier_product_key && !order?.supplier_delivery_note;
  const verifiedUsername =
    typeof notes?.verifiedUsername === "string" && notes.verifiedUsername.trim()
      ? notes.verifiedUsername.trim()
      : null;

  function openAction(kind: ActionKind) {
    setAction(kind);
    setReason("");
    setRefundAmount("");
    setRefundReference("");
    setGiftCodes("");
    setSupplierChecked(false);
    setModalOpen(true);
  }

  async function submitAction() {
    if (!action || !order) return;
    if ((action === "reject" || action === "fail") && !reason.trim()) {
      toast("Enter a reason before continuing.", "error");
      return;
    }
    if (action === "refund" && refundAmount.trim()) {
      const parsed = Number(refundAmount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        toast("Refund amount must be greater than 0.", "error");
        return;
      }
      if (parsed > (Number(order.amount) || 0)) {
        toast("Refund amount cannot be more than the paid amount.", "error");
        return;
      }
    }
    setSubmitting(true);
    try {
      if (action === "retry") {
        const result = await apiFetch<{
          submitted?: boolean;
          alreadySubmitted?: boolean;
          supplierOrderIds?: string[];
          supplierStatus?: string;
          errors?: string[];
        }>(`/admin/orders/${order.id}/retry-supplier`, {
          method: "POST",
          json: {},
        });
        const failed = result?.submitted === false;
        toast(
          failed
            ? `Supplier retry failed${result?.errors?.length ? `: ${result.errors.join("; ")}` : ""}.`
            : result?.alreadySubmitted
              ? "Supplier top-up was already submitted."
              : `Supplier top-up retried${result?.supplierStatus ? ` (${result.supplierStatus})` : ""}.`,
          failed ? "error" : "success",
        );
      } else {
        let body: Record<string, unknown> = {};
        if (action === "reject" || action === "fail") body = { reason: reason.trim() };
        if (action === "refund") {
          body = {
            ...(refundAmount.trim() ? { amount: Number(refundAmount) } : {}),
            ...(refundReference.trim() ? { reference: refundReference.trim() } : {}),
          };
        }
        if (action === "deliver" && needsHandCodes) {
          if (!giftCodes.trim()) {
            toast("Enter the gift card code to send to the customer.", "error");
            setSubmitting(false);
            return;
          }
          body.codes = giftCodes.trim();
        }
        if (
          supplierChecked &&
          (action === "deliver" || action === "fail" || action === "refund")
        ) {
          body.supplierChecked = true;
        }
        const result = await apiFetch<OrderDetail & {
          supplier_result?: { submitted?: boolean; error?: string; alreadySubmitted?: boolean; supplierStatus?: string };
        }>(`/admin/orders/${order.id}/${action}`, {
          method: "POST",
          json: body,
        });
        const supplierResult = action === "confirm" ? result?.supplier_result : undefined;
        if (supplierResult && supplierResult.submitted === false) {
          toast(
            `Payment confirmed, but supplier top-up failed: ${supplierResult.error || "unknown error"}. Use Retry supplier top-up below.`,
            "error",
          );
        } else {
          toast(
            action === "confirm"
              ? supplierResult?.submitted
                ? `Payment confirmed. Supplier top-up submitted${supplierResult.supplierStatus ? ` (${supplierResult.supplierStatus})` : ""}.`
                : "Payment confirmed. Order is ready for delivery."
              : action === "deliver"
                ? "Order marked as delivered."
                : action === "reject"
                  ? "Payment rejected."
                  : action === "refund"
                    ? "Refund recorded."
                    : "Order marked as failed. Refund is now pending.",
          );
        }
      }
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

  async function submitToSupplier() {
    if (!order) return;
    setSupplierAction("submit");
    try {
      const result = await apiFetch<{
        submitted?: boolean;
        alreadySubmitted?: boolean;
        supplierOrderIds?: string[];
        supplierStatus?: string;
      }>(`/admin/orders/${order.id}/submit-supplier`, { method: "POST", json: {} });
      toast(
        result?.alreadySubmitted
          ? "Supplier order was already submitted."
          : `Supplier top-up submitted${result?.supplierStatus ? ` (${result.supplierStatus})` : ""}.`,
      );
      await load(true);
      refreshNav();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to submit to supplier.", "error");
    } finally {
      setSupplierAction(null);
    }
  }

  async function syncSupplierStatus() {
    if (!order) return;
    setSupplierAction("sync");
    try {
      const result = await apiFetch<OrderDetail>(`/admin/orders/${order.id}/supplier-sync`, { method: "POST", json: {} });
      toast(`Supplier status: ${result?.supplier_status || result?.status || "updated"}.`);
      await load(true);
      refreshNav();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to sync supplier status.", "error");
    } finally {
      setSupplierAction(null);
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
  const supplierOrderIds = Array.isArray(order.supplier_order_ids)
    ? order.supplier_order_ids.filter(Boolean)
    : [];
  const hasSupplier = Boolean(order.supplier_product_key || order.supplier_order_id || supplierOrderIds.length > 0);
  // Orders linked to RechargeGames may only be delivered once the supplier
  // reports delivery; the server answers 409 otherwise.
  const supplierLinked = Boolean(order.supplier_product_key);
  const supplierStatus = (order.supplier_status ?? "").toLowerCase();
  const supplierDelivered = supplierStatus === "delivered";
  const supplierSubmitted = Boolean(order.supplier_order_id || supplierOrderIds.length > 0);
  const supplierFailed = ["failed", "partially_failed", "rejected", "cancelled", "canceled", "refunded", "error"].includes(supplierStatus);
  const supplierBlocked = supplierLinked && !supplierDelivered;
  const canDeliver = order.status === "confirmed" && !supplierBlocked;
  const canFail = order.status === "confirmed";
  const canRefund = order.status === "failed" && order.refund_status !== "refunded";
  const canRetrySupplier =
    order.refund_status !== "refunded" &&
    Boolean(order.supplier_id && order.supplier_product_key) &&
    (order.status === "failed" || (order.status === "confirmed" && supplierSubmitted && supplierFailed));
  const canSubmitSupplier = order.status === "confirmed" && supplierLinked && !supplierSubmitted;
  const supplierNeedsAction = order.status === "confirmed" && supplierLinked && (supplierFailed || !supplierSubmitted);
  const canSyncSupplier = Boolean(order.supplier_order_id || supplierOrderIds.length > 0);
  const supplierStatusTone =
    order.supplier_status === "delivered"
      ? "badge-success"
      : order.supplier_status === "failed" || order.supplier_status === "partially_failed"
        ? "badge-danger"
        : order.supplier_status
          ? "badge-warning"
          : "badge-neutral";
  const deliverLabel =
    action === "confirm"
      ? "Confirm payment"
      : action === "reject"
        ? "Reject payment"
        : action === "deliver"
          ? "Mark delivered"
          : action === "fail"
            ? "Mark failed"
            : action === "retry"
              ? "Retry supplier top-up"
              : "Record refund";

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
      description: supplierLinked
        ? "RechargeGames reports this top-up as delivered. Mark the order delivered to complete it."
        : "Mark this manual top-up as delivered. Make sure the customer's game account has been topped up.",
      tone: "btn-lime",
    },
    fail: {
      title: "Mark order as failed",
      description: "Use this when the payment was confirmed but the top-up could not be completed. The refund is then marked as pending.",
      tone: "btn-danger-solid",
    },
    retry: {
      title: "Retry supplier top-up",
      description:
        "The order is reopened as confirmed and sent to RechargeGames again with a new buyer reference. The server first verifies the previous supplier order failed, so the player cannot be topped up twice.",
      tone: "btn-lime",
    },
    refund: {
      title: "Record refund",
      description:
        "Record that the money was sent back to the customer. Leave the amount blank to record a full refund. This does not move money by itself.",
      tone: "btn-lime",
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
                {canSubmitSupplier ? (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => void submitToSupplier()}
                    disabled={supplierAction !== null}
                  >
                    <Icon name="send" />
                    {supplierAction === "submit" ? "Submitting…" : "Send to supplier"}
                  </button>
                ) : null}
                {canRetrySupplier ? (
                  <button type="button" className="btn-secondary" onClick={() => void openAction("retry")}>
                    <Icon name="refresh" />
                    Retry supplier
                  </button>
                ) : null}
                {canRefund ? (
                  <button type="button" className="btn-primary" onClick={() => void openAction("refund")}>
                    <Icon name="payments" />
                    Record refund
                  </button>
                ) : null}
              </div>
            </div>

            {order.status === "confirmed" && supplierBlocked ? (
              <div
                role="status"
                className={cn(
                  "flex items-start gap-sm rounded border p-sm font-body text-body-sm",
                  supplierNeedsAction
                    ? "border-danger/40 bg-danger-container text-on-danger-container"
                    : "border-info/30 bg-info-container text-on-info-container",
                )}
              >
                <Icon name={supplierNeedsAction ? "error" : "schedule"} className="text-title-md shrink-0 mt-[2px]" />
                <div className="min-w-0">
                  {supplierFailed ? (
                    <>
                      <p className="font-label text-label-md">RechargeGames could not deliver this top-up.</p>
                      <p className="break-words">
                        Reason: {order.supplier_failure_reason || "No reason was given by the supplier."}
                      </p>
                      <p className="mt-xs">Retry the supplier, or mark the order failed so the customer can be refunded.</p>
                    </>
                  ) : !supplierSubmitted ? (
                    <>
                      <p className="font-label text-label-md">The supplier has not accepted this order yet.</p>
                      {order.supplier_failure_reason ? <p className="break-words">Last error: {order.supplier_failure_reason}</p> : null}
                      <p className="mt-xs">Send it to the supplier, or mark it failed so the customer can be refunded.</p>
                    </>
                  ) : (
                    <>
                      <p className="font-label text-label-md">
                        Waiting for RechargeGames to deliver ({supplierStatus.replace(/_/g, " ") || "pending"}).
                      </p>
                      <p>Mark delivered becomes available once the supplier confirms delivery. Use Sync supplier status to check now.</p>
                    </>
                  )}
                </div>
              </div>
            ) : null}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
              {[
                { label: "Product", value: order.product_name },
                notes?.delivery === "account"
                  ? {
                      label: "Subscription account",
                      value: `${typeof notes.accountEmail === "string" ? notes.accountEmail : "—"} (password stored encrypted, deleted after delivery)`,
                      mono: false,
                    }
                  : notes?.delivery === "code"
                    ? { label: "Delivery", value: "Gift card code (shown to the customer once delivered)", mono: false }
                    : { label: "Player ID", value: order.player_id || "—", mono: true },
                ...(verifiedUsername ? [{ label: "Player name", value: verifiedUsername }] : []),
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
                ...(hasSupplier
                  ? [
                      {
                        label: "Supplier status",
                        value: order.supplier_status ? order.supplier_status.replace(/_/g, " ") : "Not submitted",
                      },
                      ...(order.supplier_failure_reason
                        ? [{ label: "Supplier failure reason", value: order.supplier_failure_reason }]
                        : []),
                      {
                        label: "Supplier order ID",
                        value: supplierOrderIds.length > 0 ? supplierOrderIds.join(", ") : order.supplier_order_id || "—",
                        mono: true,
                      },
                    ]
                  : []),
                { label: "Delivered at", value: order.completed_at ? formatDateTime(order.completed_at) : "—" },
                ...(order.refund_status && order.refund_status !== "none"
                  ? [
                      {
                        label: "Refund status",
                        value:
                          order.refund_status === "refunded"
                            ? "Refunded"
                            : order.refund_status === "pending"
                              ? "Pending refund"
                              : order.refund_status,
                      },
                      ...(order.refund_status === "refunded"
                        ? [
                            {
                              label: "Refund amount",
                              value:
                                order.refund_amount === null || order.refund_amount === undefined
                                  ? "—"
                                  : formatBDT(Number(order.refund_amount)),
                            },
                            { label: "Refund reference", value: order.refund_reference || "—", mono: true },
                            { label: "Refunded at", value: order.refunded_at ? formatDateTime(order.refunded_at) : "—" },
                          ]
                        : []),
                    ]
                  : []),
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

          {hasSupplier ? (
            <article className="card card-pad flex flex-col gap-sm">
              <header className="flex flex-wrap items-center justify-between gap-sm">
                <h2 className="section-title">Supplier top-up</h2>
                <span className={cn("badge", supplierStatusTone)}>
                  {order.supplier_status ? order.supplier_status.replace(/_/g, " ") : "Not submitted"}
                </span>
              </header>
              <dl className="flex flex-col gap-xs font-body text-body-sm">
                <div>
                  <dt className="font-label text-label-sm text-secondary-text">Product key</dt>
                  <dd className="font-mono text-mono-sm text-primary-text break-all">
                    {order.supplier_product_key || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-secondary-text">Supplier order ID</dt>
                  <dd className="font-mono text-mono-sm text-primary-text break-all">
                    {supplierOrderIds.length > 0 ? supplierOrderIds.join(", ") : order.supplier_order_id || "Not submitted yet"}
                  </dd>
                </div>
                {order.supplier_submitted_at ? (
                  <div>
                    <dt className="font-label text-label-sm text-secondary-text">Submitted at</dt>
                    <dd className="text-primary-text">{formatDateTime(order.supplier_submitted_at)}</dd>
                  </div>
                ) : null}
                {order.supplier_updated_at ? (
                  <div>
                    <dt className="font-label text-label-sm text-secondary-text">Last supplier update</dt>
                    <dd className="text-primary-text">{formatDateTime(order.supplier_updated_at)}</dd>
                  </div>
                ) : null}
                {order.supplier_delivery_note ? (
                  <div>
                    <dt className="font-label text-label-sm text-secondary-text">Delivery note</dt>
                    <dd className="text-primary-text break-words">{order.supplier_delivery_note}</dd>
                  </div>
                ) : null}
                {order.supplier_failure_reason ? (
                  <div>
                    <dt className="font-label text-label-sm text-secondary-text">Failure reason</dt>
                    <dd className="text-on-danger-container break-words">{order.supplier_failure_reason}</dd>
                  </div>
                ) : null}
                {order.supplier_attempt && Number(order.supplier_attempt) > 1 ? (
                  <div>
                    <dt className="font-label text-label-sm text-secondary-text">Supplier attempt</dt>
                    <dd className="text-primary-text">#{order.supplier_attempt}</dd>
                  </div>
                ) : null}
                {order.supplier_failed_parts && Number(order.supplier_failed_parts) > 0 ? (
                  <div>
                    <dt className="font-label text-label-sm text-secondary-text">Failed parts</dt>
                    <dd className="text-on-danger-container">{order.supplier_failed_parts}</dd>
                  </div>
                ) : null}
              </dl>
              {canSubmitSupplier || canSyncSupplier ? (
                <div className="flex flex-wrap items-center gap-sm mt-xs">
                  {canSubmitSupplier ? (
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      onClick={() => void submitToSupplier()}
                      disabled={supplierAction !== null}
                    >
                      <Icon name="send" />
                      {supplierAction === "submit" ? "Submitting…" : "Submit to supplier"}
                    </button>
                  ) : null}
                  {canSyncSupplier ? (
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => void syncSupplierStatus()}
                      disabled={supplierAction !== null}
                    >
                      <Icon name="refresh" className={supplierAction === "sync" ? "animate-spin" : undefined} />
                      {supplierAction === "sync" ? "Syncing…" : "Sync supplier status"}
                    </button>
                  ) : null}
                </div>
              ) : null}
              {order.status === "confirmed" && order.supplier_product_key ? (
                <p className="font-body text-body-sm text-secondary-text">
                  Auto top-up is linked to this order. Confirming payment submits it to RechargeGames; delivery updates arrive by webhook.
                  It can only be marked delivered after the supplier reports it delivered — otherwise retry it or mark it failed.
                </p>
              ) : null}
            </article>
          ) : null}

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

        {action === "retry" ? (
          <p className="font-body text-body-sm text-secondary-text">
            Only use this after checking the order is still failed at the supplier. Previous supplier order IDs:{" "}
            <span className="font-mono text-mono-sm text-primary-text">
              {supplierOrderIds.length > 0 ? supplierOrderIds.join(", ") : order.supplier_order_id || "none recorded"}
            </span>
            .
          </p>
        ) : null}

        {action === "refund" ? (
          <div className="flex flex-col gap-md">
            <div>
              <label className="field-label" htmlFor="refund-amount">
                Refund amount (BDT)
              </label>
              <input
                id="refund-amount"
                type="number"
                min={0.01}
                max={amount}
                step="0.01"
                className="input"
                value={refundAmount}
                onChange={(event) => setRefundAmount(event.target.value)}
                placeholder={`Full amount: ${formatBDT(amount)}`}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="refund-reference">
                Refund transaction ID (optional)
              </label>
              <input
                id="refund-reference"
                type="text"
                className="input"
                value={refundReference}
                onChange={(event) => setRefundReference(event.target.value)}
                placeholder="bKash / Nagad / bank transaction ID"
                maxLength={100}
              />
            </div>
            {hasSupplier ? <SupplierCheckedField checked={supplierChecked} onChange={setSupplierChecked} /> : null}
          </div>
        ) : null}

        {action === "deliver" && needsHandCodes ? (
          <div>
            <label className="field-label" htmlFor="gift-codes">
              Gift card code(s)
            </label>
            <textarea
              id="gift-codes"
              className="input min-h-24 font-mono"
              value={giftCodes}
              onChange={(event) => setGiftCodes(event.target.value)}
              placeholder="One code per line"
              maxLength={4000}
            />
            <p className="mt-xs font-body text-body-sm text-secondary-text">
              The customer sees these on My Orders with a Copy button.
            </p>
          </div>
        ) : null}

        {hasSupplier && (action === "deliver" || action === "fail") ? (
          <div className="mt-md">
            <SupplierCheckedField checked={supplierChecked} onChange={setSupplierChecked} />
          </div>
        ) : null}
      </Modal>

    </div>
  );
}

function SupplierCheckedField({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-sm font-body text-body-sm text-secondary-text cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]"
      />
      <span>I checked the supplier panel and confirmed the supplier order is settled.</span>
    </label>
  );
}
