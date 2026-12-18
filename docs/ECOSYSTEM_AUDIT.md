# Sportech Innovations Ecosystem Audit

**Scope:** Full codebase imported from `sportech-education` (commit `f5389a0`): 305 files, about 200,000 lines of TypeScript/TSX. The audit covered the code only. No code was changed.
**Date:** 17 December 2026

**What I checked and ran:**

| Check | Result |
|---|---|
| `bun install --frozen-lockfile` | ✅ OK |
| `npm install` | ❌ fails (ERESOLVE: `esbuild@^0.25` dev pin conflicts with the `vite@8` peer) |
| `tsc --noEmit` | ✅ 0 errors |
| `vite build` | ✅ builds (largest chunks: AdminPage 1.22 MB, index 810 KB, pdf 783 KB, firebase 622 KB) |
| `tsx --test tests/*.test.ts` | ✅ 111/111 pass. Most tests check source-file text with string matching. None run the Firestore rules in an emulator. |

**Severity key:** 🔴 Critical: fix before real users or real money. 🟠 High: fix before public launch. 🟡 Medium: needed for stability. ⚪ Low: polish.

---

## Executive summary

Sportech Innovations is one **React 19 + Vite single-page application** backed by **one Firebase project** (Auth + one Firestore database). The parent platform and all three services run inside a single `App.tsx` state machine. A small API (Express in `server.ts`, mirrored as a Cloudflare Worker in `worker.ts`) handles YouTube-live probing, error reports, auth security events and file validation. That API does not handle business data.

The product is broad and visually consistent, and the Firestore rules show real security effort: default-deny, schema validation, scoped admin roles and blocks on self-escalation. However, **three classes of problem block a professional launch:**

1. **Nothing is actually paid for.** Shop orders carry prices calculated in the browser and have no payment step. Paid courses are unlocked when the client simply declares `paidAmountUgx ≥ price`. Learners can issue their own certificates by declaring their own unit-completion counts.
2. **Service isolation exists in the UI but not in the database rules.** Any admin of any service can read every enquiry and error report. Education admins can edit the parent Innovations CMS and read every user profile, including Shop customers. Any Education educator can publish to the Podcast. Podcast drafts are publicly readable.
3. **The architecture is hard to change safely.** There is no URL router; navigation is view state plus query strings. Several files are 3,000 to 8,000 lines long (`AdminPage.tsx` is 8,036, `educationService.ts` 5,633, `SportechTalksPage.tsx` 4,805, `AuthContext.tsx` 3,501). All services share one bundle and one auth context. Firebase runs on an AI-Studio sandbox project (`ai-studio-applet-webapp-540b4`). Because of all this, a change to the Shop really can break Education or the Podcast.

The roadmap below therefore puts **securing money and data isolation** first, then **structural separation of the services inside the same app**, then completing features. It recommends no new services.

---

## 1. Sportech Innovations core platform assessment

### Architecture as built
| Layer | Implementation |
|---|---|
| Shell | `src/App.tsx` (2,198 lines). Holds `currentView` (a string) and `activePlatform` (an Education academy id) and renders each view conditionally. |
| Routing | No router. Deep links use `?section=sportech-shop\|sportech-podcast\|sportech-education&service=…&course=…&talk=…&verify=…`. Back navigation uses an in-memory `navHistory` stack. |
| Parent portal | `SportechInnovationsPage.tsx` (2,746 lines) plus `components/innovations/*` (company, membership, news, careers, service carousels) |
| Global providers | `AuthProvider` (all auth, profile, admin and educator provisioning), `CartProvider` (Shop cart, wrapped around the whole app) |
| Content CMS | Firestore collections `innovations_nav`, `innovations_services`, `news_*`, `company_*`, `site_content`, `site_branding`, `partner_logos`, `sport_logos` |
| Hosting | Two parallel targets: the Express `server.ts` (AI Studio / Cloud Run) and the Cloudflare Worker `worker.ts` (`wrangler.jsonc`, worker name `sportech-education`) |

### Strengths
- The parent landing page is the default entry (`currentView = 'innovations'`), and each service has a clear "enter" callback.
- Navigation history, sign-out clean-up and URL-parameter clean-up are handled carefully.
- Heavy pages are lazy-loaded (`CoursesCataloguePage`, `AdminPage`, `SportechTalksPage`, `SportechShopPage`, …).
- Runtime error monitoring writes to `error_reports` and has an admin triage queue.

### Issues
| # | Sev | Finding |
|---|---|---|
| C1 | 🟠 | **No real routing.** Pages cannot be bookmarked or indexed by search engines (only `?section=` deep links). Browser back and forward do not match in-app history. Each view's access rules are enforced inline in `App.tsx`. |
| C2 | 🟠 | **Identity is still "Sportech Education".** `metadata.json` name, `wrangler.jsonc` worker name, `package.json` name `react-example`, and the Firebase project and database ids (`ai-studio-…`). The parent brand does not exist in the infrastructure. |
| C3 | 🟠 | **Production data sits on an AI-Studio sandbox Firebase project.** It is not owned or billed under a Sportech Google Cloud organisation, and there are no separate dev, staging and prod projects. |
| C4 | 🟡 | **Two backends** (`server.ts` and `worker.ts`) re-implement the same endpoints. They will drift apart. Pick one deployment target. |
| C5 | 🟡 | **God files.** `App.tsx`, `AdminPage.tsx`, `AuthContext.tsx` and `educationService.ts` mix every service, so any edit touches all of them. |
| C6 | 🟡 | **`npm install` fails.** Only bun's lockfile resolves. Pin `esbuild` to `^0.27` or remove it, and document bun as the package manager. |
| C7 | ⚪ | `CartProvider` wraps the whole app, so a Shop context crash takes down Education and the Podcast. Scope it to the Shop subtree. |

---

## 2. Sportech Education assessment

**Size:** about 33,000 lines of pages, components and services. This is the most complete service.

**Sub-academies (`ServiceId`):** `code-academy`, `athlete-education`, `coach-education`, `referees-academy`.

**Features present:** course catalogue with categories and sports, course detail pages, buying individual units or a full course with UGX/USD forex, learner dashboard, progress tracking, learning-session resume, study materials, rich unit content, assessments and hand-in, educator grading staged for admin approval, course suggestions, student–instructor Q&A (`course_interactions`), live lectures (WebRTC signalling via `live_sessions/*/rtc_peers` and YouTube Live), certificates and transcripts with QR verification and verification logs, learner progress PDF reports, curriculum-quality specification, and educator provisioning with username login.

**Data:** `services`, `sports`, `categories`, `courses` (+`lessons`, `materials`), `learning_materials`, `submissions`, `enrolments`, `progress`, `course_interactions`, `course_suggestions`, `live_sessions` (+`messages`, `participants`, `rtc_peers`), `certificates` (+`verifications`), `transcripts` (+`verifications`), `educators`, `educator_usernames`.

### Issues
| # | Sev | Finding |
|---|---|---|
| E1 | 🔴 | **Paid courses can be unlocked for free.** `CourseUnitOrderModal` submits `paymentMethod: 'Enrolment Request'`. The `enrolments` create and update rules (`firestore.rules` ~L595–660) accept any client-written `paidAmountUgx ≥ priceUgx`, or any positive amount for `partial_units`, without a payment record. There is no payment provider integration. |
| E2 | 🔴 | **Learners can issue their own certificates.** The `certificates` create rule lets the learner write `issuedBy: 'system_completion'` when their own declared `completedUnitsCount ≥ totalUnitsCount`. It does not check `progress` or approved grades, so a learner can award themselves a verifiable credential. |
| E3 | 🟠 | **Educators can read all learners' progress.** `progress` get and list allow any `isEducator()` without limiting by academy. Educators also see every learner profile (`users` list where `role == 'learner'`), which includes Shop customers. |
| E4 | 🟡 | Learner-written `progress` (`completionStatus`, `timeSpentSeconds`) is trusted for reporting, so it can be faked. |
| E5 | 🟡 | Files are stored as base64 data-URLs inside Firestore documents (limits of 250–550 KB per field). `firebase/storage` is never used, although `storage.rules` exist. The approach is costly and slow, and caps media size. |
| E6 | ⚪ | Four academy landing pages are near-duplicates (`CodeAcademyPage`, `AthleteEducationPage`, `CoachEducationPage`, `RefereesAcademyPage`). Consolidate them into one data-driven template. |

**Maturity:** feature-rich. It needs payment, credential integrity and tighter educator scoping before it can take paying learners.

---

## 3. Sportech Podcast assessment

**Size:** about 13,700 lines (`SportechTalksPage` 4,805, `SportechTalksAdminTab` 2,903, talks components, `sportechTalksService`, `youtubeLiveService`). Internally it is still named **"Sportech Talks"**.

**Features present:** episode catalogue (domains, languages, categories), audio player, video/stream embeds, YouTube Live auto-start and status probing, live chat (`sportech_talks/*/messages`), showcase highlights and upcoming posters with an overlay editor, share cards, and deep links (`?section=sportech-podcast&talk=…&showcase=…`). It has its own header and footer.

**Data:** `sportech_talks` (+`messages`), `sportech_talk_showcase`, `site_content/podcast`, `site_branding/sportech-podcast`.

### Issues
| # | Sev | Finding |
|---|---|---|
| P1 | 🟠 | **Drafts are public.** `sportech_talks` and `sportech_talk_showcase` allow `get` and `list` to anyone, regardless of `publicationStatus: 'draft'`. Unreleased episodes can be read straight from Firestore. |
| P2 | 🟠 | **Education educators can publish podcasts.** Create, update and delete are allowed for `isPodcastAdmin() \|\| isEducator()`, so any Education educator can publish under the Podcast brand. The Podcast has no role of its own (for example host or producer). |
| P3 | 🟡 | Message `update` by a podcast admin or talk owner has no schema validation (`firestore.rules` ~L1169). |
| P4 | 🟡 | **Access to Education from the Podcast is tied to Code Academy.** "Dual platform access" in `App.tsx` uses `isRegisteredForApp('code-academy', 'sportech-podcast')`. Podcast-only users are pushed to register with Code Academy in particular. |
| P5 | ⚪ | Naming is mixed (`talks`, `sportech-talks`, `podcast-cms`, `PodcastAdminTab` *and* `SportechTalksAdminTab`). Settle on "Podcast" in the UI and keep the old names in code only behind an alias. |

**Maturity:** functionally rich for publishing and live streaming. It needs draft protection and its own permission model.

---

## 4. Sportech Shop assessment

**Size:** about 13,900 lines (`SportechShopPage`, 28 `components/shop/*`, `services/shop/*`, `CartContext`).

**Features present:** landing page CMS (hero slider, deals, adverts, banners), browsing by sport and segment, product detail with image manager, cart (in localStorage), checkout with delivery or pickup, pickup-location manager, order confirmation, a customer "athlete dashboard" of orders, an admin workspace (products, stock, orders, CMS), and help, about and contact pages. It has its own header and footer.

**Data:** `products`, `orders`, `pickup_locations`, `site_content/shop`, `site_branding/sportech-shop`. Customers are ordinary `users` documents (role `learner`, `registeredPlatforms` includes `sportech-shop`).

### Issues
| # | Sev | Finding |
|---|---|---|
| S1 | 🔴 | **No payment step.** Checkout writes a `pending` order directly. There is no mobile money, card or cash-on-delivery confirmation flow. |
| S2 | 🔴 | **The client sets prices and totals.** `orders.items` is a JSON string, and `subtotal`, `deliveryFee` and `totalAmount` come from the browser. The rules check types only, so a customer can submit an order for any price. |
| S3 | 🔴 | **Customers can drain stock.** The `products` update rule lets *any signed-in user* set `stockQuantity` to *any lower value* (including 0), as long as they link a pending order of their own. The rule does not compare the decrement with the quantities in the order, so one user can zero out the whole catalogue. |
| S4 | 🟠 | **Cancelling an order does not restock.** Admin status changes to `cancelled` never return inventory. Customers also cannot cancel their own pending orders. |
| S5 | 🟡 | Orders are also kept in localStorage and merged with the server copy (`saveOrderLocally`). The local copy can show orders that don't match the server. |
| S6 | 🟡 | Product images are base64 in Firestore (≤450 KB), and an 812 KB hero JPEG is in the bundle. |
| S7 | ⚪ | The schema is limited to UGX and fixed `sport` and `segment` enums, so new categories need a rules deployment. |

**Maturity:** the storefront and admin UI are well developed. The transaction layer is not safe for real commerce.

---

## 5. Shared infrastructure assessment

| Area | Current state | Assessment |
|---|---|---|
| **Authentication** | One Firebase Auth tenant shared by all services. Email/password plus Google (`oAuthClientId`). Email verification is enforced for privileged paths. Admin and educator accounts are created from the browser with a *secondary Firebase app instance*. App Check (reCAPTCHA v3) is optional and its key is empty in config. | ✅ Single sign-on works across services. 🟠 Account provisioning from the browser and no custom claims mean every rule needs extra `get()` lookups, and `storage.rules` (which depend on claims) are effectively dead. 🟡 Turn on App Check. |
| **Roles** | 5 roles (`visitor`, `learner`, `educator`, `admin`, `super_admin`). Admins are scoped by `assignedPlatforms` (innovations / education / podcast / shop / all) and `assignedServices` (academies). The super admin is a **hard-coded email** in both `rbac.ts` and `firestore.rules`. | 🟡 One hard-coded email is a single point of failure, and only a code change can transfer it. 🟠 An admin with empty `assignedPlatforms` silently becomes an Education admin. 🟠 The educator role is used for both Education and Podcast. |
| **Shared data** | `users` (one profile across all services), `admins`, `enquiries`, `error_reports`, `site_content`, `site_branding`, `partner_logos`, `sport_logos`, `services` | Collections are shared without a `platformId` / `serviceId` field enforced by the rules (see §6). |
| **Files** | Base64 inside Firestore. Firebase Storage is unused. | 🟡 Move to Storage or a CDN with signed upload paths. |
| **Backend** | Express and Worker, with 5 endpoints. No Firebase ID-token verification. No business logic (orders, enrolments, certificates). | 🔴 Everything to do with money or credentials currently happens in the browser. A trusted backend (Cloud Functions or the Worker with the Firebase Admin SDK) is required. |
| **Design system** | Shared tokens in `index.css` (`--color-primary #245BFF`, Plus Jakarta Sans, Azonix display). Each service has its own logo component. The Podcast and Shop have their own header and footer. | ✅ Brand palette and type are consistent across all four areas. 🟡 Hundreds of hard-coded hex values instead of tokens, and three separate header/footer implementations. |
| **Testing** | 111 `node:test` tests, mostly checking source text. No rules-emulator tests, no end-to-end tests. | 🟠 The rules (1,850 lines) and their isolation guarantees are untested. |
| **Environments / CI** | No CI workflow, no staging, `.env.example` only. | 🟠 |

---

## 6. Cross-service integration and security assessment

### Isolation matrix (enforced by Firestore rules, not by the UI)

| Actor ↓ / Data → | Education data | Podcast data | Shop data | Innovations CMS | Users (PII) | Enquiries / Errors |
|---|---|---|---|---|---|---|
| Education admin | ✅ scoped by academy | ❌ | ❌ | ⚠️ **write** (news, logos, home/about/contact pages, global branding) | ⚠️ **read and update all**, incl. Shop customers | ⚠️ **all services** |
| Podcast admin | ❌ | ✅ | ❌ | ❌ | ❌ | ⚠️ **all services** |
| Shop admin | ❌ | ❌ | ✅ | ❌ | ❌ (only via orders) | ⚠️ **all services** |
| Innovations admin | ❌ | ❌ | ❌ | ✅ | ❌ | ⚠️ **all services** |
| Educator | ✅ academy-scoped (except `progress`) | ⚠️ **can publish** | ❌ | ❌ | ⚠️ all learner profiles | ❌ |
| Customer / learner | own records only | read incl. **drafts** | ⚠️ **can lower any product's stock**; sets own prices | public | own | create |

### Key cross-service findings
| # | Sev | Finding |
|---|---|---|
| X1 | 🔴 | Payment and credential integrity (E1, E2, S1–S3). These need a trusted server path. |
| X2 | 🟠 | **Enquiries and error reports leak across services.** `isActiveAdmin()` grants read access to *all* of them. The UI filters them (`platformScopedEnquiries`), but the database does not. Enquiries contain visitor names, emails and phone numbers. |
| X3 | 🟠 | **Education admin has parent-platform rights.** `canAdminSiteContentPage`, `canAdminBrandKey('global'\|'sportech-innovations')`, `news_*`, `partner_logos` and `sport_logos` all accept `isEducationAdmin()`. The same applies on the client in `rbac.ts` (`manage_innovations_cms`). So a change to Education permissions also changes the parent brand. |
| X4 | 🟠 | **One `users` document mixes every service's data**: shop delivery address and district, learning session, registered academies and registered platforms. Every Education admin can read and update the whole document. Split it into a core identity profile plus per-service profile documents. |
| X5 | 🟠 | **The Podcast depends on the Education educator role** (P2, P4). |
| X6 | 🟡 | Storage rules depend on custom claims (`hasAdminClaim`, `hasStaffClaim`) that are never set, and any admin could upload to any `public/{section}`. Fix this together with the custom-claims work. |
| X7 | 🟡 | The super-admin email is hard-coded in rules and client code. |
| X8 | 🟡 | There are no per-service feature boundaries in code. Shop, Podcast and Education all import from shared god-files (`App.tsx`, `AdminPage.tsx`, `AuthContext.tsx`). |

### What already works well
- Default-deny catch-all and strict `hasOnly` / `hasAll` schemas on most collections.
- Users cannot change their own role, adminTier, status or assigned platforms/services (rules and `sanitizeProfileSelfUpdate`).
- Orders are isolated to the owning customer and Shop admins. The Shop admin cannot see Education data.
- No plaintext admin passwords: the legacy vault is locked.
- Security headers (`public/_headers`, `securityHeaders.ts`), file-type validation, and SVG sanitising.

---

## 7. Complete ecosystem development roadmap

The phases are ordered. Each phase leaves all three services working. **No new services or major new features are recommended until Phase 3 is complete.**

### Phase 0: Foundations (about 1 week)
1. Create Sportech-owned Firebase/GCP projects: **dev**, **staging** and **prod**. Plan the data migration out of `ai-studio-applet-webapp-540b4`. (C3)
2. Rename platform identifiers: `package.json` → `sportech-innovations`, `metadata.json`, worker name. Choose **one** backend target and remove the other. (C2, C4)
3. Fix `npm install` (esbuild pin) and add `"packageManager"`. Add **GitHub Actions CI** for typecheck, tests and build. (C6)
4. Add a **Firestore rules emulator test suite** (`@firebase/rules-unit-testing`) that encodes the isolation matrix above as tests. This becomes the guard that stops one service breaking another.

### Phase 1: Security and integrity hot-fixes (about 2 weeks; must finish before any real customer or payment)
1. **Trusted server functions** (Cloud Functions or the Worker with the Admin SDK and ID-token verification) for:
   - `placeOrder`: re-price from `products`, decrement stock in a transaction, write the order. Remove the customer stock-update rule. (S2, S3)
   - `cancelOrder` / admin status change: restock automatically. (S4)
   - `enrolCourse`: create a `pending_payment` enrolment; activate it only after a payment webhook. Remove the client `paidAmountUgx` path. (E1)
   - `issueCertificate`: check `progress` and approved grades on the server; learners can no longer create certificates. (E2)
2. **Payments:** integrate one East-African provider (for example MTN MoMo / Airtel Money through Flutterwave or Pesapal). Use one shared `payments` collection tagged with `serviceId` (`shop` | `education`), confirmed by signed webhooks (use the existing `WEBHOOK_SIGNING_SECRET`). (S1)
3. **Isolation rule fixes:**
   - `enquiries` / `error_reports`: require `serviceId` / `platformId` on create; admins read only their platforms; the super admin reads all. (X2)
   - Remove `isEducationAdmin()` from Innovations CMS, global branding, news and logo rules. Do the same in `rbac.ts`. (X3)
   - Podcast drafts: `get`/`list` require `publicationStatus == 'published'` or podcast staff. (P1)
   - `progress` and learner `users` reads: scope educators by academy. (E3)
   - An empty `assignedPlatforms` grants *nothing* instead of Education. (§5 Roles)
4. Set **Firebase custom claims** (`role`, `platforms`, `services`) from the server when accounts are provisioned. Move admin and educator account creation to the server. Fix `storage.rules`. Enable App Check. (X6)
5. Replace the hard-coded super-admin email with a claim and a documented break-glass procedure. (X7)

### Phase 2: Structural separation inside one platform (about 3–4 weeks)
1. **Introduce a router** (React Router or TanStack Router) with route modules:
   `/` (Innovations), `/education/:academy/...`, `/podcast/...`, `/shop/...`, `/verify/:id`, `/admin/:platform/...`. Keep the current `?section=` links working as redirects. (C1)
2. **Feature folders per service:** `src/platform/` (shell, auth, design system, shared CMS), `src/services/education/`, `src/services/podcast/`, `src/services/shop/`. Lint rules (`eslint-plugin-boundaries`) forbid one service importing another service's code. Only `platform/` is shared.
3. **Split the god files:** `AdminPage.tsx` becomes a per-platform admin shell; `AuthContext` becomes auth core plus per-service hooks; `educationService.ts` becomes domain modules. Scope `CartProvider` to `/shop`. (C5, C7, X8)
4. **Split the user profile:** `users/{uid}` (core identity) plus `education_profiles/{uid}`, `shop_customers/{uid}` and `podcast_profiles/{uid}`, each with its own rules. Migration script included. (X4)
5. **Give the Podcast its own roles:** `podcast_host` / `podcast_producer` replace the educator dependency. Remove the Code Academy coupling. Finish renaming "Talks" to "Podcast" in the UI. (P2, P4, P5, X5)
6. **Shared design system:** shared `<PlatformHeader>` / `<PlatformFooter>` with a per-service slot and accent, Tailwind theme tokens replacing hex literals, and a shared service switcher so moving between services is consistent.

### Phase 3: Complete and stabilise each service (about 4–6 weeks; services can be worked on in parallel)
- **Education:** move media to Storage/CDN (E5); one data-driven academy template (E6); server-validated progress (E4); a published-only catalogue cache.
- **Podcast:** validated message moderation (P3); scheduled publishing; RSS / Spotify / Apple feed export; analytics on plays.
- **Shop:** payment status in the order timeline; customer cancellation; low-stock alerts; dynamic categories (S7); image CDN (S6); remove the local order copy (S5).
- **Platform:** one unified account page showing Education enrolments, Shop orders and Podcast subscriptions; per-service email notifications; an audit log for admin actions.
- **Quality:** Playwright end-to-end smoke tests for each service (browse → sign in → enrol / order / play); a bundle-size budget (split up the 1.2 MB AdminPage); accessibility pass; SEO meta per route.

### Phase 4: Launch readiness
Penetration-test the rules and functions, load-test checkout and live lectures, publish privacy policy and terms (data shared across services), set up backups and Firestore point-in-time recovery, add monitoring and alerting, then run a staged rollout: Innovations + Podcast first, then Education with payments, then the Shop.

### Phase 5: Only after the above
Consider new features (mobile apps, subscriptions or bundles across services, partner or marketplace sellers) or additional service divisions.

---

## Appendix: Priority checklist
- [ ] 🔴 E1 Paid enrolment without payment
- [ ] 🔴 E2 Learner self-issued certificates
- [ ] 🔴 S1 No payment flow in Shop
- [ ] 🔴 S2 Client-priced orders
- [ ] 🔴 S3 Any user can zero out product stock
- [ ] 🟠 X2 Enquiries/errors readable across services
- [ ] 🟠 X3 Education admin can edit parent Innovations CMS and branding
- [ ] 🟠 X4 Single shared user profile readable by Education admins
- [ ] 🟠 P1 Podcast drafts publicly readable
- [ ] 🟠 P2/X5 Educators can publish to the Podcast
- [ ] 🟠 E3 Educators read all learners' progress
- [ ] 🟠 S4 No restock on cancel
- [ ] 🟠 C1 No URL routing
- [ ] 🟠 C2/C3 Platform runs under the "Sportech Education" identity on an AI-Studio sandbox project
- [ ] 🟠 No rules-emulator tests, no CI, no staging
