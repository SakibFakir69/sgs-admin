# Seven Game Shop — Admin Console

Operations, finance and customer-care console for Seven Game Shop.

- **Framework:** Next.js 16 (App Router, Cache Components, Turbopack) + React 19 + Tailwind CSS v4.
- **Auth:** Supabase Auth (email/password + Google OAuth) with server-side session cookies.
- **Data:** every screen calls the existing NestJS API in `../server`; core lists and mutations use Redux Toolkit Query (caching, request deduping, polling and optimistic fast-add). This app has **no** data API routes of its own — only `/auth/callback` to finish OAuth sign-in.
- **Access:** only active, non-deleted accounts with the `admin` or `super_admin` role can enter. Everyone else is signed out and redirected to `/login`.

## Pages

| Section | Routes |
| --- | --- |
| Overview | `/` (range filters, revenue/product/order breakdowns) |
| Orders | `/orders`, `/orders/[id]` (confirm, reject, deliver, fail, history) |
| Catalog | `/games`, `/packages` |
| Payments | `/payments` (transactions, accounts, verify transaction) |
| Customers | `/customers`, `/customers/[id]` (orders, support, block/activate) |
| Support | `/support`, `/support/[id]` (reply, status) |
| Marketing | `/coupons`, `/banners`, `/notifications` |
| Reports | `/reports` (date range, revenue/profit, per-game/per-package, CSV) |
| Finance | `/finance/purchases` (supplier purchase history), `/finance/supplier-balance`, `/finance/expenses`, `/finance/investments`, `/finance/profit-loss` |
| Administration | `/admin-users`, `/activity-logs`, `/settings` |

`admin` can use the whole console. `super_admin` is required for admin-user management (`POST`/`PATCH`/`DELETE /admin/users`, password reset) and for editing `/settings`. Admins see those screens read-only.

## 1. Environment

Copy `.env.example` to `.env.local`:

```ini
NEXT_PUBLIC_API_URL=http://localhost:5000
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-or-publishable-key>
```

These are public browser values. Never put the service-role key in this app. In production set them for the build environment (Vercel env vars or `docker build --build-arg`); they are baked into the client bundle at build time.

## 2. Supabase setup

1. **Auth → Providers → Email:** enable *Email* provider with email/password sign-in. Without this, password logins fail with `email_provider_disabled`. Enable *Confirm email* only if you want confirmed addresses; accounts created by the provisioning script are already confirmed.
2. **Auth → URL Configuration:** add the admin origins:
   - Site URL: `http://localhost:3000` (or your deployed console URL)
   - Redirect URLs: `http://localhost:3000/auth/callback`, plus the production equivalent.
   Google OAuth is optional; if used, the Google client must also allow the same redirect.
3. **Migrations:** apply the SQL in `../server/supabase/migrations` in filename order. The admin console adds:
   - `20261216050000_admin_console.sql` — coupons, notifications, `admin_settings`, `activity_logs`, expenses, investments, banner metadata, RLS.
   - `20261216060000_simple_pin_inventory.sql` — legacy single-PIN inventory helpers (superseded).
   - `20261216070000_super_admin_role.sql` — allows the `super_admin` value in the `users.role` check constraint.
   - `20261216080000_simple_purchases.sql` — `purchases` supplier ledger (supplier, amount, reference, note, date).
   - `20261216090000_remove_pin_inventory.sql` — drops PIN stock tables and PIN allocation columns.
   - `20261216100000_drop_low_stock_threshold.sql` — drops the PIN-only low stock threshold setting.
   - `20261216110000_purchase_cost.sql` — adds `purchases.cost` (money spent) alongside `amount` (amount bought).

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

## 5. Deploy

`next.config.ts` uses `output: "standalone"`, so the same build runs on Vercel, a Node server, or Docker.

### Vercel (or any managed Next.js host)

1. Import this folder as the project root (build `npm run build`, output auto-detected).
2. Add environment variables for **Production and Preview**:
   ```ini
   NEXT_PUBLIC_API_URL=https://api.your-domain.com
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-or-publishable-key>
   ```
3. Deploy. `NEXT_PUBLIC_*` values are inlined during `next build`, so changing them needs a rebuild, not just a restart.
4. In Supabase → **Auth → URL Configuration**, set Site URL to the console URL and add `https://admin.your-domain.com/auth/callback`.
5. Add that origin to the API's `CORS_ORIGINS` (see below).

### Docker / VPS

```bash
docker build \
  --build-arg NEXT_PUBLIC_API_URL=https://api.your-domain.com \
  --build-arg NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=<key> \
  -t sgs-admin .
docker run -d --name sgs-admin -p 3000:3000 sgs-admin
```

Without Docker, the standalone output is enough:

```bash
npm ci
npm run build
cp -r public .next/standalone/
cp -r .next/static .next/standalone/.next/
PORT=3000 node .next/standalone/server.js
```

Run it behind nginx/Caddy with TLS rather than exposing Node directly.

### API CORS (required)

The NestJS API only accepts browser requests from the origins listed in `../server/.env`:

```ini
CORS_ORIGINS=https://admin.your-domain.com,https://shop.your-domain.com
# Optional: allow https://*.vercel.app preview deployments
CORS_ALLOW_VERCEL_PREVIEWS=true
```

Restart the API after changing it. Requests without an `Origin` header (curl, server-to-server, health checks) are always allowed. Cookies are not used, so `Access-Control-Allow-Credentials` stays off; the console sends a Bearer token in `Authorization`.

## 6. API contract notes

- All requests send `Authorization: Bearer <supabase-access-token>`; `lib/api.ts` attaches it and signs the user out on `401`.
- RTK Query (`lib/redux/api.ts`) wraps `apiFetch` as its base query. List queries cache/dedupe requests; purchases, expenses and investments add/update/delete optimistically so new rows appear instantly and roll back if the API rejects them.
- Base URL comes from `NEXT_PUBLIC_API_URL`.
- Money is BDT. Server responses use snake_case; finance/settings endpoints accept camelCase payloads.
- `GET /users/me` is the gate: it returns the caller's role and name, and the dashboard layout rejects anything that is not `admin`/`super_admin`.
- Filters are debounced client-side; lists are paginated and support search/category/status/date filters.
- CSV export is generated in the browser from the currently loaded rows.

## 7. Project layout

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
  redux/                RTK Query API + Redux store
  types.ts              shared response models
  supabase/             browser/server clients and middleware proxy
proxy.ts                session refresh + route guard
```

## 8. Security done for you

- Route protection happens in `proxy.ts` and again in `app/(dashboard)/layout.tsx` (defense in depth); the API independently enforces roles through `RolesGuard`.
- `super_admin` satisfies `admin`-only endpoints; `super_admin`-only endpoints reject `admin`.
- Deleted or suspended admins lose access immediately (the profile status is re-checked on every session refresh).
- The service-role key is never exposed; all privileged writes go through the NestJS API.
