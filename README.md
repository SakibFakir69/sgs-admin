# Seven Game Shop — Admin Console

Operations, finance and customer-care console for Seven Game Shop.

- **Framework:** Next.js 16 (App Router, Cache Components, Turbopack) + React 19 + Tailwind CSS v4.
- **Auth:** Supabase Auth (email/password + Google OAuth) with server-side session cookies.
- **Data:** every screen calls the existing NestJS API in `../server`. This app has **no** data API routes of its own — only `/auth/callback` to finish OAuth sign-in.
- **Access:** only active, non-deleted accounts with the `admin` or `super_admin` role can enter. Everyone else is signed out and redirected to `/login`.

## Pages

| Section | Routes |
| --- | --- |
| Overview | `/` (range filters, revenue/product/order breakdowns) |
| Orders | `/orders`, `/orders/[id]` (confirm, reject, deliver PIN, fail, history) |
| Catalog | `/games`, `/packages` |
| Payments | `/payments` (transactions, accounts, verify transaction) |
| Customers | `/customers`, `/customers/[id]` (orders, support, block/activate) |
| Support | `/support`, `/support/[id]` (reply, status) |
| Marketing | `/coupons`, `/banners`, `/notifications` |
| Reports | `/reports` (date range, revenue/profit, per-game/per-package, CSV) |
| Finance | `/finance/purchases`, `/finance/supplier-balance`, `/finance/expenses`, `/finance/investments`, `/finance/profit-loss`, `/finance/pins` |
| Administration | `/admin-users`, `/activity-logs`, `/settings` |

`admin` can use the whole console. `super_admin` is required for admin-user management (`POST`/`PATCH`/`DELETE /admin/users`, password reset) and for editing `/settings`. Admins see those screens read-only.

## 1. Environment

Copy `.env.example` to `.env.local`:

```ini
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-or-publishable-key>
```

These are public browser values. Never put the service-role key in this app.

## 2. Supabase setup

1. **Auth → Providers → Email:** enable *Email* provider with email/password sign-in. Without this, password logins fail with `email_provider_disabled`. Enable *Confirm email* only if you want confirmed addresses; accounts created by the provisioning script are already confirmed.
2. **Auth → URL Configuration:** add the admin origins:
   - Site URL: `http://localhost:3000` (or your deployed console URL)
   - Redirect URLs: `http://localhost:3000/auth/callback`, plus the production equivalent.
   Google OAuth is optional; if used, the Google client must also allow the same redirect.
3. **Migrations:** apply the SQL in `../server/supabase/migrations` in filename order. The admin console adds:
   - `20261216050000_admin_console.sql` — coupons, notifications, `admin_settings`, `activity_logs`, expenses, investments, banner metadata, purchase payment fields, RLS.
   - `20261216060000_simple_pin_inventory.sql` — single-PIN inventory helpers.
   - `20261216070000_super_admin_role.sql` — allows the `super_admin` value in the `users.role` check constraint.

   If `db.<project-ref>.supabase.co` does not resolve from your network, use the pooler host (`aws-1-<region>.pooler.supabase.com:6543`) with user `postgres.<project-ref>`.

## 3. Provision an admin account

The storefront creates new profiles as `customer`, so admin accounts must be created explicitly. Run the script from the server folder (it reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from `server/.env`):

```bash
node scripts/provision-admin.mjs \
  --email you@example.com \
  --password 'StrongPassword!23' \
  --name 'Your Name' \
  --role super_admin
```

Use `--role admin` for a standard operator. Re-running the command for an existing email promotes/updates that account, so it doubles as a password reset. Flags can also be supplied through `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`, `ADMIN_ROLE`.

## 4. Run locally

Start the API first:

```bash
cd ../server
npm install
npm run build
npm run start:prod        # http://localhost:5000
```

Then the console:

```bash
npm install
npm run dev               # http://localhost:3000
```

Production check:

```bash
npm run build
npm run start
```

Optional quality gates: `npx tsc --noEmit`, `npm run lint`.

## 5. API contract notes

- All requests send `Authorization: Bearer <supabase-access-token>`; `lib/api.ts` attaches it and signs the user out on `401`.
- Base URL comes from `NEXT_PUBLIC_API_URL`.
- Money is BDT. Server responses use snake_case; finance/settings endpoints accept camelCase payloads.
- `GET /users/me` is the gate: it returns the caller's role and name, and the dashboard layout rejects anything that is not `admin`/`super_admin`.
- Filters are debounced client-side; lists are paginated and support search/category/status/date filters.
- CSV export is generated in the browser from the currently loaded rows.

## 6. Project layout

```
app/
  (dashboard)/          role-gated console pages (thin server page + *Client.tsx)
  auth/callback/        Supabase OAuth code exchange
  login/                sign-in screen
components/
  shell/                AppShell, sidebar nav config, admin context
  ui/                   Icon, Modal, Primitives, Charts, Toast
lib/
  api.ts                apiFetch, query builder, hooks, CSV helpers
  types.ts              shared response models
  supabase/             browser/server clients and middleware proxy
proxy.ts                session refresh + route guard
```

## 7. Security done for you

- Route protection happens in `proxy.ts` and again in `app/(dashboard)/layout.tsx` (defense in depth); the API independently enforces roles through `RolesGuard`.
- `super_admin` satisfies `admin`-only endpoints; `super_admin`-only endpoints reject `admin`.
- Deleted or suspended admins lose access immediately (the profile status is re-checked on every session refresh).
- The service-role key is never exposed; all privileged writes go through the NestJS API.
