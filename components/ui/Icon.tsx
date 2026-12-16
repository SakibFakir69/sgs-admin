import type { SVGProps } from "react";

export type IconName =
  | "dashboard" | "shopping_bag" | "sports_esports" | "diamond" | "payments" | "group"
  | "support_agent" | "confirmation_number" | "image" | "notifications" | "analytics"
  | "account_balance" | "inventory_2" | "account_balance_wallet" | "receipt_long" | "savings"
  | "monitoring" | "admin_panel_settings" | "history" | "settings" | "dock_to_right"
  | "dock_to_left" | "close" | "menu" | "search" | "dark_mode" | "keyboard_arrow_down"
  | "expand_less" | "expand_more" | "bolt" | "fact_check" | "send" | "trending_up"
  | "trending_down" | "pending_actions" | "download" | "content_copy" | "verified"
  | "add_shopping_cart" | "campaign" | "check_circle" | "person_add" | "logout" | "lock"
  | "visibility" | "visibility_off" | "edit" | "delete" | "add" | "filter_list" | "refresh"
  | "more_horiz" | "chevron_right" | "arrow_back" | "warning" | "error" | "info" | "mail"
  | "phone" | "calendar_today" | "print" | "open_in_new" | "chat" | "credit_card"
  | "local_shipping" | "check" | "cancel" | "schedule" | "person" | "store" | "shield"
  | "upload" | "arrow_upward" | "arrow_downward" | "tune" | "wallet" | "star" | "inbox";

const paths: Record<IconName, React.ReactNode> = {
  dashboard: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  shopping_bag: <><path d="M6 7h12l1 13H5L6 7Z" /><path d="M9 7a3 3 0 0 1 6 0" /></>,
  sports_esports: <><rect x="2" y="7" width="20" height="11" rx="4" /><path d="M7 10v5M4.5 12.5h5M15.5 11.5h.01M18 14h.01" /></>,
  diamond: <><path d="M6 3h12l3 6-9 12L3 9l3-6Z" /><path d="M3 9h18M9 3l3 18 3-18" /></>,
  payments: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></>,
  group: <><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M16 5.5a3 3 0 0 1 0 5.8M17 14.5a5.5 5.5 0 0 1 4 5.5" /></>,
  support_agent: <><path d="M4 13v-1a8 8 0 0 1 16 0v1" /><rect x="2.5" y="12.5" width="4" height="6" rx="1.2" /><rect x="17.5" y="12.5" width="4" height="6" rx="1.2" /><path d="M19.5 18.5a3 3 0 0 1-3 2.5H13" /></>,
  confirmation_number: <><path d="M3 7a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-3a2 2 0 0 0 0-4V7Z" /><path d="M14 6v2M14 11v2M14 16v2" /></>,
  image: <><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
  notifications: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z" /><path d="M10 21h4" /></>,
  analytics: <><path d="M3 3v18h18" /><path d="m7 15 4-4 3 3 5-6" /></>,
  account_balance: <><path d="m3 9 9-6 9 6M4 10h16M5 10v8M9 10v8M15 10v8M19 10v8M3 21h18M2 18h20" /></>,
  inventory_2: <><path d="M3 7 12 3l9 4v10l-9 4-9-4V7Z" /><path d="m3 7 9 4 9-4M12 11v10M7.5 5 16.5 9" /></>,
  account_balance_wallet: <><path d="M3 7a2 2 0 0 1 2-2h14v4" /><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M16 13h3" /></>,
  receipt_long: <><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z" /><path d="M9 8h6M9 12h6M9 16h4" /></>,
  savings: <><path d="M5 10a7 7 0 0 1 14 0v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-6Z" /><path d="M9 4h6M12 8v5M9.5 10.5h5" /></>,
  monitoring: <><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 17v4M6 12l3-3 3 3 4-5" /></>,
  admin_panel_settings: <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" /><circle cx="12" cy="11" r="2.5" /><path d="M8 17a4 4 0 0 1 8 0" /></>,
  history: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>,
  dock_to_right: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M15 4v16M18 9l-2 3 2 3" /></>,
  dock_to_left: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M6 9l2 3-2 3" /></>,
  close: <path d="M18 6 6 18M6 6l12 12" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  dark_mode: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />,
  keyboard_arrow_down: <path d="m6 9 6 6 6-6" />,
  expand_less: <path d="m6 15 6-6 6 6" />,
  expand_more: <path d="m6 9 6 6 6-6" />,
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />,
  fact_check: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="m7 12 2 2 4-4M7 8h3M14 8h3M14 16h3" /></>,
  send: <><path d="m22 2-7 20-4-9-9-4 20-7Z" /><path d="M22 2 11 13" /></>,
  trending_up: <><path d="m3 17 6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
  trending_down: <><path d="m3 7 6 6 4-4 8 8" /><path d="M15 17h6v-6" /></>,
  pending_actions: <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 10h8M8 14h5M18 2v4" /></>,
  download: <><path d="M12 3v12M7 10l5 5 5-5M4 21h16" /></>,
  content_copy: <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
  verified: <><path d="m12 2 2.4 2.1 3.2-.2.8 3.1 2.8 1.7-1.4 2.9 1.4 2.9-2.8 1.7-.8 3.1-3.2-.2L12 22l-2.4-2.1-3.2.2-.8-3.1L2.8 15l1.4-2.9L2.8 9.2l2.8-1.7.8-3.1 3.2.2L12 2Z" /><path d="m8.5 12 2.2 2.2 4.8-4.8" /></>,
  add_shopping_cart: <><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /><path d="M2 3h3l2.4 12.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 2-1.6L22 7H6" /><path d="M13 5v6M10 8h6" /></>,
  campaign: <><path d="m3 11 18-6v14L3 13v-2Z" /><path d="M11.6 16.8a3 3 0 0 1-5.8-1.1" /></>,
  check_circle: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
  person_add: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6" /></>,
  logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  visibility: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  visibility_off: <><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 4.2A10.7 10.7 0 0 1 12 4c6.4 0 10 8 10 8a17 17 0 0 1-3 4.3M6.6 6.6A17.6 17.6 0 0 0 2 12s3.6 8 10 8a10 10 0 0 0 4.2-.9" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4L16.5 3.5Z" /></>,
  delete: <><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" /></>,
  add: <path d="M12 5v14M5 12h14" />,
  filter_list: <path d="M3 5h18l-7 8v6l-4-2v-4L3 5Z" />,
  refresh: <><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16M3 12a9 9 0 0 1 15.5-6.3L21 8" /><path d="M21 3v5h-5M3 21v-5h5" /></>,
  more_horiz: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  chevron_right: <path d="m9 6 6 6-6 6" />,
  arrow_back: <path d="M19 12H5M11 18l-6-6 6-6" />,
  warning: <><path d="M10.3 3.7 2.4 17.3A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.7L13.7 3.7a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>,
  error: <><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>,
  mail: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>,
  phone: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.6a2 2 0 0 1-.5 2.1L8 9.6a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.5c.8.3 1.7.5 2.6.6a2 2 0 0 1 1.7 2Z" />,
  calendar_today: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  print: <><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" rx="1" /></>,
  open_in_new: <><path d="M14 3h7v7M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5" /></>,
  chat: <path d="M21 12a8 8 0 0 1-8 8H4l2-4a8 8 0 1 1 15-4Z" />,
  credit_card: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20M6 15h4" /></>,
  local_shipping: <><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7V9Z" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></>,
  check: <path d="m5 12 4 4L19 6" />,
  cancel: <><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></>,
  schedule: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  person: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  store: <><path d="M3 9 4.5 4h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6" /></>,
  shield: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" />,
  upload: <><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></>,
  arrow_upward: <path d="M12 20V4M6 10l6-6 6 6" />,
  arrow_downward: <path d="M12 4v16M6 14l6 6 6-6" />,
  tune: <><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>,
  wallet: <><path d="M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5" /><path d="M16 13h2" /></>,
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
  inbox: <><path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.5 5h13l3.5 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6l3.5-7Z" /></>,
};

interface IconProps extends Omit<SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  size?: number | string;
}

export function Icon({ name, size = "1em", className, ...rest }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}

export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <div
      className="rounded bg-violet-container border border-voltage-violet flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 2L20 7V17L12 22L4 17V7L12 2Z" stroke="#B4F461" strokeWidth="2" strokeLinejoin="round" />
        <path d="M9 8H15L11 16" stroke="#F8F8FC" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
