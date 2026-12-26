# Sportech Innovations Implementation Roadmap

**Based on:** the first audit (17 Dec 2026, now only in the Git history; current audit: `docs/PRODUCTION_READINESS_AUDIT.md`), plus a follow-up check of incomplete features.
**Status:** 📋 PLAN ONLY. Nothing is implemented until you approve.

**How to read this document**
- **Task ref** `S<stage>-<nn>` (e.g. `S1-04`). Audit finding ids (E1, S3, X2 …) are given in brackets so every task traces back to evidence.
- **Complexity:** **Low** (hours to 2 days, few files), **Medium** (several days, several files, small migration), **High** (1–3 weeks, new infrastructure or a data migration).
- **Priority:** **P0** do now (blocks safe operation), **P1** required before public launch, **P2** required for a complete product, **P3** improvement.
- **Non-breaking** 🟢 means the task can be done without changing any behaviour users see today.
- **Cross-service risk** ⚠️ means the task touches something shared by more than one service (see §3).
- **Stages are themes, not strict order.** A few testing and safety tasks are deliberately pulled into Stage 1 because every later change depends on them. Execution order follows the dependencies (§4).

---

## 1. Consolidated issue register (duplicates removed)

The audit reported 34 finding ids. Several described the same root cause from different angles. They are merged into **24 unique issues** below, plus 3 newly confirmed incomplete features.

| ID | Unique issue | Merged audit ids | Type | Severity |
|---|---|---|---|---|
| I-01 | Paid courses activated by a client-declared amount; no payment | E1, X1 | Security / revenue | 🔴 Critical |
| I-02 | Learners can self-issue certificates | E2, X1 | Security / credential integrity | 🔴 Critical |
| I-03 | Shop has no payment flow | S1, X1 | Incomplete feature | 🔴 Critical |
| I-04 | Shop order prices and totals come from the browser | S2, X1 | Security / revenue | 🔴 Critical |
| I-05 | Any signed-in user can lower any product's stock to 0 | S3, X1 | Security / availability | 🔴 Critical |
| I-06 | Enquiries and error reports readable by every admin of every service | X2 | Cross-service data leak | 🟠 High |
| I-07 | Education admins hold write rights over the parent Innovations CMS and global branding | X3 | Cross-service privilege | 🟠 High |
| I-08 | One `users` document holds every service's data; Education admins read and update all of it | X4, E3 (part) | Cross-service data leak | 🟠 High |
| I-09 | Podcast drafts readable by the public | P1 | Data leak | 🟠 High |
| I-10 | Podcast authoring depends on the Education educator role; Podcast→Education access tied to Code Academy | P2, P4, X5 | Cross-service coupling | 🟠 High |
| I-11 | Educators read all learners' progress and profiles regardless of academy | E3 | Data leak | 🟠 High |
| I-12 | Admin with empty `assignedPlatforms` silently becomes an Education admin | §5 Roles | Privilege default | 🟠 High |
| I-13 | Cancelling an order never restocks; customers can't cancel | S4 | Incomplete feature | 🟠 High |
| I-14 | No trusted backend; provisioning and all business logic run in the browser; no custom claims; storage rules dead | §5 Auth/Backend, X6 | Architecture / security | 🟠 High |
| I-15 | Super admin is a hard-coded email in code and rules | X7 | Governance | 🟡 Medium |
| I-16 | Runs under the "Sportech Education" identity on an AI-Studio sandbox Firebase project; no dev/staging/prod | C2, C3 | Infrastructure | 🟠 High |
| I-17 | No CI; `npm install` fails; rules untested; tests mostly check source text | C6, §5 Testing | Quality / stability | 🟠 High |
| I-18 | No URL routing (view state + `?section=`) | C1 | Architecture | 🟠 High |
| I-19 | God files and no service boundaries (`App.tsx`, `AdminPage.tsx`, `AuthContext.tsx`, `educationService.ts`); `CartProvider` wraps the whole app | C5, C7, X8 | Architecture / stability | 🟡 Medium |
| I-20 | Two duplicate backends (`server.ts`, `worker.ts`) | C4 | Maintenance | 🟡 Medium |
| I-21 | Media stored as base64 inside Firestore across all services; Storage unused | E5, S6, §5 Files | Performance / cost | 🟡 Medium |
| I-22 | Client-written progress trusted for reporting | E4 | Integrity | 🟡 Medium |
| I-23 | Shop orders duplicated into localStorage | S5 | Data consistency | 🟡 Medium |
| I-24 | Assorted service polish: podcast message updates unvalidated (P3), Talks/Podcast naming (P5), duplicate academy pages (E6), fixed shop enums (S7), hard-coded colours and 3 header/footer implementations (§5 Design), large bundle | P3, P5, E6, S7, §5 | Quality | 🟡/⚪ |
| **I-25** | **NEW: Newsletter sign-up (all footers) only saves to the visitor's own browser (localStorage). Subscriptions are never collected.** | — | Feature not working | 🟠 High |
| **I-26** | **NEW: Live lectures use STUN only, with no TURN relay. Video fails for many learners on mobile networks and behind carrier NAT (common on Ugandan mobile networks).** | — | Feature unreliable | 🟠 High |
| **I-27** | **NEW: No transactional email (order confirmation, enrolment, enquiry replies). Only Firebase sign-in emails exist.** | — | Incomplete feature | 🟡 Medium |

### 1a. Critical security problems vs ordinary improvements
- **Critical security (must be fixed before real customers or money):** I-01, I-02, I-04, I-05, and I-06, I-07, I-08, I-09, I-11, I-12 (cross-service data and permission leaks), and I-14 (enabler for all of them).
- **Incomplete or not functioning correctly:** I-03 (shop payments), I-13 (cancellation/restock), I-25 (newsletter), I-26 (live video reliability), I-27 (emails), I-01 (paid enrolment has no real payment path), I-10 (Podcast has no role model of its own).
- **Ordinary improvements:** I-15 to I-24.

### 1b. Improvements possible without changing existing functionality 🟢
S1-01, S1-02, S1-03, S2-02, S2-03, S2-07, S2-11, S4-05, S5-03, S6-01, S6-06, S6-07, all of Stage 7 (tests), and the internal refactors S2-09 / S2-10 *when done behind the safety net of S1-02 + S1-03*.

---

## 2. Implementation roadmap

### Stage 1: Critical security and stability corrections

| Ref | Task | Service | Complexity | Priority | Depends on |
|---|---|---|---|---|---|
| S1-01 | Safety net: backup, reliable install, CI | Platform | Low | P0 | — |
| S1-02 | Firestore rules emulator test harness | All | Medium | P0 | S1-01 |
| S1-03 | Baseline end-to-end smoke tests for each service | All | Medium | P0 | S1-01 |
| S1-04 | Scope enquiries and error reports by service | All ⚠️ | Medium | P0 | S1-02 |
| S1-05 | Remove Education admin rights over Innovations CMS | Platform, Education ⚠️ | Low | P0 | S1-02 |
| S1-06 | Empty `assignedPlatforms` grants nothing | All ⚠️ | Low | P0 | S1-02 |
| S1-07 | Hide Podcast drafts from the public | Podcast | Medium | P0 | S1-02, S1-03 |
| S1-08 | Scope educators' access to progress and learner profiles | Education | Medium | P0 | S1-02 |
| S1-09 | Trusted backend foundation (Admin SDK + ID-token auth) | Platform | High | P0 | S1-01 |
| S1-10 | Server-side order placement (pricing + stock) | Shop | High | P0 | S1-09, S1-02 |
| S1-11 | Server-side order cancellation with restock | Shop | Medium | P1 | S1-10 |
| S1-12 | Paid enrolments become "pending payment" | Education | Medium | P0 | S1-02 (interim), S1-09 (final) |
| S1-13 | Server-side certificate issuance | Education | Medium | P0 | S1-09, S1-02 |

**S1-01: Safety net: backup, reliable install, CI** 🟢
- **Problem:** No backup before rule and data changes; `npm install` fails (esbuild peer conflict); no CI, so nothing stops a broken change being deployed. (I-17)
- **Solution:** Take a one-off Firestore export of the current database. Pin `esbuild` to a version compatible with Vite 8 (or remove it). Add `"packageManager"` and `test` / `typecheck` scripts to `package.json`. Add a GitHub Actions workflow that runs install → typecheck → tests → build on every push and pull request. Stop the build plugin from rewriting the tracked manual files during CI builds.
- **Files:** `package.json`, `bun.lock`, `.github/workflows/ci.yml` (new), `vite.config.ts` (manual-generation plugin), `scripts/generate-manual.mjs`.
- **Dependencies:** none.
- **Acceptance:** a backup export exists and its restore procedure is documented; `npm ci` and `bun install` both succeed; CI is green on the branch; a build leaves `git status` clean.

**S1-02: Firestore rules emulator test harness** 🟢
- **Problem:** The 1,850-line `firestore.rules` file controls the isolation of all three services, yet no test runs it. Any rule edit could silently break another service. (I-17)
- **Solution:** Add `@firebase/rules-unit-testing` with the Firestore emulator. Write tests that **record current behaviour** for each role (visitor, learner/customer, educator, Education/Podcast/Shop/Innovations admin, super admin) on every collection, following the isolation matrix in the audit. Leaky rules are captured as "currently allowed" tests, each marked with the task that will close it. Run the tests in CI.
- **Files:** `tests/rules/*.test.ts` (new), `firebase.json` (emulator config), `package.json`, CI workflow.
- **Dependencies:** S1-01.
- **Acceptance:** emulator tests run in CI; every collection in `firestore.rules` has at least one allow and one deny test for each relevant role; the current rules pass.

**S1-03: Baseline end-to-end smoke tests for each service** 🟢
- **Problem:** Nothing automated proves that Education, Podcast and Shop still work after a change. (I-17)
- **Solution:** Playwright against the Firebase emulators with seeded data. Each service gets a "happy path": Innovations landing → Education (browse → sign in → open course) → Podcast (list → play episode) → Shop (browse → add to cart → checkout to pending order) → admin console opens for each platform admin.
- **Files:** `e2e/*.spec.ts` (new), `playwright.config.ts` (new), emulator seed script, CI workflow.
- **Dependencies:** S1-01.
- **Acceptance:** smoke tests pass on the current code in CI, and each service is covered by at least one test.

**S1-04: Scope enquiries and error reports by service** ⚠️
- **Problem:** Every active admin, including Shop and Podcast admins, can read every enquiry (names, emails, phones) and every error report. Only the UI filters them. (I-06)
- **Solution:** Require `serviceId` on enquiries (already required) and add `platformId` to error reports. Map academies to `sportech-education`. Rules: an admin may read or update only documents for their assigned platforms; the super admin reads everything. Backfill `platformId` on existing error reports. Update the admin queries to filter by platform (rules are not filters).
- **Files:** `firestore.rules` (`enquiries`, `error_reports`), `src/services/educationService.ts` (`getAllEnquiries`), `src/services/errorReportService.ts`, `server.ts` / `worker.ts` `/api/error-report`, `src/pages/AdminPage.tsx` (enquiries and error-report tabs), backfill script.
- **Dependencies:** S1-02.
- **Acceptance:** rules tests show a Shop admin cannot read an Education enquiry and vice versa; each admin still sees their own platform's enquiries in the console; the super admin sees all.

**S1-05: Remove Education admin rights over Innovations CMS** ⚠️
- **Problem:** `isEducationAdmin()` grants write access to `site_content` (home/about/contact/innovations), the `global` and `sportech-innovations` branding, `news_*`, `partner_logos` and `sport_logos`. `rbac.ts` mirrors this. (I-07)
- **Solution:** Make those rules require `isInnovationsAdmin()` only. Update `hasPermission('manage_innovations_cms')` and the `canEditInnovations` / `onManageServiceCarousels` gating in `App.tsx`. **Before deploying**, list existing Education admins and explicitly grant `sportech-innovations` to those who should keep CMS access (your decision).
- **Files:** `firestore.rules`, `src/utils/rbac.ts`, `src/App.tsx`, `src/pages/AdminPage.tsx`, `src/components/admin/ServiceCarouselsAdminTab.tsx`.
- **Dependencies:** S1-02.
- **Acceptance:** rules tests show an Education-only admin is denied Innovations CMS writes; an Innovations admin is allowed; the Education admin console still works.

**S1-06: Empty `assignedPlatforms` grants nothing** ⚠️
- **Problem:** An admin record with no `assignedPlatforms` defaults to Education admin, in both the rules and `rbac.ts`. (I-12)
- **Solution:** Backfill an explicit `assignedPlatforms` on every existing admin record, then change the default to "no platform" in `adminHasPlatform`, `getAllowedAdminPlatforms` and `hasPlatformAdminAccess`.
- **Files:** `firestore.rules`, `src/utils/rbac.ts`, `src/components/admin/AdminAccountsTab.tsx` (make the field required), backfill script.
- **Dependencies:** S1-02.
- **Acceptance:** every admin record has an explicit list; a test admin with an empty list gets no admin access; existing admins keep their access.

**S1-07: Hide Podcast drafts from the public**
- **Problem:** `sportech_talks` and `sportech_talk_showcase` allow anyone to `get` and `list` regardless of `publicationStatus`. (I-09)
- **Solution:** Rules: public reads require `publicationStatus == 'published'`; podcast staff and the owner can read drafts. Public queries in `sportechTalksService` must add `where('publicationStatus','==','published')`, or they will start failing. Staff queries stay unfiltered.
- **Files:** `firestore.rules`, `src/services/sportechTalksService.ts`, `src/pages/SportechTalksPage.tsx`, `src/components/talks/*`, `src/components/admin/SportechTalksAdminTab.tsx`.
- **Dependencies:** S1-02, S1-03 (Podcast smoke test must stay green).
- **Acceptance:** a visitor cannot read a draft directly; published episodes, deep links (`?talk=`) and showcase still work; admins still see drafts in the studio.

**S1-08: Scope educators' access to progress and learner profiles**
- **Problem:** Any educator can read every learner's `progress` and every learner `users` profile, including Shop customers' delivery details. (I-11, part of I-08)
- **Solution:** `progress`: educators read only records whose `serviceId` is in their assigned academies (add `serviceId` to progress documents if it is missing, and backfill from the course). `users`: limit educator reads to learners enrolled in their academies, or remove educator profile reads and serve cohort data from enrolments. Final fix comes with the profile split in S2-12.
- **Files:** `firestore.rules`, `src/utils/learningSessionTracker.ts`, `src/services/educationService.ts` (progress writes and cohort queries), `src/components/admin/LearnerProgressReportingTab.tsx`, `src/components/educator/GradingConsoleTab.tsx`, backfill script.
- **Dependencies:** S1-02.
- **Acceptance:** an educator assigned to Code Academy cannot read Coach Education progress; grading and progress reports still work for their own academy.

**S1-09: Trusted backend foundation**
- **Problem:** All money, credential and provisioning logic runs in the browser, so the rules cannot verify prices, payments or completion. (I-14)
- **Solution:** Stand up **one** trusted backend with the Firebase Admin SDK. Recommended: **Cloud Functions for Firebase**, which shares the Firebase project, its triggers and secrets. Alternative: the existing Cloudflare Worker with the Admin REST APIs. Include ID-token verification middleware, a structured error model, and rate limiting. No business endpoints yet; they arrive in S1-10, S1-12 and S1-13.
- **Files:** `functions/` (new) or `worker.ts`, `src/utils/serverAuthGuard.ts`, `src/firebase/config.ts` (client helper for calling functions), `firebase.json`.
- **Dependencies:** S1-01. **Decision needed:** Cloud Functions vs Worker.
- **Acceptance:** a test endpoint rejects calls without a valid Firebase ID token and accepts valid ones; it is deployed and runs in the emulator in CI.

**S1-10: Server-side order placement**
- **Problem:** The browser decides prices and totals; any customer can zero out stock. (I-04, I-05)
- **Solution:** A `placeOrder` function that takes `[{productId, quantity}]` plus delivery or pickup details. In a transaction it re-reads products, checks they are active, checks stock, calculates the subtotal, delivery fee and total on the server, decrements stock, and writes the order (`orderStatus: 'pending'`, `paymentStatus: 'unpaid'`). Rules: remove the customer stock-decrement path on `products` and the client `create` on `orders` (order creation is server-only). Migrate the existing order `items` from a JSON string to a structured list.
- **Files:** `functions/shop/placeOrder.ts` (new), `firestore.rules` (`products`, `orders`), `src/services/shop/shopProductsService.ts` (`placeShopOrder`), `src/components/shop/ShopCheckoutModal.tsx`, `src/types/index.ts` (`ShopOrder`).
- **Dependencies:** S1-09, S1-02.
- **Acceptance:** rules tests show customers cannot change stock or create orders directly; a tampered price in the request is ignored and the order total equals the server calculation; the checkout smoke test passes; Education and Podcast smoke tests are unaffected.

**S1-11: Server-side order cancellation with restock**
- **Problem:** Cancelling never restores stock; customers can't cancel. (I-13)
- **Solution:** A `cancelOrder` function (by the customer while `pending`; by a Shop admin at any status before `dispatched`) that restocks in a transaction. Admin status changes go through a function so that `cancelled` always restocks.
- **Files:** `functions/shop/cancelOrder.ts`, `functions/shop/updateOrderStatus.ts`, `firestore.rules` (`orders` update), `src/components/shop/ShopAdminWorkspace.tsx`, `src/components/shop/ShopAthleteDashboard.tsx`.
- **Dependencies:** S1-10.
- **Acceptance:** after cancelling, stock goes back up by exactly the ordered quantities; double cancellation does not restock twice.

**S1-12: Paid enrolments become "pending payment"**
- **Problem:** A paid course is unlocked when the client writes `paidAmountUgx ≥ price`. (I-01)
- **Solution:** *Interim (rules only, quick):* learners can self-create `active` enrolments only for free courses. Paid courses get `status: 'pending_payment'`, which an Education admin activates manually after confirming payment offline. The UI shows "awaiting payment confirmation". *Final:* activation by payment webhook (S3-01). Existing paid enrolments are left untouched and listed in a review report (S3-07).
- **Files:** `firestore.rules` (`enrolments`, plus `progress` / `certificates` checks on `status == 'active'`), `src/services/educationService.ts` (`enrolCourseUnitsOrFull`), `src/components/education/CourseUnitOrderModal.tsx`, `src/pages/CourseDetailPage.tsx`, `src/pages/LearnerDashboardPage.tsx`, `src/pages/AdminPage.tsx` (enrolments tab: approve payment).
- **Dependencies:** S1-02 (interim); S1-09 and S2-13 (final).
- **Acceptance:** rules tests show a learner cannot self-activate a paid course; free courses still enrol instantly; an admin can activate a pending enrolment; existing learners keep access.

**S1-13: Server-side certificate issuance**
- **Problem:** Learners can create their own certificates by declaring their own completion counts. (I-02)
- **Solution:** An `issueCertificate` function that checks the enrolment is active and full, all units are completed (`progress`), and required assessments are graded and approved. It then writes the certificate with the security fingerprint. Rules: remove learner `create` on `certificates` and `transcripts`. Admin manual issuance remains.
- **Files:** `functions/education/issueCertificate.ts`, `firestore.rules` (`certificates`, `transcripts`), `src/services/educationService.ts`, `src/components/education/CertificateAwardModal.tsx`, `src/utils/certificateConfig.ts`.
- **Dependencies:** S1-09, S1-02.
- **Acceptance:** a learner with incomplete units cannot obtain a certificate by any route; a learner who completes the course gets one automatically; QR verification of existing certificates still works.

---

### Stage 2: Core platform and shared infrastructure

| Ref | Task | Service | Complexity | Priority | Depends on |
|---|---|---|---|---|---|
| S2-01 | Sportech-owned Firebase projects: dev, staging, prod | Platform | High | P1 | S1-01 |
| S2-02 | Platform identity rename | Platform 🟢 | Low | P2 | — |
| S2-03 | Consolidate to one backend | Platform 🟢 | Medium | P2 | S1-09 |
| S2-04 | Server-side account provisioning + custom claims | All ⚠️ | High | P1 | S1-09, S1-02 |
| S2-05 | Super admin via claim + break-glass procedure | Platform | Medium | P1 | S2-04 |
| S2-06 | Shared media upload service (Storage) + fixed storage rules | All ⚠️ | High | P1 | S2-04 |
| S2-07 | Enforce App Check | Platform 🟢 | Low | P1 | S2-01 |
| S2-08 | URL router with legacy-link redirects | All ⚠️ | High | P1 | S1-03 |
| S2-09 | Feature-folder structure + import boundaries | All ⚠️ | High | P2 | S2-08 |
| S2-10 | Split god files | All ⚠️ | High | P2 | S2-09, S1-03 |
| S2-11 | Scope `CartProvider` to the Shop | Shop 🟢 | Low | P2 | S2-08 |
| S2-12 | Split the user profile into core + service profiles | All ⚠️ | High | P1 | S2-04, S1-02 |
| S2-13 | Shared payments module (mobile money + webhook) | Education, Shop | High | P1 | S1-09, S2-01 |
| S2-14 | Transactional email service | All | Medium | P1 | S1-09 |
| S2-15 | Admin action audit log | All | Medium | P2 | S1-09 |
| S2-16 | Working newsletter subscriptions | All | Low | P1 | S1-09 |

**S2-01: Sportech-owned Firebase projects**: *Problem:* production runs on the AI-Studio sandbox project `ai-studio-applet-webapp-540b4` (I-16). *Solution:* create projects under a Sportech Google Cloud organisation (dev / staging / prod), set environment-based config instead of the committed `firebase-applet-config.json`, add `.firebaserc` aliases, and write the data migration plan (executed in S8-02). *Files:* `src/firebase/config.ts`, `firebase-applet-config.json`, `.firebaserc` (new), `firebase.json`, `.env.example`. *Acceptance:* the app runs against dev and staging selected by environment; billing and ownership sit with Sportech.

**S2-02: Platform identity rename** 🟢: *Problem:* the package, worker and app metadata are named "Sportech Education" / `react-example` (I-16). *Solution:* rename to Sportech Innovations in `package.json`, `metadata.json`, `wrangler.jsonc`, `index.html` title and meta. *Acceptance:* no infrastructure identifier says "education" except the Education service itself; the app looks unchanged.

**S2-03: Consolidate to one backend** 🟢: *Problem:* `server.ts` and `worker.ts` duplicate 5 endpoints (I-20). *Solution:* move the endpoints into the chosen S1-09 backend, keep one static host, delete the other copy, and keep shared logic in `src/utils/serverAuthGuard.ts`. *Acceptance:* the existing API tests (`backendApiSecurity`, `secretsIntegrationsSecurity`) pass against the single backend; YouTube live status and error reporting still work.

**S2-04: Server-side account provisioning + custom claims** ⚠️: *Problem:* admins and educators are created in the browser via a secondary Firebase app; there are no claims, so every rule needs extra lookups and the storage rules never match (I-14). *Solution:* functions `createAdmin`, `createEducator`, `updateRoles`, `suspendAccount` set custom claims `{role, platforms[], services[]}` and update the `admins` / `educators` records. Rules read the claims first and the documents as a fallback during migration. A backfill sets claims for all existing accounts. *Files:* `functions/accounts/*`, `src/context/AuthContext.tsx` (`createAdminAccount`, `createEducatorAccount`, rotation), `src/components/admin/AdminAccountsTab.tsx`, `SendAdminCredentialsModal.tsx`, `SendEducatorCredentialsModal.tsx`, `firestore.rules`, `storage.rules`. *Acceptance:* no `initializeApp(…secondary)` left in the client; all existing staff keep their access (verified by rules tests and smoke tests); a suspended account loses access within one token refresh.

**S2-05: Super admin via claim + break-glass**: *Problem:* the super admin is a hard-coded email (I-15). *Solution:* a `super_admin` claim, set by a one-off script; at least two super-admin holders; a documented recovery procedure; remove the email literal from `rbac.ts` and the rules. *Acceptance:* super-admin powers can be transferred without a code change; the hard-coded email is removed.

**S2-06: Shared media upload service** ⚠️: *Problem:* images, audio and video are stored as base64 inside Firestore documents; the storage rules are unused and not scoped by platform (I-21). *Solution:* one shared `uploadMedia(platform, section, file)` helper using Firebase Storage. Storage rules based on claims, with each platform admin limited to its own folder. Documents store URLs. Old base64 fields are still read during the migration period. Each service migrates its own content in S3-03 / S4-04 / S5-04. *Files:* `src/utils/fileUpload.ts`, `src/utils/fileSecurity.ts`, `storage.rules`, `src/firebase/config.ts`. *Acceptance:* a Shop admin cannot upload to the Podcast folder; uploads above the old 450 KB limit work; old base64 content still displays.

**S2-07: Enforce App Check** 🟢: register reCAPTCHA v3 site keys for the real domains and turn on enforcement for Firestore, Functions and Storage after a monitoring period. *Acceptance:* requests without App Check are rejected in prod; the app works normally.

**S2-08: URL router** ⚠️: *Problem:* no real URLs, so pages can't be bookmarked or indexed and back/forward don't match the app's history (I-18). *Solution:* React Router with routes `/`, `/education`, `/education/:academy`, `/education/courses`, `/education/course/:id`, `/learn` (dashboard), `/podcast`, `/podcast/:talkId`, `/shop/*`, `/verify/:id`, `/admin/:platform/:tab`. A compatibility layer redirects old `?section=…&service=…&course=…&talk=…&verify=…` links (including those printed on existing certificate QR codes). Each route has its own access guard. *Files:* `src/App.tsx`, `src/main.tsx`, every page's navigation callbacks, `src/components/TopNavbar.tsx`, `src/components/Footer.tsx`, the Shop and Podcast headers, `src/utils/shareHelpers.ts`, `public/_headers`. *Acceptance:* every view has a URL; back and forward work; old links and certificate QR codes still resolve; all smoke tests pass.

**S2-09: Feature-folder structure + import boundaries** ⚠️: reorganise into `src/platform/*` (shell, auth, design system, CMS), `src/features/education/*`, `src/features/podcast/*`, `src/features/shop/*`, and add `eslint-plugin-boundaries` so a feature cannot import another feature, only `platform/`. Moves are mechanical, done one service at a time. *Acceptance:* the lint rule passes in CI; no behaviour changes (smoke tests green).

**S2-10: Split god files** ⚠️: `AdminPage.tsx` (8,036 lines) → an admin shell plus per-platform admin modules, lazy-loaded; `AuthContext.tsx` (3,501) → `AuthCore` plus `useEducationAccess` / `usePodcastAccess` / `useShopAccess`; `educationService.ts` (5,633) → domain modules (catalogue, enrolment, assessment, certificates, live, enquiries); `App.tsx` → route modules. *Acceptance:* no file above about 1,500 lines in these areas; the AdminPage chunk is split per platform; smoke tests green.

**S2-11: Scope `CartProvider` to the Shop** 🟢: wrap only the `/shop` routes. *Acceptance:* a forced error in the cart context does not affect Education or Podcast pages.

**S2-12: Split the user profile** ⚠️: *Problem:* one `users/{uid}` document holds identity, Shop delivery data, learning state and registrations, and Education admins can read and update all of it (I-08). *Solution:* `users/{uid}` (core identity: name, email, photo, status) plus `education_profiles/{uid}`, `shop_customers/{uid}` and `podcast_profiles/{uid}`, each with rules scoped to its platform admin and the owner. A migration function copies the fields across and reads fall back to the old fields until the migration completes. *Files:* `src/types/index.ts`, `src/context/AuthContext.tsx`, `src/components/AccountSettingsModal.tsx`, `src/components/shop/ShopCheckoutModal.tsx`, `src/utils/learningSessionTracker.ts`, `firestore.rules`, migration function. *Acceptance:* an Education admin cannot read a customer's delivery address; a Shop admin cannot read learning records; users see no difference.

**S2-13: Shared payments module**: *Problem:* no payment capability anywhere (I-01, I-03). *Solution:* integrate one provider supporting MTN MoMo, Airtel Money and cards (e.g. Flutterwave or Pesapal; **decision needed**). A `payments/{id}` collection tagged `serviceId: 'education' | 'shop'` with a `referenceId`, written only by the server. Functions `createPaymentIntent` and `paymentWebhook` (signed with `WEBHOOK_SIGNING_SECRET`, idempotent). Each service reacts to payment events in its own handler, so a Shop payment change cannot affect Education. *Acceptance:* a sandbox payment marks the right order or enrolment as paid; a replayed or forged webhook is rejected; one service's handler failing doesn't affect the other.

**S2-14: Transactional email service**: *Problem:* no emails beyond Firebase sign-in (I-27). *Solution:* a provider (e.g. SendGrid, Mailgun, or the Firebase "Trigger Email" extension) with templates per service: order placed, paid, dispatched or cancelled; enrolment confirmed; certificate issued; enquiry reply. *Acceptance:* each event sends one email in staging; failures are logged and retried.

**S2-15: Admin action audit log**: write an `audit_log` entry from the server on role changes, price and stock changes, enrolment activation, certificate issue or revoke, and order status changes. The super admin reads all entries; platform admins read their own platform's. *Acceptance:* each listed action produces an immutable log entry.

**S2-16: Working newsletter subscriptions**: *Problem:* `FooterNewsletterSignup` only writes to localStorage (I-25). *Solution:* write to a `newsletter_subscribers` collection (create-only for the public, with an `appSection` field, double opt-in email via S2-14, and an unsubscribe link). Admins of each platform can export their own list. *Files:* `src/components/common/FooterPrimitives.tsx`, `firestore.rules`, an admin export view. *Acceptance:* a subscription from any footer appears for the correct platform admin and not for the others.

---

### Stage 3: Sportech Education completion

| Ref | Task | Complexity | Priority | Depends on |
|---|---|---|---|---|
| S3-01 | Paid enrolment through real payments | High | P1 | S2-13, S1-12 |
| S3-02 | Server-validated progress and completion | Medium | P2 | S1-09, S1-13 |
| S3-03 | Move course materials and submissions to Storage | High | P2 | S2-06 |
| S3-04 | One data-driven academy landing template | Medium | P3 | S2-09 |
| S3-05 | Reliable live lectures (TURN relay) | Medium | P1 | S1-09 |
| S3-06 | End-to-end verification of the educator → admin approval pipeline | Medium | P1 | S1-03 |
| S3-07 | Review existing paid enrolments created without payment | Low | P1 | S1-12 |

- **S3-01: Paid enrolment through real payments.** *Problem:* no real way to pay for a course (I-01). *Solution:* the order modal creates a payment intent (full course or selected units); the webhook activates the enrolment and stores `paidUnitIds`; forex is applied on the server. *Files:* `CourseUnitOrderModal.tsx`, `CourseDetailPage.tsx`, `educationService.ts` (enrolment module), `utils/unitPricing.ts`, `utils/forex.ts`, the education payment handler. *Acceptance:* paying unlocks exactly the purchased units; failed or abandoned payments leave the enrolment pending; manual admin activation remains as a fallback.
- **S3-02: Server-validated progress and completion.** *Problem:* reporting trusts self-reported progress (I-22). *Solution:* the server records unit completion when an assessment is submitted or graded, or when content has actually been viewed. Client `timeSpentSeconds` is kept as analytics only. *Acceptance:* learner progress reports and certificate eligibility use server-validated completion only.
- **S3-03: Move course materials and submissions to Storage** (I-21). *Files:* `LearningMaterialModal.tsx`, `AssessmentHandInModal.tsx`, `CourseUnitContentModal.tsx`, `UnitRichContentViewer.tsx`, `InAppMediaViewerModal.tsx`, migration script. *Acceptance:* new uploads go to Storage; old content still opens; course documents are under 100 KB.
- **S3-04: One data-driven academy landing template.** Merge the 4 near-identical academy pages into `AcademyLandingPage` driven by the `services` data (E6). *Acceptance:* all four academies render the same content as today from one component.
- **S3-05: Reliable live lectures.** *Problem:* STUN-only WebRTC fails for many learners on mobile networks (I-26). *Solution:* add a TURN service (managed, e.g. Cloudflare Calls TURN or Twilio, or self-hosted coturn), with short-lived credentials issued by the backend. Keep YouTube Live as the fallback for large classes. *Files:* `LiveLectureClassroomModal.tsx`, a backend endpoint. *Acceptance:* a learner on a mobile hotspot can join a live lecture with video.
- **S3-06: End-to-end verification of the educator → admin approval pipeline.** Automated end-to-end tests for: educator uploads material → admin approves → learner sees it; educator grades → admin approves → grade appears on transcript; Q&A reply approval. Fix any defects found. *Acceptance:* all three flows pass end-to-end.
- **S3-07: Review existing paid enrolments created without payment.** Report existing active paid enrolments that have no payment evidence, so you can decide case by case. *Acceptance:* the report is delivered; no access changes without your decision.

---

### Stage 4: Sportech Podcast completion

| Ref | Task | Complexity | Priority | Depends on |
|---|---|---|---|---|
| S4-01 | Podcast roles of its own (host / producer) | Medium | P1 | S2-04, S1-02 |
| S4-02 | Decouple Podcast→Education access from Code Academy | Low | P1 | S2-08 |
| S4-03 | Validate chat message moderation updates | Low | P2 | S1-02 |
| S4-04 | Move audio, video and images to Storage | Medium | P2 | S2-06 |
| S4-05 | Consistent "Podcast" naming in the UI | Low 🟢 | P3 | — |
| S4-06 | Scheduled publishing | Medium | P2 | S1-07, S1-09 |
| S4-07 | RSS feed for Spotify / Apple Podcasts | Medium | P2 | S2-03, S4-04 |
| S4-08 | Play analytics for podcast admins | Medium | P3 | S1-09 |

- **S4-01: Podcast roles of its own.** *Problem:* any Education educator can publish to the Podcast (I-10). *Solution:* new claims `podcast_host` / `podcast_producer`, assigned by Podcast admins. Rules on `sportech_talks` and `sportech_talk_showcase` use these instead of `isEducator()`. Educators who currently author talks are migrated to `podcast_host`, and their existing talks stay intact. *Files:* `firestore.rules`, `rbac.ts`, `App.tsx` (`onOpenTalkStudio`), `SportechTalksAdminTab.tsx`, `PodcastAdminTab.tsx`, the account-provisioning functions. *Acceptance:* an educator without a podcast role cannot publish; migrated hosts can; Education is unaffected. **Decision needed:** should educators keep podcast access by default?
- **S4-02: Decouple Podcast→Education access from Code Academy.** Replace `isRegisteredForApp('code-academy','sportech-podcast')` in `App.tsx` with a real check of platform registration. *Acceptance:* a podcast-only listener isn't forced into Code Academy registration.
- **S4-03: Validate chat message moderation updates.** Validate message `update` (only moderation fields can change), P3. *Acceptance:* rules tests deny arbitrary field edits.
- **S4-04: Move audio, video and images to Storage** (I-21). *Files:* `SportechTalksAdminTab.tsx`, `TalkShowcaseAdminSection.tsx`, `TalkShowcaseOverlayEditorModal.tsx`, `PodcastAudioPlayer.tsx`. *Acceptance:* full-length audio episodes can be uploaded; existing items still play.
- **S4-05: Consistent "Podcast" naming in the UI** 🟢. User-facing "Talks" text becomes "Podcast"; internal ids stay as aliases (P5). *Acceptance:* no user-facing "Talks" except where it is intentional branding.
- **S4-06: Scheduled publishing.** Add a `publishAt` field; a scheduled function flips drafts to published at that time. *Acceptance:* an episode appears at its scheduled time without manual action.
- **S4-07: RSS feed.** A public `/podcast/feed.xml` generated from published audio episodes. *Acceptance:* the feed validates in a podcast feed validator.
- **S4-08: Play analytics.** Counts of plays and listens per episode, visible to Podcast admins only. *Acceptance:* the counts update; no listener PII is exposed.

---

### Stage 5: Sportech Shop completion

| Ref | Task | Complexity | Priority | Depends on |
|---|---|---|---|---|
| S5-01 | Checkout payment (mobile money / card / pay on delivery) | High | P1 | S2-13, S1-10 |
| S5-02 | Customer self-cancellation of pending orders | Low | P1 | S1-11 |
| S5-03 | Remove the localStorage order copy | Low 🟢 | P2 | S1-10 |
| S5-04 | Product images to Storage; compress hero images | Medium | P2 | S2-06 |
| S5-05 | Admin-managed categories and sports | Medium | P3 | S1-02 |
| S5-06 | Low-stock alerts and inventory report | Low | P2 | S1-10, S2-14 |
| S5-07 | Order lifecycle emails and status timeline | Low | P1 | S2-14, S5-01 |

- **S5-01: Checkout payment.** *Problem:* no payment step (I-03). *Solution:* after the server creates the order, the customer pays via a payment intent. The webhook sets `paymentStatus: 'paid'` and the order moves to `confirmed`. "Pay on delivery / at pickup" can be an admin-enabled option. Unpaid orders expire after N hours and restock through S1-11. *Files:* `ShopCheckoutModal.tsx`, `ShopOrderConfirmationModal.tsx`, `ShopAthleteDashboard.tsx`, `ShopAdminWorkspace.tsx`, the shop payment handler. *Acceptance:* sandbox payments confirm orders; expired unpaid orders restock automatically.
- **S5-02: Customer self-cancellation of pending orders.** A cancel button on pending orders in the customer dashboard (I-13). *Acceptance:* a pending order can be cancelled by its owner and stock is restored.
- **S5-03: Remove the localStorage order copy** 🟢. Firestore is the single source of truth; the cart may stay in localStorage (I-23). *Acceptance:* the order history always matches the server.
- **S5-04: Product images to Storage; compress hero images** (I-21). Move product images to Storage with resized variants; compress the 812 KB hero JPEG. *Acceptance:* product image fields hold URLs; the Shop landing page weight drops measurably.
- **S5-05: Admin-managed categories and sports.** Turn the fixed `sport` / `segment` enums into admin-managed categories (S7). *Acceptance:* a new category can be added without a rules deployment.
- **S5-06: Low-stock alerts and inventory report.** Shop admins get alerts when stock falls below a threshold, plus an inventory report.
- **S5-07: Order lifecycle emails and status timeline.** The customer sees placed → paid → processing → dispatched → delivered, with an email at each step.

---

### Stage 6: UI/UX refinement across the ecosystem

| Ref | Task | Service | Complexity | Priority | Depends on |
|---|---|---|---|---|---|
| S6-01 | Design tokens replace hard-coded colours | All 🟢 | Medium | P2 | S1-03 |
| S6-02 | Shared PlatformHeader / PlatformFooter | All ⚠️ | Medium | P2 | S2-09, S2-08 |
| S6-03 | Unified service switcher and cross-service navigation | All | Low | P2 | S6-02 |
| S6-04 | Unified "My Sportech" account page | All | Medium | P2 | S2-12 |
| S6-05 | Accessibility pass (WCAG 2.1 AA) | All | Medium | P1 | S1-03 |
| S6-06 | Performance: bundle and image budgets | All 🟢 | Medium | P1 | S2-10 |
| S6-07 | SEO metadata, sitemap and social cards for each route | All 🟢 | Low | P2 | S2-08 |
| S6-08 | Mobile and low-bandwidth review | All | Medium | P1 | — |

- **S6-01: Design tokens.** Map the hundreds of hex literals (`#245BFF`, `#faf8f5`, `#EEF2FF` …) to Tailwind theme tokens from `index.css`. *Acceptance:* visual screenshots match before and after; no new raw hex values (lint rule).
- **S6-02: Shared PlatformHeader / PlatformFooter.** Replace `TopNavbar`, the Podcast header/footer and `ShopTopHeader`/`ShopFooter` with one shared header and footer that have a service slot (logo, accent, service menu). *Acceptance:* each service keeps its identity and menus; a shared change appears on all services.
- **S6-03: Unified service switcher.** The same switcher on every service (Innovations · Education · Podcast · Shop), and sign-in carries across services. *Acceptance:* any service can be reached from any other in one click, without signing in again.
- **S6-04: Unified "My Sportech" account page.** One account page with tabs for profile, learning, orders and podcast. *Acceptance:* a user sees all their service activity in one place.
- **S6-05: Accessibility pass.** Keyboard navigation, focus traps in the many modals, contrast, alt text, form labels. *Acceptance:* an automated accessibility scan (axe) shows no serious violations on the key pages.
- **S6-06: Performance budgets.** Budgets: initial JS under 350 KB gzipped; jsPDF (783 KB) loaded only when a PDF is generated; image budgets. *Acceptance:* the build fails when a budget is exceeded; Lighthouse performance ≥ 80 on mobile for the landing pages.
- **S6-07: SEO metadata.** Per-route title, description and Open Graph tags; `sitemap.xml`; share cards for courses, episodes and products. *Acceptance:* shared links show a correct preview.
- **S6-08: Mobile and low-bandwidth review.** Test on low-end Android over a 3G connection: lazy images, offline-friendly error states. *Acceptance:* the key flows are usable on throttled 3G.

---

### Stage 7: Comprehensive testing and quality assurance

| Ref | Task | Complexity | Priority | Depends on |
|---|---|---|---|---|
| S7-01 | Complete rules test suite (full isolation matrix, all closed gaps) | Medium | P1 | S1-02, Stage 1 |
| S7-02 | Backend function unit and integration tests | Medium | P1 | S1-09 → S2-16 |
| S7-03 | Full end-to-end suites per service + cross-service journeys | Medium | P1 | S1-03, S2-08 |
| S7-04 | Replace source-text tests with behaviour tests | Medium 🟢 | P2 | S7-03 |
| S7-05 | Cross-service regression gate in CI (required checks) | Low | P1 | S7-01, S7-03 |
| S7-06 | Load testing (checkout, payment webhook, live lecture, landing) | Medium | P1 | S5-01, S3-05 |
| S7-07 | Independent security review / penetration test | Medium | P1 | Stage 1, S2-04, S2-13 |
| S7-08 | User acceptance testing with real learners, listeners and customers | Medium | P1 | Stages 3–6 |

*Acceptance for Stage 7:* every 🔴/🟠 issue in §1 has a test that fails if it reappears; merging requires green rules, unit and end-to-end checks; the penetration test has no open high findings; UAT sign-off for each service.

---

### Stage 8: Production deployment and launch preparation

| Ref | Task | Complexity | Priority | Depends on |
|---|---|---|---|---|
| S8-01 | Production configuration (domains, authorised domains, secrets, App Check, CSP) | Medium | P1 | S2-01, S2-07 |
| S8-02 | Data migration from the AI-Studio project to prod (with dry run on staging) | High | P1 | S2-01, S2-12, S2-06 |
| S8-03 | Backups (point-in-time recovery + scheduled exports), monitoring, alerting, uptime | Medium | P1 | S2-01 |
| S8-04 | Legal and compliance: privacy policy, terms, refund and returns policy, Uganda Data Protection and Privacy Act 2019 registration | Medium | P1 | — |
| S8-05 | Payment provider go-live (KYC, live keys, settlement account) | Medium | P1 | S2-13 |
| S8-06 | Staged rollout with rollback plan: Innovations + Podcast → Education with payments → Shop | Low | P1 | S8-01 → S8-05, Stage 7 |
| S8-07 | Operations runbook and admin training for each service | Low | P2 | S8-06 |

*Acceptance for Stage 8:* a restore from backup is proven; old links and certificate QR codes resolve on the new domain; real payments settle; an on-call alert fires on a test incident; each rollout step has a written go/no-go check.

---

## 3. Risks of breaking one service while modifying another

These are the shared points where a change for one service can break another. Each roadmap task that touches them is marked ⚠️ and must pass the full rules tests and **all three** smoke tests before merging.

| Shared point | Why it is risky | Mitigation in the plan |
|---|---|---|
| `firestore.rules` (one file, one deploy) | A syntax error or a stricter rule for Shop deploys to Education and Podcast at the same moment. Rules are not filters, so tightening a rule breaks any query that doesn't match it. | S1-02 rules tests in CI; deploy rules only from CI; change client queries *before* tightening rules (S1-04, S1-07, S1-08). |
| `src/App.tsx` (all views and gating) | Every service's navigation and access checks live here. | S1-03 smoke tests; S2-08 / S2-09 split it into route modules. |
| `src/context/AuthContext.tsx` + `src/utils/rbac.ts` | One role helper (e.g. `isEducator`, `isRegisteredForApp`) controls Education, Podcast and Shop access at the same time. | S2-04 claims, S2-10 split into per-service hooks, S4-01 Podcast roles. |
| `users/{uid}` document | Shop checkout, the learning tracker and admin tools all write the same document. | S2-12 profile split with fallback reads. |
| `src/pages/AdminPage.tsx` | One 8,000-line console for all platforms. | S2-10 per-platform admin modules. |
| `enquiries`, `error_reports`, `site_content`, `site_branding` | Collections shared by all services. | S1-04, S1-05 scoping by platform. |
| Educator role | Used by Education *and* Podcast. | S4-01. |
| `CartProvider` around the whole app | A Shop crash can blank the other services. | S2-11. |
| `FooterPrimitives`, `index.css`, logos | Shared UI components. | S6-01 tokens, S6-02 visual checks. |
| Build plugin regenerating manual files | Every build rewrites tracked docs, which makes noisy diffs. | S1-01. |
| Single Firebase project | Testing on production data. | S2-01 dev / staging / prod. |
| Data migrations (S1-10 order items, S2-12 profiles, S2-06 media) | Old and new formats coexist during rollout. | Read old and new formats during migration; backups (S1-01); dry runs on staging. |

---

## 4. Dependency map

```mermaid
flowchart LR
  S101[S1-01 Backup + CI] --> S102[S1-02 Rules tests]
  S101 --> S103[S1-03 Smoke tests]
  S101 --> S109[S1-09 Trusted backend]
  S102 --> S104[S1-04 Enquiry scoping]
  S102 --> S105[S1-05 Innovations CMS rights]
  S102 --> S106[S1-06 Admin default]
  S102 --> S107[S1-07 Podcast drafts]
  S103 --> S107
  S102 --> S108[S1-08 Educator scope]
  S102 --> S112[S1-12 Pending-payment enrolment]
  S109 --> S110[S1-10 Server orders] --> S111[S1-11 Cancel + restock]
  S109 --> S113[S1-13 Server certificates]
  S109 --> S204[S2-04 Claims + provisioning]
  S101 --> S201[S2-01 Sportech Firebase projects]
  S109 --> S213[S2-13 Payments module]
  S201 --> S213
  S204 --> S206[S2-06 Storage uploads]
  S204 --> S212[S2-12 Profile split]
  S204 --> S401[S4-01 Podcast roles]
  S103 --> S208[S2-08 Router] --> S209[S2-09 Feature folders] --> S210[S2-10 Split god files]
  S213 --> S301[S3-01 Paid enrolment]
  S112 --> S301
  S213 --> S501[S5-01 Shop checkout payment]
  S110 --> S501
  S206 --> S303[S3-03 / S4-04 / S5-04 Media migration]
  S209 --> S602[S6-02 Shared header/footer]
  S212 --> S604[S6-04 My Sportech]
  S201 --> S802[S8-02 Data migration]
  S212 --> S802
```

**Critical path to launch:** S1-01 → S1-09 → S2-13 → S3-01 / S5-01 → S7-06 / S7-07 → S8-05 → S8-06.

---

## 5. The first five tasks and why

| # | Task | Complexity | Why first |
|---|---|---|---|
| 1 | **S1-01 Safety net: backup, reliable install, CI** | Low | Everything else changes rules or data. A backup makes every later step reversible. CI ensures no future change reaches the main branch without passing checks. It is quick and changes no behaviour. |
| 2 | **S1-02 Firestore rules emulator test harness** | Medium | The rules file is the *only* thing that keeps Education, Podcast and Shop data apart, and today it is untested. Recording current behaviour first means each later fix can be proven to close one gap **without** breaking another service. This directly meets your requirement that changes to one service must not interfere with another. |
| 3 | **S1-03 Baseline end-to-end smoke tests for each service** | Medium | This complements #2 on the UI side. Several fixes need matching client query changes (Podcast drafts, enquiries, educator scope), and the later router and refactor work touches all services. These tests are the alarm that tells us immediately if Education, Podcast or Shop stop working. |
| 4 | **S1-04 + S1-05 + S1-06: rules-only isolation fixes** (enquiries/errors scoping, Education's rights over the Innovations CMS, empty-platform default) | Low–Medium | These are the highest-impact cross-service leaks, they need no new infrastructure, and they become safe once #2 and #3 exist. They close visitor and customer PII exposure between services. One decision is needed from you first: which current Education admins should keep Innovations CMS access. |
| 5 | **S1-09 Trusted backend foundation** | High | The five 🔴 critical problems (fake payments, client pricing, stock draining, self-issued certificates) **cannot** be fixed correctly in the browser or in rules alone. They all need server code. Building the foundation now unblocks S1-10, S1-12 (final), S1-13, and later payments (S2-13), which is the critical path to launch. |

**If the platform is already taking real orders or paid enrolments today**, I recommend also doing the **interim part of S1-12** (paid enrolments go to "pending payment" for admin confirmation, rules only, low complexity) straight after #4. That stops free access to paid courses while #5 is built.

### Decisions needed before or during the first five tasks
1. **Backend:** Cloud Functions for Firebase (recommended) or the existing Cloudflare Worker?
2. **Innovations CMS rights:** which current Education admins should be granted `sportech-innovations` access?
3. **Live data:** are real customers, orders or paid enrolments already on the current Firebase project? This decides the S1-12 interim and the backup urgency.
4. *(Needed by Stage 2):* payment provider (e.g. Flutterwave or Pesapal for MoMo and Airtel Money), email provider, and whether educators keep Podcast publishing by default (S4-01).

---

*Nothing in this roadmap has been implemented. I will wait for your approval before starting any task.*
