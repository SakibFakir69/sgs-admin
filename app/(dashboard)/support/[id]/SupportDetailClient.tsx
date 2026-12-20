"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

import { useAdmin } from "@/components/shell/AppShell";
import { Icon } from "@/components/ui/Icon";
import { EmptyState, ErrorState, LoadingCard, PageHeader, StatusBadge } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, usePageTitle } from "@/lib/api";
import type { SupportMessage, SupportTicket } from "@/lib/types";
import { cn, formatBDT, formatDateTime } from "@/lib/utils";

const STATUSES = ["open", "in_progress", "resolved", "closed"] as const;

/** How often to check for new customer messages while this tab is open. */
const POLL_MS = 8000;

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

  // Chat thread
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [threadError, setThreadError] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(id);
  // Keep the ref in sync outside of render so async callbacks can detect a
  // navigation to a different ticket.
  useEffect(() => {
    idRef.current = id;
  }, [id]);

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

  /** Pure fetch of the thread — the effect applies it in `.then`. */
  const fetchThread = useCallback(async () => {
    try {
      const data = await apiFetch<{ data: SupportMessage[] }>(
        `/admin/support/${id}/messages`,
      );
      return { ok: true as const, messages: data.data ?? [] };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : "Unable to load messages.",
      };
    }
  }, [id]);

  const applyThread = useCallback(
    (outcome: Awaited<ReturnType<typeof fetchThread>>) => {
      // Ignore a response for a ticket the admin navigated away from.
      if (idRef.current !== id) return;
      if (outcome.ok) {
        setMessages(outcome.messages);
        setThreadError(null);
      } else {
        setThreadError(outcome.error);
      }
    },
    [id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Load the thread with the ticket, then poll for customer replies.
  useEffect(() => {
    let stopped = false;

    fetchThread().then((outcome) => {
      if (!stopped) applyThread(outcome);
    });

    let timer: number | undefined;
    const tick = async () => {
      if (stopped) return;
      if (document.visibilityState === "visible") {
        const outcome = await fetchThread();
        if (!stopped) applyThread(outcome);
      }
      if (!stopped) timer = window.setTimeout(tick, POLL_MS);
    };
    timer = window.setTimeout(tick, POLL_MS);

    return () => {
      stopped = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [fetchThread, applyThread]);

  // Pin to the newest message whenever the thread grows.
  useEffect(() => {
    const node = threadRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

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
      // Pull the fresh thread (which now includes this reply) and the ticket.
      fetchThread().then(applyThread);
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
              <h2 className="section-title">Conversation</h2>
              <p className="section-subtitle">
                From {ticket.users?.name || "Unnamed customer"} ({ticket.users?.email || "—"}) · opened {formatDateTime(ticket.created_at)}
              </p>
            </div>

            {threadError ? (
              <div className="rounded border border-danger/40 bg-danger-container p-sm font-body text-body-sm text-on-danger-container">
                {threadError} — showing the original ticket message below.
              </div>
            ) : null}

            {/* Live thread (support_messages), with the pre-chat columns as
                fallback so tickets created before the chat migration still
                read as a conversation. */}
            {!threadError && messages.length > 0 ? (
              <div
                ref={threadRef}
                className="flex max-h-[32rem] flex-col gap-sm overflow-y-auto rounded border border-border bg-midnight-ink p-md"
              >
                {messages.map((item) => {
                  const mine = item.sender_role === "admin";
                  return (
                    <div
                      key={item.id}
                      className={cn("flex", mine ? "justify-end" : "justify-start")}
                    >
                      <div
                        className={cn(
                          "max-w-[85%] rounded p-sm",
                          mine
                            ? "border border-success/30 bg-success-container"
                            : "border border-border bg-elevated-surface",
                        )}
                      >
                        <p className="eyebrow mb-xs text-secondary-text">
                          {mine ? "You" : "Customer"} · {formatDateTime(item.created_at)}
                        </p>
                        <p
                          className={cn(
                            "font-body text-body-md whitespace-pre-line break-words",
                            mine ? "text-on-success-container" : "text-primary-text",
                          )}
                        >
                          {item.body}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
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
              </>
            )}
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
