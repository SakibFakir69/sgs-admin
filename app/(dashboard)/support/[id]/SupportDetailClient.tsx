"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { useAdmin } from "@/components/shell/AppShell";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, LoadingCard, PageHeader, StatusBadge } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, usePageTitle } from "@/lib/api";
import type { SupportTicket } from "@/lib/types";
import { cn, formatBDT, formatDateTime } from "@/lib/utils";

const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;

export function SupportDetailClient() {
  const params = useParams<{ id: string }>();
  const { toast } = useToast();
  const { refreshNav } = useAdmin();
  usePageTitle("Support ticket");
  const id = params.id;

  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [replyStatus, setReplyStatus] = useState("resolved");
  const [sending, setSending] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<SupportTicket>(`/admin/support/${id}`);
        setTicket(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load ticket.");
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

  async function submitReply(event: FormEvent) {
    event.preventDefault();
    const value = reply.trim();
    if (value.length < 2) {
      toast("Write a reply before sending.", "error");
      return;
    }
    setSending(true);
    try {
      await apiFetch(`/admin/support/${id}/reply`, {
        method: "POST",
        json: { reply: value, status: replyStatus },
      });
      toast("Reply sent to the customer.");
      setReply("");
      await load(true);
      refreshNav();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to send reply.", "error");
    } finally {
      setSending(false);
    }
  }

  async function changeStatus(status: string) {
    if (!ticket || ticket.status === status) return;
    setStatusSaving(true);
    try {
      await apiFetch(`/admin/support/${id}/status`, { method: "PATCH", json: { status } });
      toast(`Ticket marked as ${status.replace("_", " ")}.`);
      await load(true);
      refreshNav();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to update status.", "error");
    } finally {
      setStatusSaving(false);
    }
  }

  if (loading && !ticket) return <LoadingCard rows={8} />;
  if (error && !ticket)
    return (
      <ErrorState
        message={error}
        onRetry={() => void load()}
        backHref="/support"
        backLabel="Back to support"
      />
    );
  if (!ticket) return null;

  const order = ticket.orders ?? ticket.order ?? null;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title={ticket.subject}
        subtitle={`Ticket ${ticket.id.slice(0, 8)}… · opened ${formatDateTime(ticket.created_at)}`}
        badge={
          <span
            className={cn(
              "badge capitalize",
              ticket.status === "open"
                ? "badge-warning"
                : ticket.status === "in_progress"
                  ? "badge-info"
                  : ticket.status === "resolved"
                    ? "badge-success"
                    : "badge-neutral",
            )}
          >
            {ticket.status.replace("_", " ")}
          </span>
        }
        actions={
          <>
            <Link href="/support" className="btn-secondary">
              <Icon name="arrow_back" />
              Back to support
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
            <div>
              <h2 className="section-title">Customer message</h2>
              <p className="section-subtitle">
                From {ticket.users?.name || "Unnamed customer"} ({ticket.users?.email || "—"}) · {formatDateTime(ticket.created_at)}
              </p>
            </div>
            <div className="rounded border border-border bg-midnight-ink p-md font-body text-body-md text-primary-text whitespace-pre-line">
              {ticket.message}
            </div>

            {ticket.admin_reply ? (
              <div className="rounded border border-success/30 bg-success-container p-md">
                <p className="eyebrow text-on-success-container mb-xs">Previous reply</p>
                <p className="font-body text-body-md text-on-success-container whitespace-pre-line">{ticket.admin_reply}</p>
                {ticket.replied_at ? (
                  <p className="mt-sm font-body text-body-sm text-on-success-container/80">
                    Sent {formatDateTime(ticket.replied_at)}
                  </p>
                ) : null}
              </div>
            ) : null}
          </article>

          <article className="card card-pad flex flex-col gap-md">
            <div>
              <h2 className="section-title">Reply to customer</h2>
              <p className="section-subtitle">Your reply is saved on the ticket and the selected status is applied.</p>
            </div>
            <form onSubmit={submitReply} className="flex flex-col gap-md">
              <div>
                <label className="field-label" htmlFor="support-reply">Reply</label>
                <textarea
                  id="support-reply"
                  className="textarea min-h-[140px]"
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  placeholder="Write a helpful response with next steps…"
                  maxLength={5000}
                  required
                />
              </div>
              <div className="flex flex-col sm:flex-row sm:items-end gap-sm">
                <div className="sm:w-52">
                  <label className="field-label" htmlFor="support-reply-status">Set status after reply</label>
                  <select
                    id="support-reply-status"
                    className="select"
                    value={replyStatus}
                    onChange={(event) => setReplyStatus(event.target.value)}
                  >
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="btn-primary sm:ml-auto" disabled={sending}>
                  <Icon name="send" />
                  {sending ? "Sending…" : "Send reply"}
                </button>
              </div>
            </form>
          </article>
        </div>

        <div className="flex flex-col gap-md min-w-0">
          <article className="card card-pad flex flex-col gap-sm">
            <h2 className="section-title">Ticket status</h2>
            <p className="section-subtitle">Update the workflow status without sending a reply.</p>
            <div className="grid grid-cols-2 gap-sm mt-xs">
              {STATUSES.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={cn(
                    "btn-sm rounded border font-label text-label-md capitalize transition-colors cursor-pointer disabled:opacity-50",
                    ticket.status === status
                      ? "bg-violet-container text-on-violet-container border-voltage-violet"
                      : "bg-elevated-surface text-secondary-text border-border hover:border-voltage-violet hover:text-primary-text",
                  )}
                  onClick={() => void changeStatus(status)}
                  disabled={statusSaving || ticket.status === status}
                >
                  {status.replace("_", " ")}
                </button>
              ))}
            </div>
          </article>

          <article className="card card-pad flex flex-col gap-sm">
            <h2 className="section-title">Customer</h2>
            {ticket.users ? (
              <>
                <p className="font-label text-label-lg text-primary-text break-words">
                  {ticket.users.name || "Unnamed customer"}
                </p>
                <p className="font-body text-body-sm text-secondary-text break-all">{ticket.users.email}</p>
                <Link href={`/customers/${ticket.users.id}`} className="btn-secondary btn-sm self-start mt-xs">
                  <Icon name="person" />
                  View customer profile
                </Link>
              </>
            ) : (
              <EmptyState icon="person" title="Customer unavailable" description="The customer record could not be loaded." />
            )}
          </article>

          <article className="card card-pad flex flex-col gap-sm">
            <h2 className="section-title">Linked order</h2>
            {order ? (
              <>
                <div className="flex items-center justify-between gap-sm">
                  <Link href={`/orders/${order.id}`} className="font-mono text-mono-md text-acid-lime hover:underline">
                    {order.order_number}
                  </Link>
                  <StatusBadge status={order.status} />
                </div>
                <p className="font-body text-body-sm text-secondary-text">
                  {order.product_name || "Order"} · {formatBDT(Number(order.amount) || 0)}
                </p>
                {order.player_id ? (
                  <p className="font-mono text-mono-sm text-secondary-text">Player UID: {order.player_id}</p>
                ) : null}
                <Link href={`/orders/${order.id}`} className="btn-secondary btn-sm self-start mt-xs">
                  <Icon name="open_in_new" />
                  Open order
                </Link>
              </>
            ) : (
              <p className="font-body text-body-sm text-secondary-text">No order is attached to this ticket.</p>
            )}
          </article>
        </div>
      </section>
    </div>
  );
}
