import { createApi, type BaseQueryFn } from "@reduxjs/toolkit/query/react";

import { ApiError, apiFetch, buildQuery } from "@/lib/api";
import type {
  Banner,
  CouponListResponse,
  DashboardOverview,
  Expense,
  ExpenseListResponse,
  Game,
  Investment,
  InvestmentListResponse,
  NavCounts,
  NotificationListResponse,
  Package,
  Paginated,
  Purchase,
  PurchaseListResponse,
  SearchResponse,
  SupplierBalanceResponse,
} from "@/lib/types";

interface ApiRequest {
  url: string;
  method?: string;
  body?: unknown;
}

interface ApiErrorPayload {
  status: number | string;
  data: unknown;
}

/**
 * Reuses apiFetch so token refresh, 401 sign-out and error extraction stay in
 * one place. RTK Query adds caching, request deduping, polling and optimistic
 * updates on top.
 */
const baseQuery: BaseQueryFn<string | ApiRequest, unknown, ApiErrorPayload> = async (
  args,
  { signal },
) => {
  const request = typeof args === "string" ? { url: args } : args;
  try {
    const data = await apiFetch(request.url, {
      method: request.method,
      json: request.body,
      signal,
    });
    return { data };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        error: {
          status: error.status || "CUSTOM_ERROR",
          data: { message: error.message, details: error.details },
        },
      };
    }
    return {
      error: {
        status: "CUSTOM_ERROR",
        data: {
          message: error instanceof Error ? error.message : "Unable to reach the API server.",
        },
      },
    };
  }
};

export function rtkErrorMessage(error: unknown, fallback = "Something went wrong."): string {
  if (!error) return fallback;
  if (typeof error === "string") return error;
  if (typeof error === "object") {
    const value = error as { message?: unknown; data?: unknown; error?: unknown };
    if (typeof value.message === "string" && value.message) return value.message;
    if (typeof value.error === "string" && value.error) return value.error;
    const data = value.data;
    if (typeof data === "string" && data) return data;
    if (data && typeof data === "object") {
      const payload = data as { message?: unknown; error?: unknown };
      if (Array.isArray(payload.message)) return payload.message.map(String).join(". ");
      if (typeof payload.message === "string" && payload.message.trim()) return payload.message;
      if (typeof payload.error === "string" && payload.error.trim()) return payload.error;
    }
  }
  return fallback;
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function monthPrefixOf(value: string | null | undefined) {
  return value ? value.slice(0, 7) : "";
}

function currentMonthPrefix() {
  return new Date().toISOString().slice(0, 7);
}

function tempId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/* ---------------------------------------------------------------- purchases */

export interface PurchaseListArgs {
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface PurchasePayload {
  supplier: string;
  amount: number;
  cost: number;
  reference?: string | null;
  note?: string | null;
  purchasedAt?: string;
}

export interface CreatePurchaseArgs {
  body: PurchasePayload;
  listArgs?: PurchaseListArgs;
}

export interface UpdatePurchaseArgs {
  id: string;
  body: PurchasePayload;
  previous?: Purchase;
  listArgs?: PurchaseListArgs;
}

export interface DeletePurchaseArgs {
  id: string;
  purchase?: Purchase;
  listArgs?: PurchaseListArgs;
}

/* ----------------------------------------------------------------- expenses */

export interface ExpenseListArgs {
  search?: string;
  category?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface ExpensePayload {
  title: string;
  category: string;
  amount: number;
  paymentMethod?: string | null;
  vendor?: string | null;
  reference?: string | null;
  expenseDate?: string;
  notes?: string | null;
}

export interface CreateExpenseArgs {
  body: ExpensePayload;
  listArgs?: ExpenseListArgs;
}

export interface UpdateExpenseArgs {
  id: string;
  body: ExpensePayload;
  previous?: Expense;
  listArgs?: ExpenseListArgs;
}

export interface DeleteExpenseArgs {
  id: string;
  expense?: Expense;
  listArgs?: ExpenseListArgs;
}

/* -------------------------------------------------------------- investments */

export interface InvestmentListArgs {
  search?: string;
  status?: string;
  type?: string;
  page?: number;
  limit?: number;
}

export interface InvestmentPayload {
  investorName: string;
  amount: number;
  investmentType: Investment["investment_type"];
  status: Investment["status"];
  expectedReturn?: number | null;
  investedAt?: string;
  notes?: string | null;
}

export interface CreateInvestmentArgs {
  body: InvestmentPayload;
  listArgs?: InvestmentListArgs;
}

export interface UpdateInvestmentArgs {
  id: string;
  body: InvestmentPayload;
  previous?: Investment;
  listArgs?: InvestmentListArgs;
}

export interface DeleteInvestmentArgs {
  id: string;
  investment?: Investment;
  listArgs?: InvestmentListArgs;
}

/* ------------------------------------------------------- dashboard & shell */

export interface DashboardArgs {
  range: string;
  from?: string;
  to?: string;
}

/* ------------------------------------------------- catalog & announcements */

export interface PackageListArgs {
  gameId?: string;
  isActive?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CouponListArgs {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}

export interface NotificationListArgs {
  search?: string;
  status?: string;
  type?: string;
  page?: number;
  limit?: number;
}

function canInsertIntoList(args: { search?: string; page?: number } | undefined) {
  if (!args) return false;
  if (args.search) return false;
  return !args.page || args.page === 1;
}

function createAdminApi() {
  // RTK Query generates an internal apiUid with Math.random() at creation time.
  // Next.js blocks Math.random during prerender, and the uid is never rendered,
  // so use a deterministic value for this one synchronous call.
  const nativeRandom = Math.random;
  Math.random = () => 0.5;
  try {
    return createApi({
  reducerPath: "adminApi",
  baseQuery,
  tagTypes: [
    "Purchase",
    "Expense",
    "Investment",
    "SupplierBalance",
    "Dashboard",
    "Nav",
    "Search",
    "Game",
    "Package",
    "Coupon",
    "Notification",
    "Banner",
  ],
  keepUnusedDataFor: 300,
  refetchOnFocus: true,
  refetchOnReconnect: true,
  endpoints: (builder) => ({
    /* ------------------------------------------------------------ purchases */
    getPurchases: builder.query<PurchaseListResponse, PurchaseListArgs>({
      query: (args) =>
        `/admin/finance/purchases${buildQuery({
          search: args.search,
          from: args.from,
          to: args.to,
          page: args.page,
          limit: args.limit,
        })}`,
      providesTags: [{ type: "Purchase", id: "LIST" }],
    }),

    createPurchase: builder.mutation<Purchase, CreatePurchaseArgs>({
      query: ({ body }) => ({ url: "/admin/finance/purchases", method: "POST", body }),
      invalidatesTags: [{ type: "Purchase", id: "LIST" }, "SupplierBalance", "Dashboard", "Nav"],
      async onQueryStarted({ body, listArgs }, { dispatch, queryFulfilled }) {
        if (!listArgs || !canInsertIntoList(listArgs)) return;
        const now = new Date().toISOString();
        const purchasedAt = body.purchasedAt ? `${body.purchasedAt}T00:00:00.000Z` : now;
        const optimistic: Purchase = {
          id: tempId("purchase"),
          supplier: body.supplier,
          amount: body.amount,
          cost: body.cost,
          reference: body.reference ?? null,
          note: body.note ?? null,
          purchased_at: purchasedAt,
          created_by: null,
          created_at: now,
          updated_at: now,
        };
        const patch = dispatch(
          adminApi.util.updateQueryData("getPurchases", listArgs, (draft) => {
            draft.data.unshift(optimistic);
            draft.pagination.total += 1;
            draft.pagination.totalPages = Math.ceil(draft.pagination.total / draft.pagination.limit);
            draft.stats.totalPurchases += 1;
            draft.stats.totalAmount = round2(draft.stats.totalAmount + body.cost);
            if (monthPrefixOf(purchasedAt) === currentMonthPrefix()) {
              draft.stats.thisMonth = round2(draft.stats.thisMonth + body.cost);
            }
            draft.stats.suppliers = new Set(
              draft.data.map((row) => row.supplier.trim().toLowerCase()).filter(Boolean),
            ).size;
          }),
        );
        try {
          const { data } = await queryFulfilled;
          dispatch(
            adminApi.util.updateQueryData("getPurchases", listArgs, (draft) => {
              const index = draft.data.findIndex((row) => row.id === optimistic.id);
              if (index >= 0) draft.data[index] = data;
            }),
          );
        } catch {
          patch.undo();
        }
      },
    }),

    updatePurchase: builder.mutation<Purchase, UpdatePurchaseArgs>({
      query: ({ id, body }) => ({ url: `/admin/finance/purchases/${id}`, method: "PATCH", body }),
      invalidatesTags: [{ type: "Purchase", id: "LIST" }, "SupplierBalance", "Dashboard"],
      async onQueryStarted({ id, body, previous, listArgs }, { dispatch, queryFulfilled }) {
        if (!listArgs) return;
        const patch = dispatch(
          adminApi.util.updateQueryData("getPurchases", listArgs, (draft) => {
            const row = draft.data.find((item) => item.id === id);
            if (row) {
              row.supplier = body.supplier;
              row.amount = body.amount;
              row.cost = body.cost;
              row.reference = body.reference ?? null;
              row.note = body.note ?? null;
              if (body.purchasedAt) row.purchased_at = `${body.purchasedAt}T00:00:00.000Z`;
            }
            const oldCost = previous?.cost ?? 0;
            draft.stats.totalAmount = round2(draft.stats.totalAmount + body.cost - oldCost);
            const oldMonth = monthPrefixOf(previous?.purchased_at);
            const newMonth = monthPrefixOf(
              body.purchasedAt ? `${body.purchasedAt}T00:00:00.000Z` : previous?.purchased_at,
            );
            if (oldMonth === currentMonthPrefix()) {
              draft.stats.thisMonth = round2(draft.stats.thisMonth - oldCost);
            }
            if (newMonth === currentMonthPrefix()) {
              draft.stats.thisMonth = round2(draft.stats.thisMonth + body.cost);
            }
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    deletePurchase: builder.mutation<{ deleted: boolean; id: string }, DeletePurchaseArgs>({
      query: ({ id }) => ({ url: `/admin/finance/purchases/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Purchase", id: "LIST" }, "SupplierBalance", "Dashboard", "Nav"],
      async onQueryStarted({ id, purchase, listArgs }, { dispatch, queryFulfilled }) {
        if (!listArgs) return;
        const patch = dispatch(
          adminApi.util.updateQueryData("getPurchases", listArgs, (draft) => {
            const index = draft.data.findIndex((row) => row.id === id);
            if (index >= 0) draft.data.splice(index, 1);
            draft.pagination.total = Math.max(0, draft.pagination.total - 1);
            draft.pagination.totalPages = draft.pagination.total
              ? Math.ceil(draft.pagination.total / draft.pagination.limit)
              : 0;
            draft.stats.totalPurchases = Math.max(0, draft.stats.totalPurchases - 1);
            if (purchase) {
              draft.stats.totalAmount = round2(Math.max(0, draft.stats.totalAmount - purchase.cost));
              if (monthPrefixOf(purchase.purchased_at) === currentMonthPrefix()) {
                draft.stats.thisMonth = round2(Math.max(0, draft.stats.thisMonth - purchase.cost));
              }
            }
            draft.stats.suppliers = new Set(
              draft.data.map((row) => row.supplier.trim().toLowerCase()).filter(Boolean),
            ).size;
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    /* ------------------------------------------------------------- expenses */
    getExpenses: builder.query<ExpenseListResponse, ExpenseListArgs>({
      query: (args) =>
        `/admin/finance/expenses${buildQuery({
          search: args.search,
          category: args.category,
          from: args.from,
          to: args.to,
          page: args.page,
          limit: args.limit,
        })}`,
      providesTags: [{ type: "Expense", id: "LIST" }],
    }),

    createExpense: builder.mutation<Expense, CreateExpenseArgs>({
      query: ({ body }) => ({ url: "/admin/finance/expenses", method: "POST", body }),
      invalidatesTags: [{ type: "Expense", id: "LIST" }, "Dashboard"],
      async onQueryStarted({ body, listArgs }, { dispatch, queryFulfilled }) {
        if (!listArgs || !canInsertIntoList(listArgs)) return;
        const now = new Date().toISOString();
        const expenseDate = body.expenseDate ? `${body.expenseDate}T00:00:00.000Z` : now;
        const optimistic: Expense = {
          id: tempId("expense"),
          title: body.title,
          category: body.category,
          amount: body.amount,
          payment_method: body.paymentMethod ?? null,
          vendor: body.vendor ?? null,
          reference: body.reference ?? null,
          expense_date: expenseDate,
          notes: body.notes ?? null,
          created_at: now,
        };
        const patch = dispatch(
          adminApi.util.updateQueryData("getExpenses", listArgs, (draft) => {
            draft.data.unshift(optimistic);
            draft.pagination.total += 1;
            draft.pagination.totalPages = Math.ceil(draft.pagination.total / draft.pagination.limit);
            draft.stats.total += 1;
            draft.stats.totalAmount = round2(draft.stats.totalAmount + body.amount);
            if (monthPrefixOf(expenseDate) === currentMonthPrefix()) {
              draft.stats.thisMonth = round2(draft.stats.thisMonth + body.amount);
            }
            const category = draft.stats.byCategory.find((row) => row.category === body.category);
            if (category) category.amount = round2(category.amount + body.amount);
            else draft.stats.byCategory.push({ category: body.category, amount: body.amount });
          }),
        );
        try {
          const { data } = await queryFulfilled;
          dispatch(
            adminApi.util.updateQueryData("getExpenses", listArgs, (draft) => {
              const index = draft.data.findIndex((row) => row.id === optimistic.id);
              if (index >= 0) draft.data[index] = data;
            }),
          );
        } catch {
          patch.undo();
        }
      },
    }),

    updateExpense: builder.mutation<Expense, UpdateExpenseArgs>({
      query: ({ id, body }) => ({ url: `/admin/finance/expenses/${id}`, method: "PATCH", body }),
      invalidatesTags: [{ type: "Expense", id: "LIST" }, "Dashboard"],
      async onQueryStarted({ id, body, previous, listArgs }, { dispatch, queryFulfilled }) {
        if (!listArgs) return;
        const patch = dispatch(
          adminApi.util.updateQueryData("getExpenses", listArgs, (draft) => {
            const row = draft.data.find((item) => item.id === id);
            if (row) {
              row.title = body.title;
              row.category = body.category;
              row.amount = body.amount;
              row.payment_method = body.paymentMethod ?? null;
              row.vendor = body.vendor ?? null;
              row.reference = body.reference ?? null;
              row.notes = body.notes ?? null;
              if (body.expenseDate) row.expense_date = `${body.expenseDate}T00:00:00.000Z`;
            }
            const oldAmount = previous?.amount ?? 0;
            draft.stats.totalAmount = round2(draft.stats.totalAmount + body.amount - oldAmount);
            const oldMonth = monthPrefixOf(previous?.expense_date);
            const newMonth = monthPrefixOf(
              body.expenseDate ? `${body.expenseDate}T00:00:00.000Z` : previous?.expense_date,
            );
            if (oldMonth === currentMonthPrefix()) {
              draft.stats.thisMonth = round2(draft.stats.thisMonth - oldAmount);
            }
            if (newMonth === currentMonthPrefix()) {
              draft.stats.thisMonth = round2(draft.stats.thisMonth + body.amount);
            }
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    deleteExpense: builder.mutation<{ deleted: boolean; id: string }, DeleteExpenseArgs>({
      query: ({ id }) => ({ url: `/admin/finance/expenses/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Expense", id: "LIST" }, "Dashboard"],
      async onQueryStarted({ id, expense, listArgs }, { dispatch, queryFulfilled }) {
        if (!listArgs) return;
        const patch = dispatch(
          adminApi.util.updateQueryData("getExpenses", listArgs, (draft) => {
            const index = draft.data.findIndex((row) => row.id === id);
            if (index >= 0) draft.data.splice(index, 1);
            draft.pagination.total = Math.max(0, draft.pagination.total - 1);
            draft.pagination.totalPages = draft.pagination.total
              ? Math.ceil(draft.pagination.total / draft.pagination.limit)
              : 0;
            draft.stats.total = Math.max(0, draft.stats.total - 1);
            if (expense) {
              draft.stats.totalAmount = round2(Math.max(0, draft.stats.totalAmount - expense.amount));
              if (monthPrefixOf(expense.expense_date) === currentMonthPrefix()) {
                draft.stats.thisMonth = round2(Math.max(0, draft.stats.thisMonth - expense.amount));
              }
            }
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    /* ---------------------------------------------------------- investments */
    getInvestments: builder.query<InvestmentListResponse, InvestmentListArgs>({
      query: (args) =>
        `/admin/finance/investments${buildQuery({
          search: args.search,
          status: args.status,
          type: args.type,
          page: args.page,
          limit: args.limit,
        })}`,
      providesTags: [{ type: "Investment", id: "LIST" }],
    }),

    createInvestment: builder.mutation<Investment, CreateInvestmentArgs>({
      query: ({ body }) => ({ url: "/admin/finance/investments", method: "POST", body }),
      invalidatesTags: [{ type: "Investment", id: "LIST" }, "Dashboard"],
      async onQueryStarted({ body, listArgs }, { dispatch, queryFulfilled }) {
        if (!listArgs || !canInsertIntoList(listArgs)) return;
        const now = new Date().toISOString();
        const investedAt = body.investedAt ? `${body.investedAt}T00:00:00.000Z` : now;
        const optimistic: Investment = {
          id: tempId("investment"),
          investor_name: body.investorName,
          amount: body.amount,
          investment_type: body.investmentType,
          status: body.status,
          expected_return: body.expectedReturn ?? null,
          invested_at: investedAt,
          notes: body.notes ?? null,
          created_at: now,
        };
        const patch = dispatch(
          adminApi.util.updateQueryData("getInvestments", listArgs, (draft) => {
            draft.data.unshift(optimistic);
            draft.pagination.total += 1;
            draft.pagination.totalPages = Math.ceil(draft.pagination.total / draft.pagination.limit);
            draft.stats.total += 1;
            draft.stats.totalInvested = round2(draft.stats.totalInvested + body.amount);
            if (body.status === "active") {
              draft.stats.activeInvested = round2(draft.stats.activeInvested + body.amount);
            }
            if (body.status === "returned") {
              draft.stats.returnedAmount = round2(draft.stats.returnedAmount + body.amount);
            }
            if (body.status === "withdrawn") {
              draft.stats.withdrawnAmount = round2(draft.stats.withdrawnAmount + body.amount);
            }
            const type = draft.stats.byType.find((row) => row.type === body.investmentType);
            if (type) type.amount = round2(type.amount + body.amount);
            else draft.stats.byType.push({ type: body.investmentType, amount: body.amount });
          }),
        );
        try {
          const { data } = await queryFulfilled;
          dispatch(
            adminApi.util.updateQueryData("getInvestments", listArgs, (draft) => {
              const index = draft.data.findIndex((row) => row.id === optimistic.id);
              if (index >= 0) draft.data[index] = data;
            }),
          );
        } catch {
          patch.undo();
        }
      },
    }),

    updateInvestment: builder.mutation<Investment, UpdateInvestmentArgs>({
      query: ({ id, body }) => ({ url: `/admin/finance/investments/${id}`, method: "PATCH", body }),
      invalidatesTags: [{ type: "Investment", id: "LIST" }, "Dashboard"],
      async onQueryStarted({ id, body, previous, listArgs }, { dispatch, queryFulfilled }) {
        if (!listArgs) return;
        const patch = dispatch(
          adminApi.util.updateQueryData("getInvestments", listArgs, (draft) => {
            const row = draft.data.find((item) => item.id === id);
            if (row) {
              row.investor_name = body.investorName;
              row.amount = body.amount;
              row.investment_type = body.investmentType;
              row.status = body.status;
              row.expected_return = body.expectedReturn ?? null;
              row.notes = body.notes ?? null;
              if (body.investedAt) row.invested_at = `${body.investedAt}T00:00:00.000Z`;
            }
            if (previous) {
              draft.stats.totalInvested = round2(draft.stats.totalInvested + body.amount - previous.amount);
            }
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    deleteInvestment: builder.mutation<{ deleted: boolean; id: string }, DeleteInvestmentArgs>({
      query: ({ id }) => ({ url: `/admin/finance/investments/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Investment", id: "LIST" }, "Dashboard"],
      async onQueryStarted({ id, investment, listArgs }, { dispatch, queryFulfilled }) {
        if (!listArgs) return;
        const patch = dispatch(
          adminApi.util.updateQueryData("getInvestments", listArgs, (draft) => {
            const index = draft.data.findIndex((row) => row.id === id);
            if (index >= 0) draft.data.splice(index, 1);
            draft.pagination.total = Math.max(0, draft.pagination.total - 1);
            draft.pagination.totalPages = draft.pagination.total
              ? Math.ceil(draft.pagination.total / draft.pagination.limit)
              : 0;
            draft.stats.total = Math.max(0, draft.stats.total - 1);
            if (investment) {
              draft.stats.totalInvested = round2(
                Math.max(0, draft.stats.totalInvested - investment.amount),
              );
            }
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
    }),

    /* ---------------------------------------------------- summaries & shell */
    getSupplierBalance: builder.query<SupplierBalanceResponse, void>({
      query: () => "/admin/finance/supplier-balance",
      providesTags: ["SupplierBalance"],
    }),

    getDashboard: builder.query<DashboardOverview, DashboardArgs>({
      query: (args) =>
        `/admin/dashboard${buildQuery({
          range: args.range,
          from: args.from,
          to: args.to,
        })}`,
      providesTags: ["Dashboard"],
    }),

    getGames: builder.query<Game[], void>({
      query: () => "/admin/games",
      providesTags: [{ type: "Game", id: "LIST" }],
    }),

    getPackages: builder.query<Paginated<Package>, PackageListArgs>({
      query: (args) =>
        `/admin/packages${buildQuery({
          gameId: args.gameId,
          isActive: args.isActive,
          search: args.search,
          page: args.page,
          limit: args.limit,
        })}`,
      providesTags: [{ type: "Package", id: "LIST" }],
    }),

    getCoupons: builder.query<CouponListResponse, CouponListArgs>({
      query: (args) =>
        `/admin/coupons${buildQuery({
          search: args.search,
          status: args.status,
          page: args.page,
          limit: args.limit,
        })}`,
      providesTags: [{ type: "Coupon", id: "LIST" }],
    }),

    getNotifications: builder.query<NotificationListResponse, NotificationListArgs>({
      query: (args) =>
        `/admin/notifications${buildQuery({
          search: args.search,
          status: args.status,
          type: args.type,
          page: args.page,
          limit: args.limit,
        })}`,
      providesTags: [{ type: "Notification", id: "LIST" }],
    }),

    getBanners: builder.query<Banner[], void>({
      query: () => "/banners",
      providesTags: [{ type: "Banner", id: "LIST" }],
    }),

    getNav: builder.query<NavCounts, void>({
      query: () => "/admin/nav",
      providesTags: ["Nav"],
    }),

    search: builder.query<SearchResponse, string>({
      query: (q) => `/admin/search${buildQuery({ q })}`,
      providesTags: ["Search"],
    }),
  }),
    });
  } finally {
    Math.random = nativeRandom;
  }
}

export const adminApi = createAdminApi();

export const {
  useGetPurchasesQuery,
  useCreatePurchaseMutation,
  useUpdatePurchaseMutation,
  useDeletePurchaseMutation,
  useGetExpensesQuery,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useDeleteExpenseMutation,
  useGetInvestmentsQuery,
  useCreateInvestmentMutation,
  useUpdateInvestmentMutation,
  useDeleteInvestmentMutation,
  useGetSupplierBalanceQuery,
  useGetDashboardQuery,
  useGetGamesQuery,
  useGetPackagesQuery,
  useGetCouponsQuery,
  useGetNotificationsQuery,
  useGetBannersQuery,
  useGetNavQuery,
  useSearchQuery,
} = adminApi;
