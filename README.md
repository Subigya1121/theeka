# Theeka.com

Construction and real-estate technology platform for Nepal. This repository contains the premium monochrome website (Phase 1) and the functional professional marketplace (Phase 2) in one React + Supabase codebase.

**Stack:** React 19 · Vite · TypeScript · Tailwind CSS 4 · React Router · Supabase (Auth, PostgreSQL, Storage, Row Level Security) · Vercel hosting.

---

## 1. What exists today

| Area | Status |
|---|---|
| Design system (six-colour monochrome palette, Manrope/Inter, pill navigation, mobile menu, footer) | Built |
| Homepage | **Hero only.** The remaining editorial sections are not built yet |
| `/construction`, `/about`, `/contact`, `/materials`, `/equipment`, `/real-estate` | Placeholder pages (honestly labelled) |
| Professional discovery `/professionals` (search, category, location, experience, availability, sort, pagination, URL-shareable filters) | Built, tested |
| Professional profile `/professionals/:id` | Built, tested |
| Customer hiring requests (`/request-service`, status tracking, cancel, reply to information requests) | Built, tested |
| Professional dashboard (5-step profile wizard, requests inbox, availability, portfolio, verification status) | Built, tested (uploads excepted, see §8) |
| Customer dashboard (overview, requests, saved professionals) | Built, tested |
| Admin dashboard (stats, verification queue and decisions, professionals, accounts, requests) | Built, tested |
| In-app notifications | Built, tested |
| Authentication screens (register, login, forgot/reset password, session guard) | Built. Real sign-up/login **not tested** (see §8) |
| Payments, email/SMS, materials, equipment, real estate, AI | Not part of this phase |

## 2. Project structure

```
theeka/
├── .env.example                 Frontend environment template (copy to .env.local)
├── vercel.json                  SPA rewrite for Vercel
├── supabase/
│   ├── migrations/              Run in order: 0001 schema, 0002 security/RLS, 0003 storage, 0004 directory search
│   ├── seed.sql                 The 14 professional categories (reference data only, no fake users)
│   └── tests/                   Local-only SQL test suite (never run on a real project)
├── tests/e2e/                   Optional browser test against a local PostgREST (see §7)
└── src/
    ├── components/              common, dashboard, forms, home, layout, navigation, professionals, ui
    ├── context/                 Auth + Toast providers and hooks
    ├── data/                    Navigation, districts of Nepal, labels
    ├── hooks/                   useAsync, useDebounced, useMyProfessional
    ├── layouts/                 MainLayout
    ├── lib/                     env checks, Supabase client, validation, formatting
    ├── pages/                   public pages, auth/, dashboard/, professionals/
    ├── routes/                  Route table and central path constants
    ├── services/                All database and storage access (one file per area)
    └── types/                   Shared TypeScript types
```

## 3. Local setup

Requirements: Node.js 20+ and npm.

```bash
npm install
cp .env.example .env.local     # then fill in the two values, see §4
npm run dev                    # http://localhost:5173
```

Without `.env.local` the site still runs. Pages that need the backend show a clear "Backend not connected" notice instead of pretending to work.

```bash
npm run build     # type-check + production build into dist/
npm run lint      # oxlint
npm run preview   # serve the production build locally
```

## 4. Supabase configuration (required for Phase 2 to work)

You need a Supabase project. None is bundled and no credentials are included in this repository.

### 4.1 Create the project and get the two public values
1. Create a project at supabase.com.
2. Open **Project Settings → API** and copy the **Project URL** and the **publishable (anon) key**.
3. Put them in `.env.local`:
   ```
   VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   ```
   **Never** put the `service_role` or secret key in any `VITE_` variable. The app refuses to start if it detects one.

### 4.2 Create the database
Open **SQL Editor** and run these files **in this order**, each as a new query:

1. `supabase/migrations/20261114000001_core_schema.sql`
2. `supabase/migrations/20261114000002_security.sql`
3. `supabase/migrations/20261114000003_storage.sql`
4. `supabase/migrations/20261114000004_directory_search.sql`
5. `supabase/seed.sql`

(With the Supabase CLI instead: `supabase link --project-ref YOUR-REF && supabase db push`, then run `seed.sql`.)

Supabase's database linter may warn that `professional_directory` is a "security definer view". That is intentional: it lets the public read a whitelist of columns of **verified** professionals only.

### 4.3 Authentication settings
In **Authentication → URL Configuration**:
- **Site URL:** your site URL (`http://localhost:5173` while developing, your Vercel domain in production).
- **Redirect URLs:** add `http://localhost:5173/login`, `http://localhost:5173/reset-password` and the same two paths on your production domain.

In **Authentication → Providers → Email:** keep "Confirm email" on for production. Supabase's built-in email sender is rate-limited; configure your own SMTP provider before launch.

### 4.4 Create the first administrator
Admin access can **only** be granted in the database, never through the app.
1. Register normally in the app, then copy your user id from **Authentication → Users**.
2. Run in the SQL Editor:
   ```sql
   insert into public.user_roles (user_id, role) values ('YOUR-USER-ID', 'admin');
   ```
3. Log out and back in. `/dashboard` now opens the admin area.

### 4.5 Storage
Migration 3 creates three buckets: `avatars` and `portfolio` (public images, 2 MB / 5 MB limits) and `verification-docs` (**private**, 10 MB). Files live under `<user-id>/<file>`; policies only let users write inside their own folder, and only admins and the owner can read verification documents.

## 5. How the main workflows work

- **Customer:** register, browse `/professionals`, open a profile, **Request a service**. The request is created as *pending*. Nothing is confirmed until the professional accepts. Customers can cancel or answer information requests.
- **Professional:** register as a professional, complete the 5-step profile (progress saves as you go), submit for review. Until an administrator approves, the profile stays private.
- **Administrator:** review the queue, inspect the profile and private documents, then approve, request more information or reject, with feedback to the professional and internal notes that professionals can never see.
- **Notifications:** new requests, status changes and verification decisions appear in the dashboard. Email and SMS are **not** enabled.

## 6. Security model (summary)

- Every table has Row Level Security. The frontend checks are a convenience only.
- Roles live in `user_roles` and cannot be written by clients. New accounts get `customer` only; signup metadata is never trusted.
- `verification_status` and review fields cannot be edited by professionals (column-level privileges). Decisions go through `review_professional()`, which requires the admin role.
- Request status changes go through `update_request_status()`, which enforces who may move a request to which state.
- Internal functions such as `notify()` are not callable by clients.
- The public directory exposes verified professionals only, with no phone or email.

## 7. Tests

**SQL / RLS suite (98 checks)**: runs on a throw-away local Postgres, no Supabase account needed.
```bash
pip install pgserver
python3 supabase/tests/run_local.py
```

**Browser end-to-end suite (88 checks)**: optional developer tool. It builds the real app, runs it in headless Chromium against a local PostgREST and Postgres with the real migrations, and exercises discovery, filters, requests, dashboards, admin review and the profile wizard.
```bash
pip install pgserver playwright && playwright install chromium
# download a PostgREST release binary, then:
POSTGREST_BIN=/path/to/postgrest python3 tests/e2e/run_e2e.py
```
`tests/e2e/` contains only synthetic test data and a throw-away local signing secret; none of it is a credential.

## 8. Known limitations (read before launch)

- **Not tested against a live Supabase project.** The tests use a local Postgres and PostgREST that mimic Supabase. Differences are possible.
- **Real authentication not tested end to end:** sign-up, email confirmation, login, password reset and session refresh use Supabase Auth, which the local test setup does not run. The forms, validation and error messages are tested against canned responses only.
- **File uploads not tested end to end** (avatar, portfolio, verification documents): the storage service is not part of the local setup. Storage policies are tested in SQL only.
- **Verification is a pilot workflow.** Approval makes a profile public with a Verified badge, so only approve once Theeka has a real way to check a person's claims. The UI says this on the relevant screens.
- A verified professional can edit their profile without triggering a new review.
- Requests with no chosen professional ("open requests") are visible to administrators only; there is no assignment workflow yet.
- A professional can read all contact details a customer put on a request sent to them.
- Notifications refresh on page load and once a minute (no realtime).
- Terms of use and privacy policy pages do not exist yet; the sign-up and submission checkboxes say so honestly.
- Phase 1 pages other than the hero are still placeholders (see §1).

## 9. Deployment (Vercel)

1. Import the repository in Vercel (framework: Vite).
2. Add the two environment variables from §4.1 under **Settings → Environment Variables**.
3. Deploy. `vercel.json` already rewrites all routes to `index.html`.
4. Add your Vercel domain to the Supabase Site URL and Redirect URLs (§4.3).

## 10. Regenerating database types (recommended next step)

The frontend uses hand-written types in `src/types`. Once the project is connected you can generate exact ones:

```bash
npx supabase gen types typescript --project-id YOUR-REF > src/types/database.ts
```
