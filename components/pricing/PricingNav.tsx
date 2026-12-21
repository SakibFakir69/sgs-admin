"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { Icon, type IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/utils";

const TABS: Array<{ href: string; label: string; icon: IconName; exact?: boolean }> = [
  { href: "/pricing", label: "All Games Pricing", icon: "tune", exact: true },
  { href: "/pricing/supplier-catalog", label: "Supplier Catalog", icon: "inventory_2" },
  { href: "/pricing/supplier-account", label: "Supplier Account", icon: "account_balance_wallet" },
  { href: "/pricing/exchange-rates", label: "Exchange Rates", icon: "monitoring" },
  { href: "/pricing/history", label: "Pricing History", icon: "history" },
];

export function PricingNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Pricing management sections"
      className="card card-pad flex flex-wrap items-center gap-xs"
    >
      {TABS.map((tab) => {
        const active = tab.exact ? pathname === tab.href : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "inline-flex items-center gap-xs px-md py-sm rounded font-label text-label-md whitespace-nowrap transition-colors",
              active
                ? "bg-voltage-violet/20 text-voltage-violet border border-voltage-violet/50"
                : "text-secondary-text hover:text-primary-text hover:bg-elevated-surface border border-transparent",
            )}
            aria-current={active ? "page" : undefined}
          >
            <Icon name={tab.icon} />
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
