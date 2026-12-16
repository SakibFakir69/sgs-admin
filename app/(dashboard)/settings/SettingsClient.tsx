"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { useAdmin } from "@/components/shell/AppShell";
import { Icon } from "@/components/ui/Icon";
import {
  ErrorState,
  LoadingCard,
  PageHeader,
} from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, usePageTitle } from "@/lib/api";
import type { AdminSettings, AdminSettingsUpdatePayload } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

interface SettingsFormState {
  siteName: string;
  supportEmail: string;
  supportPhone: string;
  currency: string;
  timezone: string;
  orderPrefix: string;
  lowStockThreshold: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  emailNotifications: boolean;
  pushNotifications: boolean;
  announcement: string;
}

function toForm(settings: AdminSettings): SettingsFormState {
  return {
    siteName: settings.site_name ?? "",
    supportEmail: settings.support_email ?? "",
    supportPhone: settings.support_phone ?? "",
    currency: settings.currency ?? "BDT",
    timezone: settings.timezone ?? "Asia/Dhaka",
    orderPrefix: settings.order_prefix ?? "SGS",
    lowStockThreshold: String(settings.low_stock_threshold ?? 5),
    maintenanceMode: Boolean(settings.maintenance_mode),
    maintenanceMessage: settings.maintenance_message ?? "",
    emailNotifications: Boolean(settings.email_notifications),
    pushNotifications: Boolean(settings.push_notifications),
    announcement: settings.announcement ?? "",
  };
}

export function SettingsClient() {
  const { toast } = useToast();
  const { profile } = useAdmin();
  usePageTitle("Settings");
  const canEdit = profile.role === "super_admin";

  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [form, setForm] = useState<SettingsFormState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<AdminSettings>("/admin/settings");
      setSettings(data);
      setForm(toForm(data));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load settings.");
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

  function update<K extends keyof SettingsFormState>(key: K, value: SettingsFormState[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!form || !canEdit) return;
    if (form.siteName.trim().length < 2) {
      toast("Site name must be at least 2 characters.", "error");
      return;
    }
    if (form.supportEmail.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.supportEmail.trim())) {
      toast("Support email must be a valid email address.", "error");
      return;
    }
    if (!/^[A-Za-z]{3,5}$/.test(form.currency.trim())) {
      toast("Currency must be 3–5 letters (e.g. BDT).", "error");
      return;
    }
    if (!/^[A-Za-z0-9]{2,10}$/.test(form.orderPrefix.trim())) {
      toast("Order prefix must be 2–10 letters or numbers.", "error");
      return;
    }
    const threshold = Math.trunc(Number(form.lowStockThreshold));
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100000) {
      toast("Low stock threshold must be between 0 and 100000.", "error");
      return;
    }

    const payload: AdminSettingsUpdatePayload = {
      siteName: form.siteName.trim(),
      supportEmail: form.supportEmail.trim() || null,
      supportPhone: form.supportPhone.trim() || null,
      currency: form.currency.trim().toUpperCase(),
      timezone: form.timezone.trim() || "Asia/Dhaka",
      orderPrefix: form.orderPrefix.trim().toUpperCase(),
      lowStockThreshold: threshold,
      maintenanceMode: form.maintenanceMode,
      maintenanceMessage: form.maintenanceMessage.trim() || null,
      emailNotifications: form.emailNotifications,
      pushNotifications: form.pushNotifications,
      announcement: form.announcement.trim() || null,
    };

    setSaving(true);
    try {
      const data = await apiFetch<AdminSettings>("/admin/settings", { method: "PATCH", json: payload });
      setSettings(data);
      setForm(toForm(data));
      toast("Settings saved.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Unable to save settings.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading && !form) return <LoadingCard rows={8} />;
  if (error && !form) return <ErrorState message={error} onRetry={() => void load()} />;
  if (!form) return null;

  return (
    <div className="flex flex-col gap-lg lg:gap-xl">
      <PageHeader
        title="Settings"
        subtitle="Storefront identity, order numbering, stock thresholds and notification defaults."
        actions={
          <button type="button" className="btn-secondary" onClick={() => void load(true)} disabled={loading}>
            <Icon name="refresh" className={loading ? "animate-spin" : undefined} />
            Refresh
          </button>
        }
      />

      {!canEdit ? (
        <div className="rounded border border-info/30 bg-info-container p-sm flex items-start gap-sm">
          <Icon name="lock" className="text-on-info-container shrink-0" />
          <p className="font-body text-body-sm text-on-info-container">
            Settings are read-only for admins. A super admin can change these values.
          </p>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="flex flex-col gap-md">
        <section className="card card-pad flex flex-col gap-md">
          <div>
            <h2 className="section-title">Storefront identity</h2>
            <p className="section-subtitle">Shown in emails, receipts and the customer storefront.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="settings-site-name">Site name</label>
              <input
                id="settings-site-name"
                className="input"
                value={form.siteName}
                onChange={(event) => update("siteName", event.target.value)}
                maxLength={100}
                disabled={!canEdit}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="settings-order-prefix">Order prefix</label>
              <input
                id="settings-order-prefix"
                className="input font-mono uppercase"
                value={form.orderPrefix}
                onChange={(event) => update("orderPrefix", event.target.value.toUpperCase())}
                maxLength={10}
                disabled={!canEdit}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="settings-support-email">Support email</label>
              <input
                id="settings-support-email"
                type="email"
                className="input"
                value={form.supportEmail}
                onChange={(event) => update("supportEmail", event.target.value)}
                maxLength={160}
                disabled={!canEdit}
                placeholder="support@sevengameshop.com"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="settings-support-phone">Support phone</label>
              <input
                id="settings-support-phone"
                className="input"
                value={form.supportPhone}
                onChange={(event) => update("supportPhone", event.target.value)}
                maxLength={40}
                disabled={!canEdit}
                placeholder="+880…"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="settings-currency">Currency</label>
              <input
                id="settings-currency"
                className="input uppercase"
                value={form.currency}
                onChange={(event) => update("currency", event.target.value.toUpperCase())}
                maxLength={5}
                disabled={!canEdit}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="settings-timezone">Timezone</label>
              <input
                id="settings-timezone"
                className="input"
                value={form.timezone}
                onChange={(event) => update("timezone", event.target.value)}
                maxLength={60}
                disabled={!canEdit}
                placeholder="Asia/Dhaka"
              />
            </div>
          </div>
        </section>

        <section className="card card-pad flex flex-col gap-md">
          <div>
            <h2 className="section-title">Operations</h2>
            <p className="section-subtitle">Stock alerts and maintenance mode for the storefront.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <div>
              <label className="field-label" htmlFor="settings-low-stock">Low stock threshold</label>
              <input
                id="settings-low-stock"
                type="number"
                min={0}
                max={100000}
                className="input"
                value={form.lowStockThreshold}
                onChange={(event) => update("lowStockThreshold", event.target.value)}
                disabled={!canEdit}
              />
              <p className="mt-xs font-body text-body-sm text-secondary-text">
                Warn when available PIN stock falls below this number.
              </p>
            </div>
            <div className="flex flex-col justify-center gap-sm rounded border border-border bg-midnight-ink p-md">
              <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.maintenanceMode}
                  onChange={(event) => update("maintenanceMode", event.target.checked)}
                  className="accent-voltage-violet"
                  disabled={!canEdit}
                />
                Maintenance mode
              </label>
              <p className="font-body text-body-sm text-secondary-text">
                When enabled, the storefront shows the maintenance message instead of checkout.
              </p>
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="settings-maintenance-message">Maintenance message</label>
            <textarea
              id="settings-maintenance-message"
              className="textarea"
              value={form.maintenanceMessage}
              onChange={(event) => update("maintenanceMessage", event.target.value)}
              maxLength={1000}
              disabled={!canEdit}
              placeholder="We'll be back shortly. Thanks for your patience!"
            />
          </div>
        </section>

        <section className="card card-pad flex flex-col gap-md">
          <div>
            <h2 className="section-title">Notifications &amp; announcement</h2>
            <p className="section-subtitle">Defaults for outbound messages and the storefront banner notice.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
            <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer rounded border border-border bg-midnight-ink p-md">
              <input
                type="checkbox"
                checked={form.emailNotifications}
                onChange={(event) => update("emailNotifications", event.target.checked)}
                className="accent-voltage-violet"
                disabled={!canEdit}
              />
              Email notifications enabled
            </label>
            <label className="flex items-center gap-sm font-body text-body-sm text-primary-text cursor-pointer rounded border border-border bg-midnight-ink p-md">
              <input
                type="checkbox"
                checked={form.pushNotifications}
                onChange={(event) => update("pushNotifications", event.target.checked)}
                className="accent-voltage-violet"
                disabled={!canEdit}
              />
              Push notifications enabled
            </label>
          </div>
          <div>
            <label className="field-label" htmlFor="settings-announcement">Announcement</label>
            <textarea
              id="settings-announcement"
              className="textarea"
              value={form.announcement}
              onChange={(event) => update("announcement", event.target.value)}
              maxLength={500}
              disabled={!canEdit}
              placeholder="Optional storefront announcement…"
            />
          </div>
        </section>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-sm">
          <p className="font-body text-body-sm text-secondary-text">
            {settings?.updated_at ? `Last updated ${formatDateTime(settings.updated_at)}` : "Not saved yet."}
          </p>
          {canEdit ? (
            <button type="submit" className="btn-primary" disabled={saving}>
              <Icon name="check" />
              {saving ? "Saving…" : "Save settings"}
            </button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
