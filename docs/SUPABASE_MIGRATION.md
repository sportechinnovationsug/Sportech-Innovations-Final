# Sportech Innovations: moving the backend from Firebase to Supabase

Status: **this repository now builds the site on Supabase.** Production builds use Supabase (`.env.production`), and the Cloudflare worker is configured for it (`wrangler.jsonc`, worker `sportech-innovations-final`).
**Decided: fresh start.** No Firebase data is copied; people register again. Firebase and the original `sportech-education` repository and worker are left untouched as a backup.
What is left is done in your Cloudflare and Supabase dashboards: see section 9.

---

## 1. What was built

| Part | Where | What it does |
|---|---|---|
| Database schema | `supabase/migrations/2026121700000{1..7}_*.sql` | 42 tables, one per Firestore collection or subcollection, in 7 migrations (foundation, identity, Education, Podcast, Shop, platform/CMS, API/realtime/storage). |
| Security | same files | Row Level Security on **every** table (the migration refuses to finish otherwise): 126 policies, 20 guard triggers and 39 private helper functions that copy `firestore.rules`. |
| Server functions | same files | `place_order` (Shop checkout), `get_public_certificate`, `get_public_transcript`, `resolve_educator_username`, `health`. |
| Data layer for the app | `src/backend/supabase/` | Connection settings (`client.ts`), the collection-to-table registry (`tables.ts`), field-name conversion (`mapper.ts`), error-code compatibility (`errors.ts`) and Firestore-style reads, writes and live listeners (`repository.ts`). |
| Switch | `VITE_BACKEND_PROVIDER` | `firebase` (default) or `supabase`. |
| Data migration | `scripts/migration/` | `export-firestore.mjs` (read-only Firebase export) and `import-to-supabase.ts` (re-runnable import). |
| Tests | `supabase/tests/database/`, `tests/supabaseSchemaCoverage.test.ts`, `tests/integration/` | 43 database security tests, a column-coverage test, and end-to-end tests for sign-in, platform content, Education, Podcast and Shop. |

### Design decisions

- **Ids are kept.** Every table keeps its Firestore document id as a text primary key. Links, QR codes, `verificationId`s and order numbers keep working.
- **Users keep their Firebase user id.** Supabase gives each account a new internal id. The old Firebase uid is stored in `profiles.app_uid`, and the app keeps using it as `uid`. Enrolments, progress, orders and certificates therefore still point at the right person. This also keeps certificate and transcript fingerprints valid, because they are signed over `userId` and `issuedAt`. `issued_at` is stored as text so it round-trips byte for byte.
- **Fields.** Each Firestore field becomes a real typed column, renamed from camelCase to snake_case (`displayName` becomes `display_name`). Nested data (lesson topics, quiz questions, order items) is stored as `jsonb`.
- **Unexpected fields are kept.** Where Firestore rules had no field whitelist, any field without a column goes into an `extra` column instead of being lost.
- **Security matches today's rules, weaknesses included.** The rules copy today's Firestore rules exactly, so the move changes no behaviour. Known weaknesses from the roadmap are copied on purpose and marked `PARITY GAP (S1-xx)` in the SQL, so they can be fixed one at a time later.
- **One deliberate improvement: Shop checkout.** Postgres needs a server function for this anyway, so `place_order` now:
  - reads prices and the delivery fee from the database and ignores the prices the browser sends;
  - locks the products while it checks stock;
  - reduces stock in the same transaction.

  Customers can no longer write orders or stock directly. This closes roadmap issues S2 (client-priced orders) and S3 (anyone can drain stock).
- **Live updates.** Supabase Realtime is on for the 15 tables the app listens to today (live classes, Podcast, CMS). Other tables are read on demand, as now.
- **File storage.** Storage buckets (`public-media`, `avatars`, `course-materials`, `submissions`) are ready with access rules but are not used yet. Images stay as they are stored today, so nothing changes.

### Remaining weaknesses copied from Firebase (fixed later, see `docs/IMPLEMENTATION_ROADMAP.md`)

| Ref | Kept as today |
|---|---|
| S1-04 | Any active admin can read all enquiries and error reports. |
| S1-05 | Education admins can edit Innovations pages, branding, logos and news. |
| S1-06 | An admin with no assigned platforms counts as an Education admin. |
| S1-07 | Draft podcast episodes are publicly readable. |
| S1-08 | Any educator can read all progress records and all learner profiles. |
| S1-12 | A paid course is unlocked by a self-declared payment amount. |
| S1-13 | Learners can issue their own certificate. |
| S4-01 / S4-03 | Any educator can author podcast episodes; moderation fields are not validated. |

---

## 2. Behaviour differences users may notice

| Area | Firebase today | Supabase | Notes |
|---|---|---|---|
| Google sign-in | Pop-up window | Full-page redirect to Google and back | The app remembers which service and role the sign-in was for and finishes it on return, including the 2-step code. |
| Password reset | Firebase's own web page | An in-app "Choose a new password" screen | With the templates in `supabase/templates/` the link works on any device. Without them (Supabase's default email) it must be opened in the same browser that asked for it. The free plan only allows custom templates once your own SMTP sender is set up. |
| Deleting your own account | Browser call | `delete_own_account()` database function | Same checks first (password or recent Google sign-in); the owner account can never be deleted. |
| Email confirmation | The app works before confirming; some actions check `emailVerified` | **Decided: confirmation required.** After registering, people see "Verify Your Email" and must open the link before their first sign-in. Their registration choices (name, academy, learner focus) are kept with the account and applied when the profile is created at that first sign-in. Signing in before confirming brings back the "Verify Your Email" screen with a Resend button. | Cloud already has **Confirm email** ON; local `supabase/config.jsonc` matches. |
| Two-step verification (TOTP) | Works | Works | Firebase does not export authenticator secrets, so existing users with 2-step verification turn it on again once. |
| Existing passwords | — | Kept | Verified locally with Firebase's password format. |
| Emails (verification, reset) | Sent by Firebase | Sent by Supabase | The free built-in sender only delivers a few emails per hour, so production needs your own SMTP (question 7). |

Everything else (pages, roles, admin screens, prices, certificates, live classes) is intended to work exactly as now.

---

### Sign-in step: status

**Email confirmation flow (tested in a browser against local Supabase with confirmation on):** register → "Verify Your Email" screen → Resend sends a new link → "I've Verified My Email" opens the sign-in form with the address filled in → signing in before confirming returns to the verify screen → opening the link (also on another browser) confirms and signs in → the profile is created with the chosen academy and learner focus.


The app now reaches its backend through `src/backend/compat/`:
- `auth.ts` is a Firebase-Auth-compatible layer;
- `firestore.ts` is a Firestore-compatible layer;
- `app.ts` and `instances.ts` provide the matching `initializeApp` and `auth`/`db` objects.

With `VITE_BACKEND_PROVIDER=firebase` (the default) each export **is** the Firebase function, so nothing changes. With `supabase`, the same calls go to Supabase.

**Tested in a real browser against the local Supabase:**
- register;
- sign out and sign in;
- a wrong password shows the correct message;
- the session survives a page reload;
- password reset requested in one browser and completed in another;
- a reused reset link is refused.

**Tested through the app's own functions** (`tests/integration/supabaseAuthCompat.integration.test.ts`):
- duplicate email;
- profile create and merge;
- self-promotion blocked;
- 2-step verification enrol and sign-in with real authenticator codes;
- re-authentication;
- password change;
- admin creating a staff account without being signed out;
- deleting your own account.

**Server and hosting changes:**
- `server.ts` and `worker.ts` now accept Supabase sign-in tokens (`verifyAppIdToken`). This needs `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` on the server (or the `VITE_` versions for `server.ts`).
- The Content Security Policy allows `*.supabase.co`.

**Cloud project settings still to apply** (Authentication settings):
- the two email templates from `supabase/templates/`. Supabase only allows this after custom SMTP is set up (Authentication → Emails → SMTP Settings);
- your live site address in Site URL and Redirect URLs.

"Confirm email" stays ON: you chose to require confirmation. Supabase's "Allow unverified email sign-ins" was tested on the cloud project: it does not let unconfirmed users sign in with a password, so it was switched back off.

## 3. Information I need from you

Please collect these. The **public** items (1–3) you can paste into the chat.
**Never paste the secret key, database password or Firebase service-account file into the chat.** Section 5 explains how to handle them.

| # | Item | Secret? | Needed for |
|---|---|---|---|
| 1 | Project URL (`https://<ref>.supabase.co`) | No | App and scripts |
| 2 | Project ref (the `<ref>` part) | No | Linking the CLI |
| 3 | Publishable key (`sb_publishable_...`), or the legacy `anon` key | No (protected by RLS) | App |
| 4 | Secret key (`sb_secret_...`), or the legacy `service_role` key | **Yes** | Import script only |
| 5 | Database password | **Yes** | Applying the schema |
| 6 | ~~Decision: Confirm email ON or OFF?~~ **Decided: ON (confirmation required).** | — | Auth settings |
| 7 | SMTP details for your sending address (e.g. Google Workspace, Zoho, Brevo, Resend) | **Yes** | Production emails |
| 8 | Google OAuth Client ID and Client secret | Secret is secret | Google sign-in |
| 9 | Your live domain(s), e.g. `https://sportechinnovations.com` | No | Redirect URLs |
| 10 | Firebase password hash parameters (4 values) | **Yes** | Keeping users' passwords |
| 11 | Firebase service-account JSON | **Yes** | Exporting data |
| 12 | Does the current Firebase project hold **real** users, orders or enrolments? | — | Cutover planning |
| 13 | One Supabase project for now, or separate **staging** and **production**? (Recommended: two) | — | Setup |

---

## 4. Where to find each item on supabase.com

Dashboard layout as of late 2026. If a label has moved, use the search box (Ctrl/⌘ K) in the dashboard.

### A. Create the project (if not done)
1. Go to **https://supabase.com/dashboard** and sign in.
2. Click **New project** and choose your organization.
3. **Name:** `sportech-innovations-final` (and later `sportech-innovations-staging`).
4. **Database password:** click **Generate a password** and save it in a password manager. This is **item 5**.
5. **Region:** choose the one closest to Uganda, which is usually **West EU (Ireland)** or **Central EU (Frankfurt)**. `eu-west` normally has the lowest latency to East Africa. The region cannot be changed later.
6. **Plan:** Free is enough for testing. For launch, use **Pro**: it adds daily backups, no project pausing after a week of inactivity, and larger limits.
7. Click **Create new project** and wait about 2 minutes.

### B. Project URL and ref (items 1–2)
- Open the project. The browser address is `https://supabase.com/dashboard/project/<ref>`; that `<ref>` is **item 2**.
- **Project Settings** (gear icon, bottom left) → **Data API**: **Project URL** is **item 1**.
- (Also shown under **Project Settings → General → Project ID**.)

### C. API keys (items 3–4)
- **Project Settings → API Keys**.
- **Publishable key** (`sb_publishable_...`) is **item 3**. Copy it.
- **Secret keys**: click **Reveal** on the default secret key (`sb_secret_...`). That is **item 4**. Keep it private.
- If the page only shows the **Legacy API keys** tab, use `anon public` for item 3 and `service_role` for item 4.

### D. Database connection (item 5)
- Click **Connect** in the top bar of the project.
- **Direct connection** is IPv6-only. If your network has no IPv6, use **Session pooler** instead.
- The password is the one from step A4. Forgotten it? Go to **Project Settings → Database → Reset database password**.

### E. Authentication settings (items 6, 7, 9)
1. **Authentication → URL Configuration**
   - **Site URL:** your live address (item 9), e.g. `https://sportechinnovations.com`.
   - **Redirect URLs:** add every address the app runs on, e.g. `https://sportechinnovations.com/**`, `https://www.sportechinnovations.com/**`, `http://localhost:3000/**`.
2. **Authentication → Sign In / Providers → Email**
   - Enable the Email provider.
   - **Confirm email:** ON (decided).
   - **Secure email change:** ON.
   - Under password settings: minimum length 8 or more.
3. **Authentication → Emails → SMTP Settings**
   - Turn on **Enable custom SMTP** and enter host, port, username, password, sender email and sender name "Sportech Innovations" (item 7).
4. **Authentication → Emails → Templates:** optionally brand the confirmation and reset-password emails.
5. **Authentication → Multi-Factor:** make sure **TOTP (App Authenticator)** is enabled. It is free.
6. **Authentication → Rate Limits:** leave the defaults for now.

### F. Google sign-in (item 8)
1. **Google Cloud Console** (https://console.cloud.google.com): select (or create) the project used for Sportech.
2. **APIs & Services → OAuth consent screen:** app name "Sportech Innovations", support email, logo, your domain. Publish the app.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   - **Type:** Web application.
   - **Authorized JavaScript origins:** your domain(s) and `http://localhost:3000`.
   - **Authorized redirect URI:** `https://<ref>.supabase.co/auth/v1/callback`. The exact value is shown in Supabase under **Authentication → Sign In / Providers → Google → Callback URL**.
4. Copy the **Client ID** and **Client secret**, then paste them into **Supabase → Authentication → Sign In / Providers → Google** and turn it on.

### G. Firebase items for the data move (items 10–11)
- **Password hash parameters (item 10):**
  1. **Firebase Console → Authentication → Users** tab.
  2. Click the **⋮** menu above the user list, then **Password hash parameters**.
  3. Note `base64_signer_key`, `base64_salt_separator`, `rounds` and `mem_cost`.
- **Service account (item 11):**
  1. **Firebase Console → ⚙ Project settings → Service accounts → Generate new private key**.
  2. Save the file **outside** the project folder. It gives full access to Firebase, so delete it after the move.
  3. In Google Cloud IAM, give that service account the **Firebase Authentication Admin** role. Without it, password hashes are not exported.

---

## 5. Applying the backend to your Supabase project

This cloud session cannot reach `supabase.co` directly, and secrets should not go through chat. Choose **one** way.

### Option 1: from your computer (recommended)
Install Node.js 20+ and Git, then clone the repository and switch to the branch `claude/ecstatic-cray-luvixs`.

```bash
npm install --legacy-peer-deps
```

```bash
npx supabase login
```

```bash
npx supabase link --project-ref <your-ref>
```

```bash
npx supabase db push
```

`link` asks for the database password (item 5). `db push` applies the 7 migrations in order and shows them before applying.

### Option 2: no installation (Dashboard SQL Editor)
1. In Supabase open **SQL Editor → New query**.
2. Paste the full contents of `supabase/migrations/20261217000001_foundation.sql` and click **Run**.
3. Repeat for files `...02` to `...07`, **in order**. Each must say "Success" before you run the next.

### Check it worked
- **Table Editor:** you should see 42 tables, each marked "RLS enabled".
- **SQL Editor:** run `select public.health();`. It should return `ok`.
- **Advisors → Security Advisor:** there should be no errors (the only expected warnings concern Supabase's own extensions).

---

## 6. Moving the data (once the schema is applied)

1. **Export from Firebase** (read-only; nothing in Firebase changes):
   ```bash
   GOOGLE_APPLICATION_CREDENTIALS=/safe/place/service-account.json npm run migrate:export
   ```
   This writes `migration-data/`, which git ignores. It contains personal data: keep it private.
2. **Rehearse on staging first.** Put these in your shell or a local `.env.local`, never committed:
   ```bash
   SUPABASE_URL=https://<staging-ref>.supabase.co SUPABASE_SECRET_KEY=sb_secret_... FIREBASE_HASH_SIGNER_KEY=... FIREBASE_HASH_SALT_SEPARATOR=... FIREBASE_HASH_ROUNDS=8 FIREBASE_HASH_MEM_COST=14 npm run migrate:import -- --dry-run
   ```
   Then run it again without `--dry-run`. The script is safe to re-run: users are matched by email and rows by id.
3. **Read `migration-data/import-report.json`.** It lists:
   - any row that failed and why;
   - any collection that has no table;
   - users with no email;
   - users who must turn 2-step verification on again.
4. **Spot-check:**
   - sign in as a test learner with their **old password**;
   - check a certificate on the public verify page;
   - check an order in the admin Shop screen.

---

### Copying only the Sportech Innovations content

You can move the public platform content on its own, before any accounts:

```bash
GOOGLE_APPLICATION_CREDENTIALS=/safe/place/service-account.json npm run migrate:export
SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=sb_secret_... npm run migrate:import -- --only platform --dry-run
SUPABASE_URL=https://<ref>.supabase.co SUPABASE_SECRET_KEY=sb_secret_... npm run migrate:import -- --only platform
```

`--only platform` loads page text, branding, menu, Innovations services, newsroom, company pages and partner/sport logos. It loads **no** accounts, enquiries, error reports, or Education, Podcast or Shop data. Safe to re-run (rows are matched by id). Until it is run, the Supabase project is empty and the site shows its built-in default content, exactly as it did with an empty Firebase.

### Platform content step: status

No app code needed changing: the Innovations pages and admin screens already call the shared data layer, which on Supabase talks to the tables built for them. What was verified:

- **Automated test** (`tests/integration/supabasePlatformContent.integration.test.ts`), using the app's own `educationService` functions, on the local stack **and on the cloud project** (6/6 local, 5/5 cloud; the company-pages check needs direct database access, so it runs locally only):
  - a visitor reads all content and sends an enquiry; a visitor cannot change content;
  - an Innovations admin saves page text, menu items, newsroom categories and articles, branding, partner and sport logos, restores the default menu and reads enquiries;
  - an open page receives an edit live, without reloading;
  - only the super admin can edit company pages;
  - a Shop admin cannot change the Innovations menu, page text or branding.
- **Browser** (local Supabase): the home page loads from Supabase with no errors; an edit saved by someone else appears on the open page by itself, and stays after reloading.
- **Import** `--only platform` (local, sample data): content loaded; accounts, orders and enquiries skipped.
- The test removes everything it creates; the cloud project was left with 0 users and 0 content rows.

**Unchanged on purpose (fixed later in the roadmap, task S1-05):** as in Firebase today, Education admins can still edit the Innovations page text, branding, newsroom and logos.

**Not checked in a browser:** the admin console itself. Its buttons call the same functions the automated test covers.

### Education step: status

No app or database changes were needed: Education's screens already go through the shared data layer, and the database rules built earlier match the app's behaviour. What was verified:

- **Automated test** (`tests/integration/supabaseEducation.integration.test.ts`), using the app's own `educationService` functions, **13/13 on the local stack and 13/13 on the cloud project**:
  - an Education admin publishes a course with units; visitors see it; learners and Shop admins cannot change it;
  - a learner enrols in a free course and completes both units;
  - an educator's assignment waits for admin approval, then the learner submits and the educator grades; other learners and visitors cannot see the work;
  - a learner's question gets an educator reply, which waits for admin approval before the learner sees it;
  - a live lecture is scheduled; the learner joins and the chat updates live;
  - the learner earns a certificate and an academic transcript; anyone can verify both on the public check; an Education admin can revoke and reinstate the certificate and the public check follows;
  - a paid course: the learner buys selected units and only those unlock;
  - an educator's username is found before sign-in (username sign-in);
  - a Shop admin cannot see enrolments, progress, submissions or certificates.
- **Browser** (local Supabase): a learner signed in, found the course, enrolled, opened the dashboard, entered Unit 1 and marked it complete; enrolment and progress were saved, with no errors or refused requests.
- The test removes everything it creates; the cloud project was left with 0 users and 0 Education rows.

**Unchanged on purpose (fixed later in the roadmap):** as on Firebase today, paid enrolments record the amount the browser reports (S1-12), learners issue their own certificate when the app says all units are complete (S1-13), and any educator can read all progress records (S1-08).

**Noticed, not a backend issue:** for a signed-in learner, the course catalogue may start with a filter that hides some courses until "Show All Courses" is pressed. This happens on Firebase too.

### Podcast step: status

No app or database changes were needed: every Podcast screen (the public page, the episode player and chat, the showcase, and the Podcast admin and educator tabs) goes through `sportechTalksService.ts`, which already uses the shared data layer. What was verified:

- **Automated test** (`tests/integration/supabasePodcast.integration.test.ts`), using the app's own `sportechTalksService` functions, **11/11 on the local stack and 11/11 on the cloud project** (3 cloud runs in a row):
  - a Podcast admin publishes an episode (language, series, season/episode, tags, target apps all stored) and keeps another as a draft; visitors see the published one and not the draft;
  - visitors, learners, Shop admins and other educators cannot change or delete episodes;
  - the admin takes the episode live; an open episode page follows without reloading, and the start time is recorded;
  - a learner asks a question and an open chat receives it live; learners cannot post highlights, post in someone else's name or pin messages; visitors cannot post;
  - the admin pins and answers the question and posts a highlight; another learner cannot delete the question, its author can;
  - the admin publishes a video highlight (with its buttons) and a poster for the showcase; an open page receives them live; the draft poster stays hidden until published; learners and Shop admins cannot change them;
  - an educator authors and updates an episode of their own, cannot put someone else's name on one, and other educators cannot change it;
  - the admin ends the episode with a recording and deletes it; its chat is deleted with it.
- **Browser** (local Supabase): a signed-in learner activated Podcast access, saw the episode, and the page switched to "1 LIVE NOW" / "LIVE ON YOUTUBE" by itself when the episode went live; no errors from the app and no refused requests.
- The test removes everything it creates; the cloud project was left with 0 users and 0 Podcast rows.

**Test note:** a live listener needs about 3 seconds to connect after the page first loads. The test waits for that before making changes, as the Education test does. In the app, the person watching and the admin are in different browsers, so this does not affect users.

**Unchanged on purpose (fixed later in the roadmap):** as on Firebase today, draft episodes can be read by anyone who asks for them (S1-07), any educator can author episodes (S4-01), and pin/answer updates are not field-checked (S4-03).

### Shop step: status

**One app change.** On Supabase, checkout (`placeShopOrder` in `src/services/shop/shopProductsService.ts`) now calls the database function `place_order` instead of the Firestore-style transaction. The old way could not work on Supabase: customers are not allowed to change product stock themselves. `place_order` re-prices every line and the delivery fee from the catalogue, checks stock and reduces it in one transaction, and returns the stored order. `placeShopOrder` now returns that stored order (on Firebase, the same order it saved), and the "Order Confirmed" screen (`ShopCheckoutModal.tsx`) shows it, so the receipt always matches what was recorded. With `VITE_BACKEND_PROVIDER=firebase` checkout behaves exactly as before.

What was verified:

- **Automated test** (`tests/integration/supabaseShop.integration.test.ts`), using the app's own Shop functions, **12/12 on the local stack and 12/12 on the cloud project** (3 cloud runs in a row):
  - a Shop admin adds products (with sizes) and a pickup point; visitors browse the catalogue, filter by sport and see the pickup points;
  - customers, a Podcast admin and visitors cannot change products, prices or stock;
  - a customer checks out with doorstep delivery: subtotal, delivery fee (zone fee) and total are correct, the chosen size is kept, and stock goes down;
  - **tampered prices are ignored**: a customer who sends a price of 1 is charged the catalogue price and the real delivery fee;
  - free delivery in Kampala Central over USh 250,000, and free station pickup;
  - overselling, an inactive product, a zero quantity and an empty cart are refused; no order is created and no stock changes, even for the lines that would have fitted;
  - nobody can order on someone else's behalf (refused by the app and by the database), write an order directly, or order without signing in;
  - customers see only their own orders, newest first; another customer and a Podcast admin see none of them; the Shop admin sees all;
  - the Shop admin updates fulfilment (the customer sees the new status) and customers cannot; the admin restocks, removes a product and closes a pickup point.
- **Browser** (local Supabase): a signed-in customer added a product to the bag, filled in the checkout and placed the order. The screen showed "Order Confirmed & Queued" with total USh 185,000; the database stored the same total, and stock went from 5 to 4. No refused requests.
- **Whole suite:** all integration tests (sign-in, platform content, Education, Podcast, Shop) pass together locally, 63/63.
- The tests remove everything they create; the cloud project was left with 0 users, 0 products and 0 orders.

**Closed by this step:** roadmap issues S2 (the browser decided prices) and S3 (anyone could drain stock), once the switch to Supabase is made.

**Noticed, not changed:** the Shop keeps the orders placed in the current browser tab in memory, and the admin order list merges them in, even after a sign-out in that tab. The list is only shown to Shop admins, and Firebase behaves the same.

## 7. Local development and tests (for developers)

```bash
npm run supabase:start
```

```bash
npm run supabase:reset
```

```bash
npm run supabase:test
```

```bash
npm run test:supabase-it
```

```bash
npm run supabase:types
```

Respectively: start the local Supabase in Docker, rebuild the database from the migrations, run the 43 security tests, run the end-to-end API test, and regenerate the column list after a schema change.

Rules for future schema changes: never edit an applied migration. Add a new file with `npx supabase migration new <name>`, then run `npm run supabase:types` and the tests.

---

## 8. Cutover plan (after your go-ahead)

The live app still runs on Firebase. Each step below is separate and can be reversed by setting `VITE_BACKEND_PROVIDER=firebase`.

1. **Authentication** (`AuthContext.tsx`, `AuthModal`). Everything depends on this. **Done and tested** (see "Sign-in step: status").
2. **Platform and CMS:** site content, branding, logos, news, company pages, enquiries, error reports. **Done and tested** (see "Platform content step: status").
3. **Sportech Education** (`educationService.ts`, the largest part). **Done and tested** (see "Education step: status").
4. **Sportech Podcast** (`sportechTalksService.ts`). **Done and tested** (see "Podcast step: status").
5. **Sportech Shop:** checkout switches to `place_order`. **Done and tested** (see "Shop step: status").
6. **Switch (fresh start, decided):** no data is copied. Production builds of this repository use Supabase, and the site is served by a **new** Cloudflare worker, `sportech-innovations-final`; the domain then moves to it. **Done in the repository and tested; the Cloudflare and Supabase dashboard steps are in section 9.** The old site (Cloudflare worker `sportech-education-ug-v1`, built from the `sportech-education` repository) keeps running on Firebase until the domain moves, and stays as a fallback after.

Each step is tested on staging with the existing test suite plus a manual run-through of that service before going further. A change to one service does not touch the others' code or tables.

---

## 9. Going live on Supabase (fresh start)

### What was changed in this repository

| File | Change |
|---|---|
| `.env.production` (committed on purpose) | Production builds use Supabase: `VITE_BACKEND_PROVIDER="supabase"`, the project URL and the publishable key. All three are public values that end up in the browser anyway. **Never put secrets here.** |
| `wrangler.jsonc` | Worker renamed to `sportech-innovations-final` (a new worker, so the old one is untouched). `vars` carries the public `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, which the worker uses to check sign-in tokens on `/api` requests. |
| `.npmrc` | `legacy-peer-deps=true`, so the clean install in Cloudflare's build works (tested with `npm ci`). |
| `src/utils/siteOrigin.ts` (new), `certificateConfig.ts`, `transcriptConfig.ts`, `shareHelpers.ts` | Certificate and transcript verification links, QR codes and share cards use the address of the page the visitor is on; the fallback is the workers.dev address, and share cards show that address instead of the old domain names. **When the site moves to its own domain, change `PUBLIC_SITE_ORIGIN` in `src/utils/siteOrigin.ts`.** |
| `src/services/youtubeLiveService.ts`, `src/utils/runtimeMonitor.ts`, `src/utils/securityHeaders.ts`, `public/_headers`, `src/utils/backendSecurity.ts` | The fallback address for the worker's API is the new worker. Both worker addresses are trusted API origins. |

**Supabase project settings changed:**
- **Site URL:** `https://sportech-innovations-final.sportechinnovationsug.workers.dev` (while the site uses its workers.dev address; change it back to `https://sportecheducation.org` when the domain moves).
- **Redirect URLs:** `https://sportecheducation.org/**`, `https://www.sportecheducation.org/**`, `https://sportech-innovations-final.sportechinnovationsug.workers.dev/**` and localhost.
- **Minimum password length:** 8.
- **Email confirmation:** still required.

**Tested:**
- **Build and install:** a clean `npm ci` and the production build both work, and the build talks to Supabase.
- **Worker:** the build ran in Cloudflare's worker runtime (`wrangler dev`) against the cloud project.
- **Browser:**
  - the home page loaded for a visitor;
  - a signed-in learner opened Education, Podcast and Shop;
  - the worker accepted a Supabase sign-in token on `/api/error-report`;
  - **the browser contacted no Firebase service at all**, only Supabase.
- **Unit tests:** all 122 pass.
- **Cleanup:** the temporary test account was deleted, and the cloud project is empty.

### Your steps, in order

**A. Before launch (needed for sign-ups to work for more than a couple of people)**
1. **Email sender (SMTP): done 18 Dec 2026.**
   - **Sender:** Gmail, sportechinnovationsug@gmail.com, as "Sportech Innovations", through `smtp.gmail.com:465` with a Gmail app password (stored only in Supabase).
   - **Limits:** 100 emails per hour, and at most one email per person every 60 seconds.
   - **Templates:** the branded confirmation and password-reset templates from `supabase/templates/` are installed; their links work on any device.
   - **Site URL:** the workers.dev address while the site lives there.
   - **When the domain moves:** switch to a sender on that domain (e.g. noreply@sportecheducation.org through Brevo or Resend) and change the Site URL.
2. **Google sign-in** (optional; until then the Google button shows an error). Follow section 4F, then turn on Supabase → Authentication → Sign In / Providers → **Google**. Add `https://sportecheducation.org` and the new workers.dev address as authorized JavaScript origins in Google Cloud.

**B. Create the new Cloudflare worker from this repository**
1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository**.
2. Choose GitHub, account `sportechinnovationsug`, repository **Sportech-Innovations-Final**. If it is not listed, allow the Cloudflare GitHub app to see that repository.
3. Settings:
   - **Project name:** `sportech-innovations-final` (done: this is the name it was created with, and `wrangler.jsonc` now matches).
   - **Production branch:** `main`.
   - **Build command:** `npm run build`.
   - **Deploy command:** `npx wrangler deploy`.
   - No secrets or variables are needed: the public values are in the repository.
4. Deploy. Then open **https://sportech-innovations-final.sportechinnovationsug.workers.dev**. Its address uses your account's workers.dev subdomain, the same one as the current site.

**C. Check the new site on its workers.dev address**
1. Register with **sportechinnovationsug@gmail.com** and confirm the email. That address becomes the **super admin** automatically.
2. Sign in and open the admin console. Re-create the site content, courses, podcast episodes, products and pickup points you want to keep.
3. Register a second test account and try Education, Podcast and a Shop order.

**D. Put the domain on the new worker (the actual switch)**

`sportecheducation.org` is **not** in the Cloudflare account (checked 18 Dec 2026: the account has no domains). A Worker can only take a custom domain whose DNS Cloudflare manages, so the domain first has to be added to Cloudflare:
1. Cloudflare dashboard → **Add a domain** → `sportecheducation.org` → **Free** plan. Cloudflare copies the existing DNS records. Check that they match what your registrar shows today, especially any **MX** (email) records.
2. Cloudflare shows **two nameservers**. At the registrar where you bought the domain, replace its nameservers with those two. It can take from minutes to 24 hours. Cloudflare emails you when the domain is active.
3. Worker `sportech-innovations-final` → **Settings → Domains & Routes → Add → Custom domain**: add `sportecheducation.org`, then `www.sportecheducation.org`. If Cloudflare says a DNS record already exists for the name, delete that old A/CNAME record (it points to the old host) and add the custom domain again.
4. Open https://sportecheducation.org and sign in.

**Rolling back:** point the domain back at the old site (remove the custom domain from the new worker and restore the old DNS record). The old Firebase version keeps running as worker `sportech-education-ug-v1`. Accounts and content created on Supabase stay in Supabase.

**Note:** from now on every push to `main` of this repository deploys the live site, once step B is done.

