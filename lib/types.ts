export type AdminRole = "super_admin" | "admin";

export interface AdminProfile {
  id: string;
  email: string;
  name: string | null;
  role: AdminRole;
  status: string;
  avatar_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface Game {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  is_active: boolean;
  /** Storefront visibility; a game is live only when active AND published. */
  is_published?: boolean;
  display_order: number;
  requires_uid: boolean;
  requires_server_id: boolean;
  /** Subscriptions: activated on the customer's account (email + password). */
  requires_account?: boolean;
  supplier_game_slug?: string | null;
  /** Present when the API includes package counts. */
  /** Packages the shop may sell (BD, global or an allowed region). */
  package_count?: number;
  /** Of those, switched on. */
  active_package_count?: number;
  /** Of those, buyable by customers right now. */
  live_package_count?: number;
  packages_count?: number;
  created_at: string;
  updated_at?: string;
}

export interface Package {
  id: string;
  game_id: string;
  name: string;
  description: string | null;
  price: number | null;
  /** Supplier price in USD (RechargeGames packages). */
  supplier_price?: number | null;
  selling_price: number;
  currency?: string;
  region: string | null;
  package_identifier: string | null;
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at?: string;
  games?: { id: string; name: string; slug?: string } | null;
  supplier_product_key?: string | null;
  supplier_available?: boolean;
  pricing_mode?: "AUTO" | "MANUAL" | null;
}

/** `GET /admin/packages/by-game`: Bangladesh and global packages per game. */
export interface PackagesByGameResponse {
  data: Array<{
    game: {
      id: string;
      name: string;
      slug: string;
      image_url: string | null;
      is_active: boolean;
      is_published?: boolean;
    };
    packages: Package[];
  }>;
  totals: { games: number; packages: number; hiddenForeign: number };
}

export interface Order {
  id: string;
  order_number: string;
  user_id: string;
  status: string;
  product_name: string;
  player_id: string | null;
  quantity?: number;
  amount: number;
  cost_price?: number | null;
  currency?: string;
  payment_method: string | null;
  payment_id: string | null;
  sender_number: string | null;
  game_id: string | null;
  package_id: string | null;
  notes?: string | null;
  profit?: number | null;
  created_at: string;
  updated_at?: string;
  completed_at?: string | null;
  pricing_snapshot?: Record<string, unknown> | null;
  supplier_id?: string | null;
  supplier_order_id?: string | null;
  supplier_order_ids?: string[] | null;
  supplier_status?: string | null;
  supplier_product_key?: string | null;
  supplier_submitted_at?: string | null;
  supplier_updated_at?: string | null;
  supplier_delivery_note?: string | null;
  supplier_failure_reason?: string | null;
  supplier_failed_parts?: number | null;
  supplier_attempt?: number | null;
  refund_status?: "none" | "pending" | "refunded" | string | null;
  refund_amount?: number | null;
  refund_reference?: string | null;
  refunded_at?: string | null;
  refunded_by?: string | null;
}

export interface OrderDetail extends Order {
  customer: { id: string; email: string; name: string | null; status: string; is_deleted: boolean; created_at: string } | null;
  game: { id: string; name: string; slug: string; image_url?: string | null } | null;
  package: {
    id: string;
    name: string;
    price: number | null;
    selling_price: number;
    region: string | null;
    package_identifier: string | null;
  } | null;
  profit: number | null;
  margin: number | null;
}

export interface AuditLog {
  id: string;
  order_id: string;
  action: string;
  actor_id: string | null;
  actor_role: string | null;
  from_status: string | null;
  to_status: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PaymentAccount {
  id: string;
  method: "bkash" | "nagad" | "bank";
  account_number: string;
  account_name: string | null;
  account_type: string;
  instructions: string | null;
  is_active: boolean;
  display_order: number;
  created_at: string;
}

export interface Customer {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  status: string;
  is_deleted: boolean;
  created_at: string;
  updated_at?: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string | null;
  type: "percentage" | "fixed";
  value: number;
  min_order: number;
  max_discount: number | null;
  usage_limit: number;
  used_count: number;
  status: "active" | "disabled";
  effective_status: "active" | "disabled" | "expired";
  expires_at: string | null;
  created_at: string;
}

export interface Banner {
  id: string;
  image_url: string;
  title: string | null;
  subtitle: string | null;
  link_url: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: "info" | "promo" | "alert" | "maintenance";
  audience: "all" | "customers" | "admins";
  channel: "in_app" | "email" | "push";
  status: "draft" | "scheduled" | "sent" | "archived";
  action_url: string | null;
  scheduled_at: string | null;
  sent_at: string | null;
  created_at: string;
}

export interface AdminSettings {
  id: number;
  site_name: string;
  support_email: string | null;
  support_phone: string | null;
  currency: string;
  timezone: string;
  order_prefix: string;
  maintenance_mode: boolean;
  maintenance_message: string | null;
  email_notifications: boolean;
  push_notifications: boolean;
  announcement: string | null;
  updated_at: string | null;
}

export interface Expense {
  id: string;
  title: string;
  category: string;
  amount: number;
  payment_method: string | null;
  vendor: string | null;
  reference: string | null;
  expense_date: string;
  notes: string | null;
  created_at: string;
}

export interface Investment {
  id: string;
  investor_name: string;
  amount: number;
  investment_type: "capital" | "equity" | "loan" | "other";
  status: "active" | "returned" | "withdrawn";
  expected_return: number | null;
  invested_at: string;
  notes: string | null;
  created_at: string;
}

export interface Purchase {
  id: string;
  supplier: string;
  amount: number;
  cost: number;
  reference: string | null;
  note: string | null;
  purchased_at: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  avatar_url: string | null;
  role: AdminRole;
  status: string;
  is_deleted: boolean;
  created_at: string;
  updated_at?: string;
}

export interface ActivityLog {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  description: string | null;
  metadata: Record<string, unknown>;
  ip: string | null;
  created_at: string;
}

export interface DashboardOverview {
  range: { key: string; label: string; from: string; to: string };
  generatedAt: string;
  attention: { total: number; pending: number; verify: number; deliver: number };
  kpis: {
    sales: { value: number; previous: number; change: number };
    orders: { value: number; previous: number; change: number };
    customers: { value: number; previous: number; change: number; total: number };
    grossProfit: { value: number; previous: number; change: number; margin: number };
    netProfit: { value: number; previous: number; change: number };
    pendingOrders: { value: number; previous: number; change: number };
    pendingPayments: { value: number; previous: number; change: number | null };
    averageOrderValue: { value: number };
    deliveredOrders: { value: number; previous: number; change: number };
  };
  revenue: {
    sales: number;
    cogs: number;
    grossProfit: number;
    margin: number;
    expenses: number;
    netProfit: number;
    supplierPurchases: number;
    investments: number;
    uncostedOrders: number;
  };
  salesSeries: Array<{ date: string; label: string; orders: number; sales: number; profit: number; month: boolean }>;
  statusCounts: Record<string, number>;
  statusTotal: number;
  recentOrders: Array<{
    id: string;
    order_number: string;
    product_name: string;
    player_id: string | null;
    amount: number;
    status: string;
    payment_method: string | null;
    payment_id: string | null;
    created_at: string;
    customer_name: string | null;
    customer_email: string | null;
  }>;
  activity: Array<{
    id: string;
    action: string;
    description: string | null;
    actor_name: string | null;
    actor_role: string | null;
    entity_type: string | null;
    entity_id: string | null;
    created_at: string;
    source: string;
  }>;
  topGames: Array<{ gameId: string; name: string; orders: number; revenue: number; profit: number }>;
}

export interface NavCounts {
  orders: { pending: number; submitted: number; confirmed: number; attention: number };
  support: { unread: number };
  coupons: { active: number };
  notifications: { pending: number };
}

export interface SearchResultItem {
  id: string;
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  href: string;
}

export interface SearchResponse {
  query: string;
  groups: {
    orders: SearchResultItem[];
    customers: SearchResultItem[];
    games: SearchResultItem[];
    packages: SearchResultItem[];
    coupons: SearchResultItem[];
    support: SearchResultItem[];
    banners: SearchResultItem[];
  };
}

export interface ProfitReport {
  range: { from: string; to: string; basedOn: string };
  summary: {
    deliveredOrders: number;
    revenue: number;
    cost: number;
    profit: number;
    margin: number;
    averageProfit: number;
    uncostedOrders: number;
    uncostedRevenue: number;
  };
  byGame: Array<{
    gameId: string | null;
    gameName: string;
    deliveredOrders: number;
    revenue: number;
    cost: number;
    profit: number;
    margin: number;
    averageProfit: number;
    uncostedOrders: number;
    uncostedRevenue: number;
  }>;
  byPackage: Array<{
    packageId: string | null;
    packageName: string;
    gameId: string | null;
    gameName: string | null;
    deliveredOrders: number;
    revenue: number;
    cost: number;
    profit: number;
    margin: number;
    averageProfit: number;
    uncostedOrders: number;
    uncostedRevenue: number;
  }>;
  byDay: Array<{
    date: string;
    deliveredOrders: number;
    revenue: number;
    cost: number;
    profit: number;
    margin: number;
    averageProfit: number;
    uncostedOrders: number;
    uncostedRevenue: number;
  }>;
  warning?: string;
}

export interface PaymentTransaction {
  id: string;
  order_number: string;
  status: string;
  product_name: string;
  player_id: string | null;
  amount: number;
  currency?: string;
  payment_method: string | null;
  payment_id: string | null;
  sender_number: string | null;
  created_at: string;
  updated_at?: string;
}

export type TransactionsResponse = Paginated<PaymentTransaction>;

export interface CheckTrxResponse {
  used: boolean;
  order: PaymentTransaction | null;
}

export interface DuplicateTransactionsResponse {
  count: number;
  duplicates: Array<{
    trxId: string;
    count: number;
    orders: Array<{
      id: string;
      order_number: string;
      payment_id: string;
      status: string;
      amount: number;
      created_at: string;
    }>;
  }>;
}

export interface CustomerDetailResponse {
  customer: Customer & { role?: string };
  stats: {
    totalOrders: number;
    deliveredOrders: number;
    totalSpent: number;
    supportMessages?: number;
  };
}

export interface CouponListResponse extends Paginated<Coupon> {
  stats: { total: number; active: number; disabled: number; expired: number; used: number; cap: number };
}

export interface NotificationListResponse extends Paginated<NotificationItem> {
  stats: { total: number; sent: number; draft: number; scheduled: number; archived: number };
}

export interface AdminUsersResponse extends Paginated<AdminUser> {
  stats: { total: number; superAdmins: number; admins: number; active: number };
}

export interface ActivityLogsResponse extends Paginated<ActivityLog> {
  stats: { last24h: number; last7d: number; activeActors: number };
}

export interface PurchaseListResponse extends Paginated<Purchase> {
  stats: {
    totalPurchases: number;
    totalAmount: number;
    thisMonth: number;
    suppliers: number;
  };
}

export interface SupplierBalanceRow {
  supplier: string;
  purchases: number;
  totalAmount: number;
  lastPurchaseAt: string | null;
}

export interface SupplierBalanceResponse {
  data: SupplierBalanceRow[];
  totals: {
    suppliers: number;
    purchases: number;
    totalAmount: number;
    thisMonth: number;
  };
}

export interface ExpenseListResponse extends Paginated<Expense> {
  stats: {
    total: number;
    totalAmount: number;
    thisMonth: number;
    byCategory: Array<{ category: string; amount: number }>;
  };
}

export interface InvestmentListResponse extends Paginated<Investment> {
  stats: {
    total: number;
    totalInvested: number;
    activeInvested: number;
    returnedAmount: number;
    withdrawnAmount: number;
    investors: number;
    byType: Array<{ type: string; amount: number }>;
  };
}

export interface ProfitLossResponse {
  range: { from: string; to: string; fromDate: string; toDate: string };
  summary: {
    deliveredOrders: number;
    revenue: number;
    cogs: number;
    grossProfit: number;
    grossMargin: number;
    expenses: number;
    netProfit: number;
    netMargin: number;
    averageOrderValue: number;
    uncostedOrders: number;
  };
  series: Array<{
    date: string;
    revenue: number;
    cogs: number;
    grossProfit: number;
    expenses: number;
    netProfit: number;
  }>;
  expenseBreakdown: Array<{ category: string; amount: number }>;
  byGame: Array<{
    gameId: string;
    gameName: string;
    orders: number;
    revenue: number;
    cogs: number;
    profit: number;
    margin: number;
  }>;
}

export interface AdminSettingsUpdatePayload {
  siteName?: string;
  supportEmail?: string | null;
  supportPhone?: string | null;
  currency?: string;
  timezone?: string;
  orderPrefix?: string;
  maintenanceMode?: boolean;
  maintenanceMessage?: string | null;
  emailNotifications?: boolean;
  pushNotifications?: boolean;
  announcement?: string | null;
}

/* ------------------------------------------------------- pricing management */

export type PricingMode = "AUTO" | "MANUAL";

export interface SupplierInfo {
  id: string;
  name: string;
  slug: string;
  configured: boolean;
  webhook_configured: boolean;
  /** Global USDT → BDT conversion rate; null until set in Settings. */
  usdt_rate: number | null;
}

export interface PricingGameStats {
  total: number;
  live: number;
  active: number;
  unavailable: number;
  unconfigured: number;
  auto: number;
  manual: number;
  supplier_linked: number;
}

export interface PricingGame {
  id: string;
  name: string;
  slug: string;
  image_url: string | null;
  is_active: boolean;
  is_published: boolean;
  /** The RechargeGames game this game is linked to (e.g. mobile-legends). */
  supplier_game_slug?: string | null;
  supplier_synced_at: string | null;
  profit_margin: number | null;
  pricing_mode: PricingMode;
  display_order?: number;
  stats: PricingGameStats;
}

export interface PricingPackage {
  id: string;
  game_id: string;
  name: string;
  region: string | null;
  /** Supplier cost in USDT. */
  supplier_price: number | null;
  supplier_cost_bdt: number | null;
  suggested_selling_price: number | null;
  selling_price: number;
  expected_profit_bdt: number | null;
  effective_margin_pct: number | null;
  pricing_mode: PricingMode;
  is_active: boolean;
  is_published: boolean;
  supplier_available: boolean;
  can_auto_calculate: boolean;
  display_order: number;
  supplier_synced_at: string | null;
}

export interface PricingGameDetail {
  game: PricingGame;
  packages: PricingPackage[];
  supplier: SupplierInfo | null;
}

export interface PricingGamesResponse {
  data: PricingGame[];
  supplier: SupplierInfo | null;
}

export interface SyncSummary {
  supplier: string;
  gamesProcessed: number;
  gamesCreated: number;
  gamesLinked: number;
  packagesCreated: number;
  packagesUpdated: number;
  packagesUnchanged: number;
  packagesDiscontinued: number;
  packagesOutOfStock: number;
  packagesBelowCost: number;
  errors: string[];
}

export interface UsdtRateResponse {
  usdtRate: number | null;
  updatedAt: string | null;
}

export interface UsdtRateUpdateResponse {
  usdtRate: number;
  /** Packages whose cost changed with the rate. */
  costsUpdated?: number;
  /** Live packages switched off because the new cost is above their price. */
  switchedOffBelowCost?: number;
}

/* ---------------------------------------------------------- supplier spend */

export interface SupplierSpendMonth {
  /** YYYY-MM */
  month: string;
  orders: number;
  delivered: number;
  failed: number;
  cost_usdt: number;
  cost_bdt: number;
  revenue_bdt: number;
  profit_bdt: number;
}

export interface SupplierSpendResponse {
  wallet: {
    configured: boolean;
    balance_usdt: number | null;
    balance_bdt: number | null;
    low: boolean;
    low_limit_usdt: number;
    checked_at: string | null;
    error: string | null;
  };
  usdt_rate: number | null;
  this_month: SupplierSpendMonth;
  months: SupplierSpendMonth[];
  topups: Array<{ at: string | null; amount_usdt: number; note: string | null }>;
}

/* ----------------------------------------------------------- support chat */

export interface SupportChatRow {
  user_id: string;
  name: string | null;
  email: string;
  last_message: string | null;
  last_message_has_image: boolean;
  last_sender_role: "customer" | "admin";
  last_message_at: string;
  unread_count: number;
}

export interface SupportChatOrderRef {
  id: string;
  order_number: string;
  status: string;
  product_name: string;
  amount: number;
}

export interface SupportChatMessage {
  id: string;
  sender_role: "customer" | "admin";
  sender_id: string | null;
  body: string | null;
  has_image: boolean;
  image_url: string | null;
  order: SupportChatOrderRef | null;
  created_at: string;
  seen_at: string | null;
}

export interface SupportChatThread {
  customer: { id: string; name: string | null; email: string };
  data: SupportChatMessage[];
  has_more: boolean;
  seen_until: string | null;
}

export interface PricingHistoryEntry {
  id: string;
  game_id: string | null;
  package_id: string | null;
  supplier_id: string | null;
  action: string;
  source: string;
  actor_id: string | null;
  old_values: Record<string, unknown>;
  new_values: Record<string, unknown>;
  metadata: Record<string, unknown>;
  created_at: string;
  games?: { name: string; slug?: string } | null;
  packages?: { name: string } | null;
  users?: { name: string | null; email?: string | null } | null;
}

export interface PricingHistoryResponse {
  data: PricingHistoryEntry[];
  pagination: PaginationMeta;
}

/* ------------------------------------------------------- supplier account */

export interface SupplierShopOrderBrief {
  id: string;
  order_number: string;
  status: string;
}

export interface SupplierWalletEntry {
  at: string | null;
  kind: string | null;
  amount_usdt: number;
  balance_after_usdt: number | null;
  note: string | null;
  supplier_order_id: string | null;
  shop_order: SupplierShopOrderBrief | null;
}

export interface SupplierWalletResponse {
  balance_usdt: number;
  low: boolean;
  low_limit_usdt: number;
  checked_at: string;
  history: SupplierWalletEntry[];
}

export interface SupplierAccountOrder {
  supplier_order_id: string;
  status: string;
  product: string | null;
  quantity: number | null;
  player_id: string | null;
  server_id: string | null;
  price_usdt: number | null;
  failure_reason: string | null;
  test: boolean;
  created_at: string | null;
  shop_order: SupplierShopOrderBrief | null;
}

export interface SupplierAccountOrdersResponse {
  data: SupplierAccountOrder[];
}

export type SupplierIssueKind =
  | "supplier_delivered"
  | "supplier_failed"
  | "supplier_pending"
  | "supplier_partial"
  | "not_linked"
  | "not_in_shop"
  | "not_at_supplier"
  | "submit_unknown";

export interface SupplierCompareIssue {
  kind: SupplierIssueKind;
  message: string;
  shop_order: SupplierShopOrderBrief | null;
  supplier_order_ids: string[];
}

export interface SupplierCompareResponse {
  days: number;
  checked: number;
  truncated: boolean;
  issues: SupplierCompareIssue[];
}

export interface AnalyticsTotals {
  orders: number;
  units: number;
  sales: number;
  profit: number;
}

export interface GameAnalytics {
  days: number;
  gameId: string | null;
  from: string;
  to: string;
  totals: AnalyticsTotals;
  daily: Array<AnalyticsTotals & { date: string }>;
  games: Array<
    AnalyticsTotals & {
      gameId: string | null;
      name: string;
      topProduct: { name: string; orders: number; units: number } | null;
    }
  >;
  products: Array<
    AnalyticsTotals & {
      packageId: string | null;
      name: string;
      gameId: string | null;
      gameName: string;
    }
  >;
}

export interface AdminReview {
  id: string;
  user_id: string;
  order_id: string;
  game_id: string | null;
  rating: number;
  comment: string;
  show_on_landing: boolean;
  is_hidden: boolean;
  created_at: string;
  updated_at: string;
  customer_name: string | null;
  customer_email: string | null;
  public_name: string;
  game_name: string | null;
  order_number: string | null;
}
