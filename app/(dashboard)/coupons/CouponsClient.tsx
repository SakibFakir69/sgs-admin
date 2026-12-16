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
import { apiFetch, buildQuery, useDebouncedValue, usePageTitle, useSearchParamState } from "@/lib/api";
import type { Coupon, CouponListResponse } from "@/lib/types";
import { cn, formatBDT, formatDateTime, formatInputDate, formatNumber } from "@/lib/utils";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "disabled", label: "Disabled" },
  { key: "expired", label: "Expired" },
];

interface CouponFormState {
  code: string;
  description: string;
  type: "percentage" | "fixed";
  value: string;
  minOrder: string;
  maxDiscount: string;
  usageLimit: string;
  status: "active" | "disabled";
  expiresAt: string;
}

const EMPTY_FORM: CouponFormState = {
  code: "",
  description: "",
  type: "percentage",
  value: "",
  minOrder: "0",
  maxDiscount: "",
  usageLimit: "100",
  status: "active",
  expiresAt: "",
};

function effectiveBadge(status: string) {
  if (status === "active") return "badge-success";
  if (status === "expired") return "badge-warning";
  return "badge-neutral";
}

export function CouponsClient() {
  const { toast } = useToast();
  usePageTitle("Coupons");

  const [status, setStatus] = useState("all");
  const [searchInput, setSearchInput] = useSearchParamState("search");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 350);
  const [result, setResult] = useState<CouponListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [form, setForm] = useState<CouponFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<CouponListResponse>(
          `/admin/coupons${buildQuery({
            search: search || undefined,
            status,
            page,
            limit: 20,
          })}`,
        );
        setResult(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load coupons.");
      } finally {
        setLoading(false);
      }
    },
    [search, status, page],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [search, status]);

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

  function openEdit(coupon: Coupon) {
    setEditing(coupon);
    setForm({
      code: coupon.code,
      description: coupon.description ?? "",
      type: coupon.type,
      value: String(coupon.value),
      minOrder: String(coupon.min_order ?? 0),
      maxDiscount: coupon.max_discount === null || coupon.max_discount === undefined ? "" : String(coupon.max_discount),
      usageLimit: String(coupon.usage_limit ?? 0),
      status: coupon.status,
      expiresAt: coupon.expires_at ? formatInputDate(coupon.expires_at) : "",
    });
    setModalOpen(true);
  }

  function updateForm<K extends keyof CouponFormState>(key: K, value: CouponFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const code = form.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
      toast("Code must be 3–24 characters: letters, numbers, dash or underscore.", "error");
      return;
    }
    const value = Number(form.value);
    if (!Number.isFinite(value) || value <= 0) {
      toast("Discount value must be greater than zero.", "error");
      return;
    }
    if (form.type === "percentage" && value > 100) {
      toast("Percentage discount cannot exceed 100.", "error");
      return;
    }
    const minOrder = Number(form.minOrder || 0);
    if (!Number.isFinite(minOrder) || minOrder < 0) {
      toast("Minimum order must be zero or greater.", "error");
      return;
    }
    let maxDiscount: number | null = null;
    if (form.maxDiscount.trim() !== "") {
      maxDiscount = Number(form.maxDiscount);
      if (!Number.isFinite(maxDiscount) || maxDiscount <= 0) {
        toast("Max discount must be greater than zero or left empty.", "error");
        return;
      }
    }
    const usageLimit = Math.trunc(Number(form.usageLimit || 0));
    if (!Number.isFinite(usageLimit) || usageLimit < 0) {
      toast("Usage limit must be zero or greater.", "error");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        code,
        description: form.description.trim() || undefined,
        type: form.type,
        value,
        minOrder,
        maxDiscount,
        usageLimit,
        status: form.status,
        expiresAt: form.expiresAt ? new Date(`${form.expiresAt}T23:59:59`).toISOString() : null,
      };
      if (editing) {
        await apiFetch(`/admin/coupons/${editing.id}`, { method: "PATCH", json: payload });
        toast("Coupon updated.");
      } else {
        await apiFetch("/admin/coupons", { method: "POST", json: payload });
        toast("Coupon created.");
      }
      setModalOpen(false);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save coupon.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(coupon: Coupon) {
    setBusyId(coupon.id);
    try {
      const next = coupon.status === "active" ? "disabled" : "active";
      await apiFetch(`/admin/coupons/${coupon.id}`, { method: "PATCH", json: { status: next } });
      toast(next === "active" ? "Coupon activated." : "Coupon disabled.");
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to update coupon.", "error");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/admin/coupons/${deleteTarget.id}`, { method: "DELETE" });
      toast("Coupon deleted.");
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to delete coupon.", "error");
    } finally {
      setDeleting(false);
    }
  }

  const coupons = result?.data ?? [];
  const stats = result?.stats;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Coupons"
        subtitle="Create discount codes, control usage caps and schedule expiry dates."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
              <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
              Refresh
            </button>
            <button type="button" className="btn-primary" onClick={openCreate}>
              <Icon name="add" />
              New coupon
            </button>
          </>
        }
      />

      <section className="grid grid-cols-2 xl:grid-cols-4 gap-md">
        <StatCard label="Total coupons" value={stats ? formatNumber(stats.total) : "—"} icon="confirmation_number" accent="violet" loading={loading && !result} />
        <StatCard label="Active" value={stats ? formatNumber(stats.active) : "—"} icon="check_circle" accent="lime" loading={loading && !result} />
        <StatCard label="Expired / disabled" value={stats ? formatNumber(stats.expired + stats.disabled) : "—"} icon="schedule" accent="warning" loading={loading && !result} />
        <StatCard label="Redemptions" value={stats ? `${formatNumber(stats.used)} / ${formatNumber(stats.cap)}` : "—"} icon="bolt" accent="info" loading={loading && !result} />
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

      <div className="card card-pad">
        <div className="relative">
          <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none" />
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search coupon code or description…"
            className="input pl-9"
            aria-label="Search coupons"
          />
        </div>
      </div>

      {error && !result ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : (
        <div className="table-shell">
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Discount</th>
                  <th className="text-right">Min order</th>
                  <th>Usage</th>
                  <th>Expires</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {loading && !result ? (
                  <TableLoading cols={7} rows={5} />
                ) : coupons.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        icon="confirmation_number"
                        title="No coupons found"
                        description={search ? "Try a different search or filter." : "Create a coupon to start offering discounts."}
                        action={
                          <button type="button" className="btn-primary" onClick={openCreate}>
                            <Icon name="add" />
                            New coupon
                          </button>
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  coupons.map((coupon) => (
                    <tr key={coupon.id}>
                      <td>
                        <p className="font-mono text-mono-md text-primary-text">{coupon.code}</p>
                        {coupon.description ? (
                          <p className="font-body text-body-sm text-secondary-text truncate max-w-[220px]">{coupon.description}</p>
                        ) : null}
                      </td>
                      <td>
                        <p className="font-label text-label-md text-primary-text">
                          {coupon.type === "percentage" ? `${coupon.value}% off` : `${formatBDT(coupon.value)} off`}
                        </p>
                        {coupon.max_discount ? (
                          <p className="font-body text-body-sm text-secondary-text">Max {formatBDT(coupon.max_discount)}</p>
                        ) : (
                          <p className="font-body text-body-sm text-secondary-text">No max cap</p>
                        )}
                      </td>
                      <td className="text-right tabular-nums text-secondary-text">
                        {coupon.min_order > 0 ? formatBDT(coupon.min_order) : "—"}
                      </td>
                      <td className="tabular-nums">
                        {formatNumber(coupon.used_count)} / {coupon.usage_limit > 0 ? formatNumber(coupon.usage_limit) : "∞"}
                      </td>
                      <td className="whitespace-nowrap text-secondary-text">
                        {coupon.expires_at ? formatDateTime(coupon.expires_at) : "Never"}
                      </td>
                      <td>
                        <span className={cn("badge capitalize", effectiveBadge(coupon.effective_status))}>
                          {coupon.effective_status}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-xs">
                          <button type="button" className="btn-secondary btn-sm" onClick={() => openEdit(coupon)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => void toggleStatus(coupon)}
                            disabled={busyId === coupon.id}
                          >
                            {coupon.status === "active" ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            className="btn-icon w-8 h-8 hover:border-danger hover:text-danger"
                            onClick={() => setDeleteTarget(coupon)}
                            aria-label={`Delete ${coupon.code}`}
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
        title={editing ? "Edit coupon" : "New coupon"}
        description={editing ? `Update ${editing.code}` : "Create a discount code for checkout."}
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="coupon-form" className="btn-primary" disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Create coupon"}
            </button>
          </>
        }
      >
        <form id="coupon-form" className="flex flex-col gap-md" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="coupon-code">Code</label>
              <input
                id="coupon-code"
                className="input font-mono uppercase"
                value={form.code}
                onChange={(event) => updateForm("code", event.target.value.toUpperCase())}
                placeholder="EID2026"
                maxLength={24}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="coupon-status">Status</label>
              <select
                id="coupon-status"
                className="select"
                value={form.status}
                onChange={(event) => updateForm("status", event.target.value as CouponFormState["status"])}
              >
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="coupon-description">Description (optional)</label>
            <input
              id="coupon-description"
              className="input"
              value={form.description}
              onChange={(event) => updateForm("description", event.target.value)}
              maxLength={300}
              placeholder="Shown internally or at checkout"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-md">
            <div>
              <label className="field-label" htmlFor="coupon-type">Type</label>
              <select
                id="coupon-type"
                className="select"
                value={form.type}
                onChange={(event) => updateForm("type", event.target.value as CouponFormState["type"])}
              >
                <option value="percentage">Percentage</option>
                <option value="fixed">Fixed ৳</option>
              </select>
            </div>
            <div>
              <label className="field-label" htmlFor="coupon-value">{form.type === "percentage" ? "Percent (%)" : "Amount (৳)"}</label>
              <input
                id="coupon-value"
                type="number"
                min={0.01}
                step="0.01"
                className="input"
                value={form.value}
                onChange={(event) => updateForm("value", event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="coupon-min">Min order (৳)</label>
              <input
                id="coupon-min"
                type="number"
                min={0}
                step="0.01"
                className="input"
                value={form.minOrder}
                onChange={(event) => updateForm("minOrder", event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="coupon-max">Max discount (৳)</label>
              <input
                id="coupon-max"
                type="number"
                min={0.01}
                step="0.01"
                className="input"
                value={form.maxDiscount}
                onChange={(event) => updateForm("maxDiscount", event.target.value)}
                placeholder="Optional"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="coupon-limit">Usage limit (0 = unlimited)</label>
              <input
                id="coupon-limit"
                type="number"
                min={0}
                className="input"
                value={form.usageLimit}
                onChange={(event) => updateForm("usageLimit", event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="coupon-expiry">Expiry date (optional)</label>
              <input
                id="coupon-expiry"
                type="date"
                className="input"
                value={form.expiresAt}
                onChange={(event) => updateForm("expiresAt", event.target.value)}
              />
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete coupon?"
        message={`Coupon ${deleteTarget?.code ?? ""} will be permanently removed. Past orders keep their recorded discount.`}
        confirmLabel="Delete coupon"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
