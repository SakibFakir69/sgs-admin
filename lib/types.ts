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
  display_order: number;
  requires_uid: boolean;
  requires_server_id: boolean;
  created_at: string;
  updated_at?: string;
}

export interface Package {
  id: string;
  game_id: string;
  name: string;
  description: string | null;
  price: number | null;
  selling_price: number;
  currency?: string;
  region: string | null;
  package_identifier: string | null;
  is_active: boolean;
  display_order: number;
  requires_pin: boolean;
  created_at: string;
  updated_at?: string;
  games?: { id: string; name: string; slug?: string } | null;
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
  pin_id?: string | null;
  pin_amount?: number | null;
  notes?: string | null;
  profit?: number | null;
  created_at: string;
  updated_at?: string;
  completed_at?: string | null;
}

export interface OrderDetail extends Order {
  customer: { id: string; email: string; name: string | null; status: string; is_deleted: boolean; created_at: string } | null;
  game: { id: string; name: string; slug: string; image_url?: string | null } | null;
  package: {
    id: string;
    name: string;
    price: number | null;
    selling_price: number;
    requires_pin: boolean;
    region: string | null;
    package_identifier: string | null;
  } | null;
  pin: {
    id: string;
    amount: number | null;
    cost: number;
    status: string;
    sold_at: string | null;
    batch_id: string | null;
    pin_batches?: { id: string; amount: number | null; unit_cost: number; purchased_at: string } | null;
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

export interface SupportTicket {
  id: string;
  user_id: string;
  order_id: string | null;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
  updated_at?: string;
  users?: { id: string; email: string; name: string | null } | null;
  orders?: {
    id: string;
    order_number: string;
    status: string;
    amount: number;
    product_name?: string;
    player_id?: string | null;
  } | null;
  order?: {
    id: string;
    order_number: string;
    status: string;
    amount: number;
    product_name?: string;
    player_id?: string;
  } | null;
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
  low_stock_threshold: number;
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
  package_id: string | null;
  supplier: string | null;
  reference: string | null;
  note: string | null;
  quantity: number;
  quantity_remaining: number;
  unit_cost: number;
  total_amount: number;
  amount_paid: number;
  balance: number;
  payment_status: "paid" | "partial" | "unpaid";
  purchased_at: string;
  package_name: string | null;
  game_name: string | null;
  game_id: string | null;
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

export interface PinSummary {
  totals: {
    availablePins: number;
    soldPins: number;
    voidedPins: number;
    stockValue: number;
  };
  byAmount: Array<{ amount: number | null; availablePins: number; stockValue: number }>;
}

export interface PinItem {
  id: string;
  amount: number | null;
  buyPrice: number;
  status: "available" | "sold" | "void";
  orderId: string | null;
  soldAt: string | null;
  createdAt: string;
  order?: { order_number: string; status: string; player_id: string | null } | null;
  batch?: { amount: number | null; buyPrice: number; purchasedAt: string } | null;
}

export interface PinBatch {
  id: string;
  amount: number | null;
  buyPrice: number;
  quantity: number;
  quantityRemaining: number;
  purchasedAt: string;
  createdAt: string;
  pins?: PinItem[];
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
    supplierBalance: number;
    supplierTotal: number;
    supplierPaid: number;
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
  inventory: { availablePins: number; soldPins: number; stockValue: number };
}

export interface NavCounts {
  orders: { pending: number; submitted: number; confirmed: number; attention: number };
  support: { open: number };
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
    supportTickets: number;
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
    totalPaid: number;
    totalBalance: number;
    unpaidCount: number;
    partialCount: number;
    paidCount: number;
    overdueCount: number;
  };
}

export interface SupplierBalanceRow {
  supplier: string;
  purchases: number;
  totalAmount: number;
  totalPaid: number;
  balance: number;
  lastPurchaseAt: string | null;
}

export interface SupplierBalanceResponse {
  data: SupplierBalanceRow[];
  totals: {
    suppliers: number;
    outstandingSuppliers: number;
    totalAmount: number;
    totalPaid: number;
    totalBalance: number;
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
  lowStockThreshold?: number;
  maintenanceMode?: boolean;
  maintenanceMessage?: string | null;
  emailNotifications?: boolean;
  pushNotifications?: boolean;
  announcement?: string | null;
}
