"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { useAdmin } from "@/components/shell/AppShell";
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
import type { AdminUser, AdminUsersResponse } from "@/lib/types";
import { cn, formatDate, formatDateTime, formatNumber, initials, roleLabel } from "@/lib/utils";

interface CreateFormState {
  name: string;
  email: string;
  password: string;
  role: "admin" | "super_admin";
}

interface EditFormState {
  name: string;
  role: "admin" | "super_admin";
  status: "active" | "suspended";
}

const EMPTY_CREATE: CreateFormState = { name: "", email: "", password: "", role: "admin" };

export function AdminUsersClient() {
  const { toast } = useToast();
  const { profile, refreshNav } = useAdmin();
  usePageTitle("Admin users");
  const canManage = profile.role === "super_admin";

  const [searchInput, setSearchInput] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<AdminUsersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateFormState>(EMPTY_CREATE);
  const [creating, setCreating] = useState(false);

  const [editTarget, setEditTarget] = useState<AdminUser | null>(null);
  const [editForm, setEditForm] = useState<EditFormState>({ name: "", role: "admin", status: "active" });
  const [savingEdit, setSavingEdit] = useState(false);

  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<AdminUsersResponse>(
          `/admin/users${buildQuery({ search: search || undefined, role, status, page, limit: 20 })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load admin users.");
      } finally {
        setLoading(false);
      }
    },
    [search, role, status, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, role, status]);

  useEffect(() => {
    const handler = () => void load(true);
    window.addEventListener("sgs:refresh", handler);
    return () => window.removeEventListener("sgs:refresh", handler);
  }, [load]);

  function openCreate() {
    setCreateForm(EMPTY_CREATE);
    setCreateOpen(true);
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const name = createForm.name.trim();
    const email = createForm.email.trim();
    if (name.length < 2) {
      toast("Name must be at least 2 characters.", "error");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      toast("Enter a valid email address.", "error");
      return;
    }
    if (createForm.password.length < 8) {
      toast("Password must be at least 8 characters.", "error");
      return;
    }
    setCreating(true);
    try {
      await apiFetch("/admin/users", {
        method: "POST",
        json: { name, email, password: createForm.password, role: createForm.role },
      });
      toast("Admin account created.");
      setCreateOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to create the admin account.", "error");
    } finally {
      setCreating(false);
    }
  }

  function openEdit(user: AdminUser) {
    setEditTarget(user);
    setEditForm({ name: user.name ?? "", role: user.role, status: user.status === "suspended" ? "suspended" : "active" });
  }

  async function handleEdit(event: FormEvent) {
    event.preventDefault();
    if (!editTarget) return;
    if (editForm.name.trim().length < 2) {
      toast("Name must be at least 2 characters.", "error");
      return;
    }
    setSavingEdit(true);
    try {
      await apiFetch(`/admin/users/${editTarget.id}`, {
        method: "PATCH",
        json: {
          name: editForm.name.trim(),
          role: editForm.role,
          status: editForm.status,
        },
      });
      toast("Admin account updated.");
      setEditTarget(null);
      await load(true);
      refreshNav();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to update the admin account.", "error");
    } finally {
      setSavingEdit(false);
    }
  }

  function openReset(user: AdminUser) {
    setResetTarget(user);
    setNewPassword("");
  }

  async function handleReset(event: FormEvent) {
    event.preventDefault();
    if (!resetTarget) return;
    if (newPassword.length < 8) {
      toast("Password must be at least 8 characters.", "error");
      return;
    }
    setResetting(true);
    try {
      await apiFetch(`/admin/users/${resetTarget.id}/reset-password`, {
        method: "POST",
        json: { newPassword },
      });
      toast("Password reset. Share the new password securely.");
      setResetTarget(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to reset the password.", "error");
    } finally {
      setResetting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/users/${deleteTarget.id}`, { method: "DELETE" });
      toast("Admin account removed.");
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to remove the admin account.", "error");
    } finally {
      setDeleting(false);
    }
  }

  const users = result?.data ?? [];
  const stats = result?.stats;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Admin users"
        subtitle="Console access is limited to active admin and super admin accounts."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            {canManage ? (
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Icon name="person_add" />
                New admin
              </button>
            ) : null}
          </>
        }
      />

      {!canManage ? (
        <div className="rounded border border-info/30 bg-info-container p-sm flex items-start gap-sm">
          <Icon name="info" className="text-on-info-container shrink-0" />
          <p className="font-body text-body-sm text-on-info-container">
            Only super admins can create, edit, reset passwords or remove admin accounts. You can review the team here.
          </p>
        </div>
      ) : null}

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard label="Total admins" value={stats ? formatNumber(stats.total) : "—"} icon="admin_panel_settings" accent="violet" loading={loading && !result} />
        <StatCard label="Super admins" value={stats ? formatNumber(stats.superAdmins) : "—"} icon="shield" accent="lime" loading={loading && !result} />
        <StatCard label="Admins" value={stats ? formatNumber(stats.admins) : "—"} icon="person" accent="info" loading={loading && !result} />
        <StatCard label="Active" value={stats ? formatNumber(stats.active) : "—"} icon="check_circle" accent="warning" loading={loading && !result} />
      </section>

      <div className="card card-pad grid grid-cols-1 md:grid-cols-[1fr_170px_170px] gap-sm">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search name or email…"
            className="input pl-9"
            aria-label="Search admin users"
          />
        </div>
        <select className="select" value={role} onChange={(event) => setRole(event.target.value)} aria-label="Filter by role">
          <option value="all">All roles</option>
          <option value="super_admin">Super admin</option>
          <option value="admin">Admin</option>
        </select>
        <select className="select" value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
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
                  <th>Admin</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Last updated</th>
                  {canManage ? <th /> : null}
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={canManage ? 6 : 5} rows={5} />
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 6 : 5}>
                      <EmptyState
                        icon="admin_panel_settings"
                        title="No admin users found"
                        description={search || role !== "all" || status !== "all" ? "Try a different search or filter." : "Provision the first admin account to get started."}
                      />
                    </td>
                  </tr>
                ) : (
                  users.map((user) => {
                    const isSelf = user.id === profile.id;
                    return (
                      <tr key={user.id}>
                        <td>
                          <div className="flex items-center gap-sm min-w-0">
                            <span className="w-8 h-8 rounded bg-violet-container border border-voltage-violet text-on-violet-container font-label text-label-sm flex items-center justify-center shrink-0">
                              {initials(user.name || user.email) || "A"}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-label text-label-md text-primary-text">
                                {user.name || "Unnamed admin"}
                                {isSelf ? <span className="ml-xs badge-neutral">You</span> : null}
                              </p>
                              <p className="truncate font-body text-body-sm text-secondary-text">{user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={cn("badge", user.role === "super_admin" ? "badge-lime" : "badge-violet")}>
                            {roleLabel(user.role)}
                          </span>
                        </td>
                        <td>
                          <span className={cn("badge capitalize", user.status === "active" ? "badge-success" : "badge-danger")}>
                            {user.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap text-secondary-text">{formatDate(user.created_at)}</td>
                        <td className="whitespace-nowrap text-secondary-text">
                          {user.updated_at ? formatDateTime(user.updated_at) : "—"}
                        </td>
                        {canManage ? (
                          <td>
                            <div className="flex items-center justify-end gap-xs">
                              <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(user)}>
                                <Icon name="edit" />
                                Edit
                              </button>
                              <button type="button" className="btn-secondary btn-sm" onClick={() => openReset(user)}>
                                <Icon name="lock" />
                                Reset
                              </button>
                              <button
                                type="button"
                                className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                                onClick={() => setDeleteTarget(user)}
                                disabled={isSelf}
                                title={isSelf ? "You cannot delete your own account" : "Delete admin"}
                                aria-label={`Delete ${user.email}`}
                              >
                                <Icon name="delete" />
                              </button>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })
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
        open={createOpen}
        onClose={() => (creating ? undefined : setCreateOpen(false))}
        title="Create admin account"
        description="The account can sign in immediately with this email and password."
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </button>
            <button type="submit" form="admin-create-form" className="btn-primary" disabled={creating}>
              {creating ? "Creating…" : "Create admin"}
            </button>
          </>
        }
      >
        <form id="admin-create-form" className="flex flex-col gap-md" onSubmit={handleCreate}>
          <div>
            <label className="field-label" htmlFor="admin-name">Full name</label>
            <input
              id="admin-name"
              className="input"
              value={createForm.name}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, name: event.target.value }))}
              maxLength={100}
              required
            />
          </div>
          <div>
            <label className="field-label" htmlFor="admin-email">Email</label>
            <input
              id="admin-email"
              type="email"
              className="input"
              value={createForm.email}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, email: event.target.value }))}
              maxLength={160}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="admin-password">Password</label>
              <input
                id="admin-password"
                type="password"
                className="input"
                value={createForm.password}
                onChange={(event) => setCreateForm((prev) => ({ ...prev, password: event.target.value }))}
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="admin-role">Role</label>
              <select
                id="admin-role"
                className="select"
                value={createForm.role}
                onChange={(event) => setCreateForm((prev) => ({ ...prev, role: event.target.value as CreateFormState["role"] }))}
              >
                <option value="admin">Admin</option>
                <option value="super_admin">Super admin</option>
              </select>
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editTarget)}
        onClose={() => (savingEdit ? undefined : setEditTarget(null))}
        title="Edit admin account"
        description={editTarget?.email}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setEditTarget(null)} disabled={savingEdit}>
              Cancel
            </button>
            <button type="submit" form="admin-edit-form" className="btn-primary" disabled={savingEdit}>
              {savingEdit ? "Saving…" : "Save changes"}
            </button>
          </>
        }
      >
        <form id="admin-edit-form" className="flex flex-col gap-md" onSubmit={handleEdit}>
          <div>
            <label className="field-label" htmlFor="admin-edit-name">Full name</label>
            <input
              id="admin-edit-name"
              className="input"
              value={editForm.name}
              onChange={(event) => setEditForm((prev) => ({ ...prev, name: event.target.value }))}
              maxLength={100}
              required
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="admin-edit-role">Role</label>
              <select
                id="admin-edit-role"
                className="select"
                value={editForm.role}
                onChange={(event) => setEditForm((prev) => ({ ...prev, role: event.target.value as EditFormState["role"] }))}
              >
                <option value="admin">Admin</option>
                <option value="super_admin">Super admin</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="admin-edit-status">Status</label>
              <select
                id="admin-edit-status"
                className="select"
                value={editForm.status}
                onChange={(event) => setEditForm((prev) => ({ ...prev, status: event.target.value as EditFormState["status"] }))}
              >
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>
          <p className="font-body text-body-sm text-secondary-text">
            The last active super admin cannot be demoted or suspended.
          </p>
        </form>
      </Modal>

      <Modal
        open={Boolean(resetTarget)}
        onClose={() => (resetting ? undefined : setResetTarget(null))}
        title="Reset password"
        description={resetTarget?.email}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setResetTarget(null)} disabled={resetting}>
              Cancel
            </button>
            <button type="submit" form="admin-reset-form" className="btn-primary" disabled={resetting}>
              {resetting ? "Resetting…" : "Reset password"}
            </button>
          </>
        }
      >
        <form id="admin-reset-form" className="flex flex-col gap-md" onSubmit={handleReset}>
          <div>
            <label className="field-label" htmlFor="admin-new-password">New password</label>
            <input
              id="admin-new-password"
              type="password"
              className="input"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              required
            />
          </div>
          <p className="font-body text-body-sm text-secondary-text">
            Share the new password with the admin over a secure channel. They can change it after signing in.
          </p>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove admin account?"
        message={`${deleteTarget?.email ?? ""} will lose access to the console immediately.`}
        confirmLabel="Remove admin"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
