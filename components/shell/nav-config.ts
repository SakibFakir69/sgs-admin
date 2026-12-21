import type { IconName } from "@/components/ui/Icon";
import type { NavCounts } from "@/lib/types";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: (counts: NavCounts) => number;
  exact?: boolean;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Workspace",
    items: [{ href: "/", label: "Overview", icon: "dashboard", exact: true }],
  },
  {
    label: "Operations",
    items: [
      { href: "/orders", label: "Orders", icon: "shopping_bag", badge: (c) => c.orders.attention },
      { href: "/games", label: "Games", icon: "sports_esports" },
      { href: "/packages", label: "Packages", icon: "diamond" },
      { href: "/payments", label: "Payments", icon: "payments", badge: (c) => c.orders.submitted },
      { href: "/customers", label: "Customers", icon: "group" },
      { href: "/support", label: "Support", icon: "support_agent", badge: (c) => c.support.open },
    ],
  },
  {
    label: "Pricing Management",
    items: [
      { href: "/pricing", label: "All Games Pricing", icon: "tune", exact: true },
      { href: "/pricing/supplier-catalog", label: "Supplier Catalog", icon: "inventory_2" },
      {
        href: "/pricing/supplier-account",
        label: "Supplier Account",
        icon: "account_balance_wallet",
      },
      { href: "/pricing/exchange-rates", label: "Exchange Rates", icon: "monitoring" },
      { href: "/pricing/history", label: "Pricing History", icon: "history" },
    ],
  },
  {
    label: "Growth",
    items: [
      { href: "/coupons", label: "Coupons", icon: "confirmation_number" },
      { href: "/banners", label: "Banners", icon: "image" },
      { href: "/notifications", label: "Notifications", icon: "notifications", badge: (c) => c.notifications.pending },
      { href: "/reports", label: "Reports", icon: "analytics" },
    ],
  },
  {
    label: "Finance",
    items: [
      { href: "/finance/purchases", label: "Purchases", icon: "add_shopping_cart" },
      { href: "/finance/supplier-balance", label: "Supplier Spend", icon: "account_balance" },
      { href: "/finance/expenses", label: "Expenses", icon: "receipt_long" },
      { href: "/finance/investments", label: "Investments", icon: "savings" },
      { href: "/finance/profit-loss", label: "Profit & Loss", icon: "monitoring" },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/admin-users", label: "Admin Users", icon: "admin_panel_settings" },
      { href: "/activity-logs", label: "Activity Logs", icon: "history" },
      { href: "/settings", label: "Settings", icon: "settings" },
    ],
  },
];
