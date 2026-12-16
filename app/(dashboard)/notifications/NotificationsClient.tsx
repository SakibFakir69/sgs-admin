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
import { apiFetch, buildQuery, useDebouncedValue, usePageTitle } from "@/lib/api";
import type { NotificationItem, NotificationListResponse } from "@/lib/types";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "draft", label: "Draft" },
  { key: "scheduled", label: "Scheduled" },
  { key: "sent", label: "Sent" },
  { key: "archived", label: "Archived" },
];

const TYPES = ["info", "promo", "alert", "maintenance"] as const;
const AUDIENCES = ["all", "customers", "admins"] as const;
const CHANNELS = ["in_app", "email", "push"] as const;
const STATUSES = ["draft", "scheduled", "sent", "archived"] as const;

interface NotificationFormState {
  title: string;
  message: string;
  type: NotificationItem["type"];
  audience: NotificationItem["audience"];
  channel: NotificationItem["channel"];
  status: NotificationItem["status"];
  actionUrl: string;
  scheduledAt: string;
}

const EMPTY_FORM: NotificationFormState = {
  title: "",
  message: "",
  type: "info",
  audience: "all",
  channel: "in_app",
  status: "draft",
  actionUrl: "",
  scheduledAt: "",
};

function toLocalInput(value: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusBadge(status: string) {
  if (status === "sent") return "badge-success";
  if (status === "scheduled") return "badge-info";
  if (status === "draft") return "badge-warning";
  return "badge-neutral";
}

function typeBadge(type: string) {
  if (type === "promo") return "badge-lime";
  if (type === "alert") return "badge-danger";
  if (type === "maintenance") return "badge-warning";
  return "badge-violet";
}

export function NotificationsClient() {
  const { toast } = useToast();
  usePageTitle("Notifications");

  const [status, setStatus] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<NotificationListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<NotificationItem | null>(null);
  const [form, setForm] = useState<NotificationFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NotificationItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<NotificationListResponse>(
          `/admin/notifications${buildQuery({
            search: search || undefined,
            status,
            type: typeFilter,
            page,
            limit: 20,
          })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load notifications.");
      } finally {
        setLoading(false);
      }
    },
    [search, status, typeFilter, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, status, typeFilter]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(item: NotificationItem) {
    setEditing(item);
    setForm({
      title: item.title,
      message: item.message,
      type: item.type,
      audience: item.audience,
      channel: item.channel,
      status: item.status,
      actionUrl: item.action_url ?? "",
      scheduledAt: toLocalInput(item.scheduled_at),
    });
    setModalOpen(true);
  }

  function updateForm<K extends keyof NotificationFormState>(key: K, value: NotificationFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (form.title.trim().length < 2) {
      toast("Title must be at least 2 characters.", "error");
      return;
    }
    if (form.message.trim().length < 2) {
      toast("Message must be at least 2 characters.", "error");
      return;
    }
    if (form.status === "scheduled" && !form.scheduledAt) {
      toast("Choose a schedule time for scheduled notifications.", "error");
      return;
    }
    const actionUrl = form.actionUrl.trim();
    if (actionUrl && !/^https?:\/\//i.test(actionUrl) && !actionUrl.startsWith("/")) {
      toast("Action URL must start with http(s):// or /.", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        message: form.message.trim(),
        type: form.type,
        audience: form.audience,
        channel: form.channel,
        status: form.status,
        actionUrl: actionUrl || null,
        scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : null,
      };
      if (editing) {
        await apiFetch(`/admin/notifications/${editing.id}`, { method: "PATCH", json: payload });
        toast("Notification updated.");
      } else {
        await apiFetch("/admin/notifications", { method: "POST", json: payload });
        toast("Notification created.");
      }
      setModalOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save notification.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function sendNow(item: NotificationItem) {
    setSendingId(item.id);
    try {
      await apiFetch(`/admin/notifications/${item.id}/send`, { method: "POST", json: {} });
      toast("Notification marked as sent.");
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to send notification.", "error");
    } finally {
      setSendingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/notifications/${deleteTarget.id}`, { method: "DELETE" });
      toast("Notification deleted.");
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete notification.", "error");
    } finally {
      setDeleting(false);
    }
  }

  const items = result?.data ?? [];
  const stats = result?.stats;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Notifications"
        subtitle="Compose announcements and promo alerts for customers or admins."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Icon name="add" />
              New notification
            </button>
          </>
        }
      />

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard label="Total" value={stats ? formatNumber(stats.total) : "—"} icon="notifications" accent="violet" loading={loading && !result} />
        <StatCard label="Sent" value={stats ? formatNumber(stats.sent) : "—"} icon="send" accent="lime" loading={loading && !result} />
        <StatCard label="Drafts" value={stats ? formatNumber(stats.draft) : "—"} icon="edit" accent="warning" loading={loading && !result} />
        <StatCard label="Scheduled" value={stats ? formatNumber(stats.scheduled) : "—"} icon="schedule" accent="info" loading={loading && !result} />
      </section>

      <div className="flex flex-wrap items-center gap-xs">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatus(tab.key)}
            className={cn(
              "px-sm py-1.5 rounded-sm font-label text-label-md border transition-colors cursor-pointer",
              status === tab.key
                ? "bg-violet-container text-on-violet-container border-voltage-violet"
                : "border-border text-secondary-text hover:text-primary-text bg-surface",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_180px] gap-sm">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search title or message…"
            className="input pl-9"
            aria-label="Search notifications"
          />
        </div>
        <select
          className="select"
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
          aria-label="Filter by type"
        >
          <option value="all">All types</option>
          {TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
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
                  <th>Notification</th>
                  <th>Type</th>
                  <th>Audience / Channel</th>
                  <th>Status</th>
                  <th>Schedule / Sent</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={6} rows={5} />
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <EmptyState
                        icon="notifications"
                        title="No notifications found"
                        description={search || status !== "all" || typeFilter !== "all" ? "Adjust your filters or search." : "Create your first announcement."}
                        action={
                          <button type="button" className="btn-primary" onClick={openCreate}>
                            <Icon name="add" />
                            New notification
                          </button>
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr key={item.id}>
                      <td className="max-w-[340px]">
                        <p className="truncate font-label text-label-md text-primary-text">{item.title}</p>
                        <p className="truncate font-body text-body-sm text-secondary-text">{item.message}</p>
                      </td>
                      <td>
                        <span className={cn("badge capitalize", typeBadge(item.type))}>{item.type}</span>
                      </td>
                      <td>
                        <p className="font-label text-label-md text-primary-text capitalize">{item.audience}</p>
                        <p className="font-body text-body-sm text-secondary-text">{item.channel.replace("_", " ")}</p>
                      </td>
                      <td>
                        <span className={cn("badge capitalize", statusBadge(item.status))}>{item.status}</span>
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">
                        {item.status === "sent"
                          ? formatDateTime(item.sent_at ?? item.created_at)
                          : item.scheduled_at
                            ? formatDateTime(item.scheduled_at)
                            : "—"}
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-xs">
                          {item.status !== "sent" ? (
                            <button
                              type="button"
                              className="btn-lime btn-sm"
                              onClick={() => void sendNow(item)}
                              disabled={sendingId === item.id}
                            >
                              <Icon name="send" />
                              {sendingId === item.id ? "Sending…" : "Send"}
                            </button>
                          ) : null}
                          <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(item)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                            onClick={() => setDeleteTarget(item)}
                            aria-label={`Delete ${item.title}`}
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
        title={editing ? "Edit notification" : "New notification"}
        description={editing ? "Update the content or delivery settings." : "Draft an in-app, email or push announcement."}
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="notification-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create notification"}
            </button>
          </>
        }
      >
        <form id="notification-form" className="flex flex-col gap-md" onSubmit={handleSubmit}>
          <div>
            <label className="field-label" htmlFor="notif-title">Title</label>
            <input
              id="notif-title"
              className="input"
              value={form.title}
              onChange={(event) => updateForm("title", event.target.value)}
              maxLength={150}
              placeholder="e.g. Weekend bonus on Mobile Legends"
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="notif-message">Message</label>
            <textarea
              id="notif-message"
              className="textarea min-h-[120px]"
              value={form.message}
              onChange={(event) => updateForm("message", event.target.value)}
              maxLength={5000}
              placeholder="Write the notification body…"
              required
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-md">
            <div>
              <label className="field-label" htmlFor="notif-type">Type</label>
              <select
                id="notif-type"
                className="select"
                value={form.type}
                onChange={(event) => updateForm("type", event.target.value as NotificationFormState["type"])}
              >
                {TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="notif-audience">Audience</label>
              <select
                id="notif-audience"
                className="select"
                value={form.audience}
                onChange={(event) => updateForm("audience", event.target.value as NotificationFormState["audience"])}
              >
                {AUDIENCES.map((audience) => (
                  <option key={audience} value={audience}>
                    {audience}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="notif-channel">Channel</label>
              <select
                id="notif-channel"
                className="select"
                value={form.channel}
                onChange={(event) => updateForm("channel", event.target.value as NotificationFormState["channel"])}
              >
                {CHANNELS.map((channel) => (
                  <option key={channel} value={channel}>
                    {channel.replace("_", " ")}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="notif-status">Status</label>
              <select
                id="notif-status"
                className="select"
                value={form.status}
                onChange={(event) => updateForm("status", event.target.value as NotificationFormState["status"])}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="notif-action-url">Action URL (optional)</label>
              <input
                id="notif-action-url"
                className="input"
                value={form.actionUrl}
                onChange={(event) => updateForm("actionUrl", event.target.value)}
                maxLength={2048}
                placeholder="/offers or https://…"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="notif-schedule">Schedule time {form.status === "scheduled" ? "(required)" : "(optional)"}</label>
              <input
                id="notif-schedule"
                type="datetime-local"
                className="input"
                value={form.scheduledAt}
                onChange={(event) => updateForm("scheduledAt", event.target.value)}
              />
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete notification?"
        message={`“${deleteTarget?.title ?? ""}” will be permanently deleted.`}
        confirmLabel="Delete notification"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
