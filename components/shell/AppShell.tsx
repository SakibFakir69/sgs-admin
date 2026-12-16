"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BrandMark, Icon, type IconName } from "@/components/ui/Icon";
import { ToastProvider } from "@/components/ui/Toast";
import { apiFetch, buildQuery, useDebouncedValue } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";
import type { AdminProfile, NavCounts, SearchResponse } from "@/lib/types";
import { cn, initials, roleLabel } from "@/lib/utils";

import { NAV_SECTIONS } from "./nav-config";

interface AdminContextValue {
  profile: AdminProfile;
  navCounts: NavCounts | null;
  refreshNav: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used inside AppShell");
  return ctx;
}

const EMPTY_NAV: NavCounts = {
  orders: { pending: 0, submitted: 0, confirmed: 0, attention: 0 },
  support: { open: 0 },
  coupons: { active: 0 },
  notifications: { pending: 0 },
};

export function AppShell({ profile, children }: { profile: AdminProfile; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [navCounts, setNavCounts] = useState<NavCounts>(EMPTY_NAV);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResponse | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const debouncedSearch = useDebouncedValue(search.trim(), 250);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const refreshNav = useCallback(() => {
    apiFetch<NavCounts>("/admin/nav")
      .then((counts) => setNavCounts(counts))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refreshNav();
    const timer = setInterval(refreshNav, 60_000);
    return () => clearInterval(timer);
  }, [refreshNav]);

  useEffect(() => {
    setSidebarOpen(false);
    setNotifOpen(false);
    setUserMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("sgs-admin-sidebar") === "collapsed");
    } catch {
      // ignore storage errors
    }
  }, []);

  function toggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("sgs-admin-sidebar", next ? "collapsed" : "expanded");
      } catch {
        // ignore
      }
      return next;
    });
  }

  useEffect(() => {
    if (!debouncedSearch) {
      setSearchResults(null);
      setSearchLoading(false);
      return;
    }
    let cancelled = false;
    setSearchLoading(true);
    apiFetch<SearchResponse>(`/admin/search${buildQuery({ q: debouncedSearch })}`)
      .then((result) => {
        if (!cancelled) setSearchResults(result);
      })
      .catch(() => {
        if (!cancelled) setSearchResults(null);
      })
      .finally(() => {
        if (!cancelled) setSearchLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedSearch]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (userMenuRef.current && !userMenuRef.current.contains(target)) setUserMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  async function handleSignOut() {
    try {
      await createClient().auth.signOut();
    } catch {
      // ignore
    }
    window.location.assign("/login");
  }

  const displayName = profile.name?.trim() || profile.email.split("@")[0];
  const searchGroups = useMemo(() => {
    if (!searchResults) return [];
    const labels: Array<[keyof SearchResponse["groups"], string, IconName]> = [
      ["orders", "Orders", "shopping_bag"],
      ["customers", "Customers", "group"],
      ["games", "Games", "sports_esports"],
      ["packages", "Packages", "diamond"],
      ["coupons", "Coupons", "confirmation_number"],
      ["support", "Support tickets", "support_agent"],
      ["banners", "Banners", "image"],
    ];
    return labels
      .map(([key, label, icon]) => ({ key, label, icon, items: searchResults.groups[key] ?? [] }))
      .filter((group) => group.items.length > 0);
  }, [searchResults]);

  const searchHasResults = searchGroups.length > 0;

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    if (href === "/finance/pins") return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarWidthClass = collapsed ? "lg:w-[76px]" : "lg:w-64";

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className={cn("flex items-center gap-sm px-md h-16 border-b border-border shrink-0", collapsed && "lg:justify-center lg:px-sm")}>
        <BrandMark size={34} />
        <div className={cn("min-w-0", collapsed && "lg:hidden")}>
          <p className="font-title text-title-md text-primary-text truncate">Seven Game Shop</p>
          <p className="font-label text-label-sm text-secondary-text">Admin Console</p>
        </div>
        <button
          type="button"
          className="ml-auto hidden lg:inline-flex btn-icon"
          onClick={toggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <Icon name={collapsed ? "dock_to_right" : "dock_to_left"} />
        </button>
        <button
          type="button"
          className="ml-auto lg:hidden btn-icon"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close menu"
        >
          <Icon name="close" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-sm py-md flex flex-col gap-lg" aria-label="Main navigation">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className={cn("eyebrow px-sm mb-xs", collapsed && "lg:hidden")}>{section.label}</p>
            <ul className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const active = isActive(item.href, item.exact);
                const badge = item.badge ? item.badge(navCounts) : 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={cn(active ? "nav-link-active" : "nav-link", collapsed && "lg:justify-center lg:px-2")}
                      title={collapsed ? item.label : undefined}
                    >
                      <span className="flex items-center gap-sm min-w-0">
                        <Icon name={item.icon} className="text-title-md shrink-0" />
                        <span className={cn("truncate", collapsed && "lg:hidden")}>{item.label}</span>
                      </span>
                      {badge > 0 ? (
                        <span
                          className={cn(
                            "min-w-5 h-5 px-1.5 rounded-full flex items-center justify-center font-label text-label-sm tabular-nums",
                            active ? "bg-acid-lime text-on-acid-lime" : "bg-violet-container text-on-violet-container border border-voltage-violet/50",
                            collapsed && "lg:hidden",
                          )}
                        >
                          {badge > 99 ? "99+" : badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("border-t border-border p-md shrink-0", collapsed && "lg:p-sm")}>
        <div className={cn("rounded border border-border bg-midnight-ink p-sm flex items-center gap-sm", collapsed && "lg:justify-center")}>
          <Icon name="shield" className="text-acid-lime shrink-0" />
          <div className={cn("min-w-0", collapsed && "lg:hidden")}>
            <p className="font-label text-label-md text-primary-text truncate">{roleLabel(profile.role)}</p>
            <p className="font-body text-body-sm text-secondary-text truncate">{profile.email}</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <AdminContext.Provider value={{ profile, navCounts, refreshNav }}>
      <ToastProvider>
        <div className="min-h-screen bg-midnight-ink">
          {/* Desktop sidebar */}
          <aside
            className={cn(
              "hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col bg-surface border-r border-border transition-[width] duration-200",
              sidebarWidthClass,
            )}
          >
            {sidebarContent}
          </aside>

          {/* Mobile drawer */}
          {sidebarOpen ? (
            <div className="fixed inset-0 z-50 lg:hidden">
              <div
                className="absolute inset-0 bg-midnight-ink/80 backdrop-blur-[2px]"
                onClick={() => setSidebarOpen(false)}
                aria-hidden="true"
              />
              <aside className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] bg-surface border-r border-border shadow-2xl animate-slide-in-right">
                {sidebarContent}
              </aside>
            </div>
          ) : null}

          <div className={cn("flex min-h-screen flex-col transition-[padding] duration-200", collapsed ? "lg:pl-[76px]" : "lg:pl-64")}>
            <header className="sticky top-0 z-30 h-16 border-b border-border bg-midnight-ink/85 backdrop-blur-md">
              <div className="h-full px-md lg:px-lg flex items-center gap-sm">
                <button
                  type="button"
                  className="lg:hidden btn-icon"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open menu"
                >
                  <Icon name="menu" />
                </button>

                <div ref={searchRef} className="relative flex-1 max-w-[576px]">
                  <Icon
                    name="search"
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary-text pointer-events-none"
                  />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setSearchOpen(true);
                    }}
                    onFocus={() => setSearchOpen(true)}
                    placeholder="Search orders, customers, games, coupons…"
                    className="input pl-9 pr-14 h-9 py-1.5"
                    aria-label="Global search"
                  />
                  <kbd className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 items-center gap-0.5 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted-text">
                    Ctrl K
                  </kbd>

                  {searchOpen && search.trim() ? (
                    <div className="absolute left-0 right-0 mt-2 rounded-md border border-border bg-elevated-surface shadow-2xl overflow-hidden animate-slide-up z-50">
                      {searchLoading && !searchResults ? (
                        <div className="p-md flex flex-col gap-sm">
                          <div className="skeleton h-4 w-1/2" />
                          <div className="skeleton h-4 w-2/3" />
                        </div>
                      ) : searchHasResults ? (
                        <div className="max-h-[70vh] overflow-y-auto p-xs">
                          {searchGroups.map((group) => (
                            <div key={group.key} className="py-xs">
                              <p className="eyebrow px-sm py-xs">{group.label}</p>
                              {group.items.map((item) => (
                                <button
                                  key={`${group.key}-${item.id}`}
                                  type="button"
                                  className="w-full text-left flex items-center gap-sm px-sm py-xs rounded hover:bg-surface transition-colors cursor-pointer"
                                  onClick={() => {
                                    setSearchOpen(false);
                                    setSearch("");
                                    router.push(item.href);
                                  }}
                                >
                                  <span className="w-7 h-7 rounded bg-surface border border-border flex items-center justify-center text-secondary-text shrink-0">
                                    <Icon name={group.icon} />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block font-label text-label-md text-primary-text truncate">{item.title}</span>
                                    {item.subtitle ? (
                                      <span className="block font-body text-body-sm text-secondary-text truncate">{item.subtitle}</span>
                                    ) : null}
                                  </span>
                                  {item.meta ? (
                                    <span className="font-body text-body-sm text-muted-text shrink-0 hidden sm:block">{item.meta}</span>
                                  ) : null}
                                </button>
                              ))}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-md text-center font-body text-body-sm text-secondary-text">
                          {searchLoading ? "Searching…" : `No results for “${search.trim()}”`}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>

                <div className="ml-auto flex items-center gap-sm">
                  <button
                    type="button"
                    className="btn-secondary hidden md:inline-flex h-9"
                    onClick={() => {
                      refreshNav();
                      window.dispatchEvent(new CustomEvent("sgs:refresh"));
                    }}
                    title="Refresh page data"
                  >
                    <Icon name="refresh" />
                    <span className="hidden xl:inline">Refresh</span>
                  </button>

                  <div ref={notifRef} className="relative">
                    <button
                      type="button"
                      className="btn-icon relative"
                      onClick={() => setNotifOpen((value) => !value)}
                      aria-label="Action inbox"
                      aria-expanded={notifOpen}
                    >
                      <Icon name="notifications" />
                      {navCounts.orders.attention + navCounts.support.open > 0 ? (
                        <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-acid-lime text-on-acid-lime font-label text-[10px] flex items-center justify-center">
                          {navCounts.orders.attention + navCounts.support.open > 99
                            ? "99+"
                            : navCounts.orders.attention + navCounts.support.open}
                        </span>
                      ) : null}
                    </button>
                    {notifOpen ? (
                      <div className="absolute right-0 mt-2 w-80 max-w-[85vw] rounded-md border border-border bg-elevated-surface shadow-2xl overflow-hidden animate-slide-up z-50">
                        <div className="px-md py-sm border-b border-border flex items-center justify-between">
                          <p className="font-title text-title-md text-primary-text">Needs attention</p>
                          <button type="button" className="btn-ghost btn-sm" onClick={refreshNav}>
                            <Icon name="refresh" />
                          </button>
                        </div>
                        <ul className="divide-y divide-border">
                          {[
                            { label: "Pending orders", count: navCounts.orders.pending, href: "/orders?status=pending", icon: "pending_actions" as IconName, tone: "text-warning" },
                            { label: "Payments to verify", count: navCounts.orders.submitted, href: "/orders?status=submitted", icon: "payments" as IconName, tone: "text-warning" },
                            { label: "Ready to deliver", count: navCounts.orders.confirmed, href: "/orders?status=confirmed", icon: "local_shipping" as IconName, tone: "text-info" },
                            { label: "Open support tickets", count: navCounts.support.open, href: "/support?status=open", icon: "support_agent" as IconName, tone: "text-voltage-violet" },
                            { label: "Draft / scheduled notices", count: navCounts.notifications.pending, href: "/notifications", icon: "campaign" as IconName, tone: "text-acid-lime" },
                          ].map((item) => (
                            <li key={item.label}>
                              <Link
                                href={item.href}
                                className="flex items-center justify-between gap-sm px-md py-sm hover:bg-surface transition-colors"
                                onClick={() => setNotifOpen(false)}
                              >
                                <span className="flex items-center gap-sm min-w-0">
                                  <Icon name={item.icon} className={cn("text-title-md", item.tone)} />
                                  <span className="font-body text-body-sm text-primary-text truncate">{item.label}</span>
                                </span>
                                <span className="font-label text-label-md tabular-nums text-secondary-text">{item.count}</span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>

                  <div ref={userMenuRef} className="relative">
                    <button
                      type="button"
                      className="flex items-center gap-sm rounded border border-border bg-surface pl-1 pr-2 py-1 hover:border-voltage-violet transition-colors cursor-pointer"
                      onClick={() => setUserMenuOpen((value) => !value)}
                      aria-label="Account menu"
                      aria-expanded={userMenuOpen}
                    >
                      <span className="w-7 h-7 rounded bg-violet-container border border-voltage-violet text-on-violet-container font-label text-label-md flex items-center justify-center shrink-0">
                        {initials(displayName) || "A"}
                      </span>
                      <span className="hidden md:block text-left min-w-0">
                        <span className="block font-label text-label-md text-primary-text truncate max-w-[140px]">{displayName}</span>
                        <span className="block font-label text-[10px] uppercase tracking-wide text-secondary-text">{roleLabel(profile.role)}</span>
                      </span>
                      <Icon name="keyboard_arrow_down" className="text-secondary-text hidden md:block" />
                    </button>

                    {userMenuOpen ? (
                      <div className="absolute right-0 mt-2 w-64 rounded-md border border-border bg-elevated-surface shadow-2xl overflow-hidden animate-slide-up z-50">
                        <div className="p-md border-b border-border">
                          <p className="font-title text-title-md text-primary-text truncate">{displayName}</p>
                          <p className="font-body text-body-sm text-secondary-text truncate">{profile.email}</p>
                          <span className="badge-violet mt-sm">{roleLabel(profile.role)}</span>
                        </div>
                        <div className="p-xs">
                          <Link
                            href="/settings"
                            className="nav-link"
                            onClick={() => setUserMenuOpen(false)}
                          >
                            <span className="flex items-center gap-sm">
                              <Icon name="settings" />
                              Settings
                            </span>
                          </Link>
                          <Link
                            href="/activity-logs"
                            className="nav-link"
                            onClick={() => setUserMenuOpen(false)}
                          >
                            <span className="flex items-center gap-sm">
                              <Icon name="history" />
                              Activity logs
                            </span>
                          </Link>
                          <button
                            type="button"
                            className="nav-link w-full text-danger hover:text-danger"
                            onClick={handleSignOut}
                          >
                            <span className="flex items-center gap-sm">
                              <Icon name="logout" />
                              Sign out
                            </span>
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </header>

            <main className="flex-1 px-md lg:px-lg py-lg lg:py-xl">
              <div className="mx-auto w-full max-w-[1440px] flex flex-col gap-lg lg:gap-xl">{children}</div>
            </main>
          </div>
        </div>
      </ToastProvider>
    </AdminContext.Provider>
  );
}
