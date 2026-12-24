# SPORTECH INNOVATIONS – FINAL POST-REMEDIATION PRODUCTION VERIFICATION REPORT

- **Date:** 24 December 2026
- **Code checked:** `main` at `b17cf6a`, the version that is live.
- **Live site:** https://sportech-innovations-final.sportechinnovationsug.workers.dev
- **Data service:** Supabase project `rrzyyvwdkvpvknfvhseo`.
- **Rules followed:** no code, settings or live data were changed during this audit. All write tests ran on a local copy of the data service, with test accounts that were deleted afterwards. The live site was only read.

---

## A. Executive summary

**Status:** the app is functionally complete for a first release, and its core protections are enforced by the data service, not just by the screen.

**Security tests:**
- **Repeated today:** 57 attempts to break the rules on the local copy, of which 55 were refused, and 15 requests to the live site, all refused.
- **Allowed by design:** 1. A learner can edit their own trial end date, but the server ignores it.
- **New defect:** 1. A customer can cancel an order they already paid for online, using a direct request.

**Functional and quality checks:**
- **User journeys:** 39 of 42 pass on desktop, tablet and phone. The 3 failures came from my test script, not the site; see section E.
- **Automated tests:** 176 unit tests and 92 data-rule tests all pass.

**What keeps it from a public launch is mostly outside the code:**
- No restorable backups on the free plan.
- No own domain yet.
- Payments are still in Pesapal test mode.
- The legal and data-protection steps aren't finished.
- No alerting when something breaks.

**Code fixes needed before launch:**
- The paid-order cancel defect (medium).
- One accessibility issue in the footer logo (low).
- An empty "Sports Disciplines" menu on the live site (content).

**Verdict:** **2 – CONDITIONALLY READY. The remaining blocking issues must be fixed** (section J).

---

## B. Previous fixes verification

The issues come from the first audit (`docs/ECOSYSTEM_AUDIT.md`), the security review (`docs/SECURITY_REVIEW.md`, items 1–11) and the 9.9 launch report (`docs/LAUNCH_READINESS.md`, bugs B1–B4).

**Verification methods:**
- **NT:** a negative test. I tried the forbidden action with a real account against the local copy, or with no sign-in against the live site.
- **INSP:** I inspected the code or the rules.
- **LIVE:** a check on the live site.
- **E2E:** a browser journey.
- **UT/IT:** the unit or integration test suites.

| ID | Original problem | Correction (task) | Verified by | Result | Done? |
|---|---|---|---|---|---|
| E1 | Paid courses could be unlocked for free | Request, then admin confirms; Pesapal unlock by trigger (4.1, 8.3) | NT "self-unlock paid course" refused; trial test: a non-trial paid course shows 0 lessons | ✅ Pass | Yes |
| E2 | Learners could issue their own certificates | Certificate built from real progress (4.2) | NT "issue own certificate" refused | ✅ Pass | Yes |
| E3 | Educators could read all learners' progress | Limited to own academy (4.3) | NT: an educator assigned to Code Academy sees only that academy's progress (1 of 1, in code-academy) | ✅ Pass | Yes |
| E4 | Browser-written progress trusted | Unit completion needs submitted work (4.2b); transcripts from records (4.2c) | INSP; IT suite | ✅ Pass | Yes |
| E5 / S6 | Files stored as text inside records | Storage buckets for course files and media (9.2, 9.5) | INSP | ⚠️ **Partial.** Podcast audio and video uploads are still stored inside the record (limit 390 KB, `talkHelpers.ts:676`, `SportechTalksAdminTab.tsx:2373, 2922`); full episodes need a link to outside hosting. The live `site_content` record is 560 kB. | Further work |
| P1 | Podcast drafts public | Drafts hidden (5.1) | INSP + IT | ✅ Pass | Yes |
| P2 / X5 | Any educator could publish podcasts | Podcast team with categories and admin review (5.2a–c) | NT: Education educator refused ("only the podcast categories assigned to you") | ✅ Pass | Yes |
| S1 | No payment step | Pay on handover (6.3) + Pesapal online (8.2, 8.4) | E2E checkout; INSP of `payment_record_result` | ✅ Pass (test mode) | Live keys pending |
| S2 | Browser set prices and totals | Server-side `place_order` | NT "checkout with fake low price": stored price 45,000, not the fake | ✅ Pass | Yes |
| S3 | Customers could drain stock | Stock changed only by the server | NT: learner and Education admin stock changes refused | ✅ Pass | Yes |
| S4 | Cancelling did not restock | `cancel_my_order` restocks (6.2) | NT: stock returned | ✅ Pass, but see **N1** | Needs fix |
| S5 | Orders kept in the browser | Server copy only (6.4) | E2E "My orders" | ✅ Pass | Yes |
| X2 | Enquiries and error reports visible to every admin | By service; error reports for the super admin only (7.2) | NT: Shop admin reads 0 Education enquiries; INSP of the error-report rule | ✅ Pass | Yes |
| X3 | Education admin could edit the parent site | Parent pages for Innovations admins (7.2) | INSP; the live test couldn't target a page (local copy has no `site_content` rows) | ⚠️ Partial (code only) | Test once content exists |
| X4 | One user record mixes every service | Not changed | — | ❌ Not done (design) | Later |
| X6 / X7 | Storage rules relied on unset claims; super-admin email hard-coded | Supabase storage rules; super admin set in the data service | NT uploads refused for anonymous, learner, other-user folders | ✅ Pass | Yes |
| C1 | No real page addresses (routing) | Not changed | LIVE: `/some/route` returns the home page | ❌ Not done | After launch |
| C3 | Data on an AI-Studio sandbox | Moved to Supabase (owner's project) | LIVE | ✅ Pass | Yes |
| C4 | Two servers re-implement the API | Still two (`worker.ts`, `server.ts`) | INSP | ❌ Not done | After launch |
| C5 | God files | Still large (`AdminPage` 1.2 MB code chunk) | Build output | ❌ Not done | After launch |
| SR-1 | Course files readable by any signed-in user | Enrolled + staff only (9.2) | NT "list course files" refused | ✅ Pass | Yes |
| SR-2 | Educator lookup leaked email | Server-side username sign-in (9.3) | LIVE: endpoint returns only "incorrect" | ✅ Pass | Yes |
| SR-3 | No backups | Waiting for the Pro plan (10.2) | LIVE management API: free plan, `backups: []`, no point-in-time restore | ❌ **Open** | **Blocks launch** |
| SR-4 | Leaked-password check off | Waiting for the Pro plan | LIVE auth config: `password_hibp_enabled: false` | ❌ Open | Blocks launch |
| SR-5 | Rate limits only in memory | Cloudflare shared limits (9.4) | LIVE: bindings present (`RL_SIGNIN`, `RL_PAYMENTS`, `RL_GENERAL`, `RL_IPN`). 30 rapid sign-ins were never refused, but they left through 18 different network addresses (max 4 per address, limit 10), so the limit was never reached. | ⚠️ **Not proven live** | Test from one address |
| SR-6 | Firebase leftovers in the security policy | Removed (9.5, 9.6b) | LIVE headers: no Firebase hosts | ✅ Pass | Yes |
| SR-7 | Public media could be listed | Listing removed (9.5) | NT anonymous list refused | ✅ Pass | Yes |
| SR-8 | Shop page 4.3 MB | Images compressed (9.6) | LIVE: Shop 4.2 MB total, of which images 1.3 MB and code 2.1 MB | ⚠️ Partial: images fixed, code is now the bulk | After launch |
| SR-9 | Footer sign-ups unconfirmed | Not changed | — | ❌ Open (low) | After launch |
| SR-10 | Data-service speed warnings | Fixed (9.7) | LIVE advisor: only 12 "unused index" notes (normal at low traffic) | ✅ Pass | Yes |
| SR-11 | Refused profile write at sign-in | Fixed (9.7) | E2E: no page errors | ✅ Pass | Yes |
| B1 | Error screen after a new version | Reload once (9.10) | UT + stale-file test in 9.10; error log: last "Failed to fetch dynamically imported module" on 21 Dec, none since the 22 Dec fix | ✅ Pass | Yes |
| B2 | Admin-console crash (#300) | Setup order fixed (9.11) | UT hooks-order test; error log: none since 20 Dec | ✅ Pass | Yes |
| B3 | "Cloud Firestore" wording | Reworded (9.10, 9.12) | UT `noFirebaseWording.test.ts` | ✅ Pass | Yes |
| B4 | No admin sign-in in the Shop footer | Not changed (by decision) | — | — | Owner decision |

---

## C. Security verification results

### Live server (Cloudflare Worker), tested with no sign-in

| Test | Result |
|---|---|
| Start a payment / refund / check, with no sign-in or a fake token | 401 refused (all 4) |
| Start a payment, sign in by username, or file an error report from another website | 403 "Untrusted request origin" |
| Cross-site preflight from another website | 403 |
| Pesapal notification with made-up or script-like ids | Not marked paid. The server re-asks Pesapal for the status and checks it against the stored amount, currency and tracking id (`src/utils/pesapalPayments.ts:287–330`, `payment_record_result`). |
| Unknown `/api` path | 404 |
| Security headers | Present: HSTS (1 year, preload), Content-Security-Policy with `frame-ancestors 'self'` and `script-src 'self'`, nosniff, Referrer-Policy, Permissions-Policy, COOP |
| HTTPS | TLS 1.3; certificate valid until 30 Jan 2027 |
| Secrets in the downloaded site code or repository | None found. Only the public address and publishable key. Server secrets are Cloudflare secrets (`PESAPAL_CONSUMER_KEY/SECRET`, `SUPABASE_SECRET_KEY`). |

### Live data service, tested with no sign-in (publishable key only)

| Test | Result |
|---|---|
| Read payments | Refused (401) |
| Read profiles, orders, admins | 0 rows |
| Read lesson text of paid courses directly | 0 rows (free-course text is readable, by design) |
| List course files | 0 |

### Local copy, tested with real accounts (57 attempts)

**Refused for an anonymous visitor:**
- reading 14 private record types;
- creating products or changing prices;
- the admin payments list;
- placing orders;
- all uploads.

**Refused for a signed-in learner:**
- **Taking power:** making themself an admin, adding themself to the admin list.
- **Other people's data:** reading their profiles, orders, payments, submissions or notifications, and listing their files.
- **Faking payments:** creating or marking payments paid; marking their own order paid or changing its total; checkout at a fake price; requesting refunds.
- **Course rules:** unlocking a paid course, issuing a certificate, making a paid course free, seeing quiz answers.
- **Other services:** draining stock, publishing podcast episodes, listing staff.
- **Other actions:** notifying other users, uploading.

**Refused across services:**
- A Shop admin reading Education enquiries.
- An Education admin changing Shop stock.
- An Education educator publishing podcast episodes.

**Allowed:**
1. A learner can set their own `trial_ends_at` profile field. **Harmless:** the real trial is computed by the server from the sign-up date (`private.free_trial_ends_at()`), confirmed with `my_free_trial`.
2. **Defect N1:** a customer can cancel an order already paid online through a direct request (details in section H).

### Sign-in settings (live)

- Email confirmation is required.
- Sessions expire after 1 hour, and refresh tokens rotate.
- An authenticator app can be added.
- **Gaps:**
  - leaked-password check off;
  - passwords need only 8 characters;
  - no bot check (captcha) on sign-up;
  - the allowed return addresses still include the old `sportecheducation.org` and `localhost`.

### Data-service security advisor (live)

- **Function warnings:** 19 "security definer function can be called by the public or signed-in users" warnings. I read each function body: every one checks the caller, and the public ones are intentionally public.
- **Leaked-password protection:** reported as off.

---

## D. Service-by-service verification

**Method:** I ran a production build of today's code against the local copy at three sizes: desktop 1366 px, iPad, and iPhone 13. I also read the live site.

### Sportech Education — PARTIALLY VERIFIED

| Area | Result |
|---|---|
| Academy pages (Code, Athlete, Coach, Referees) | ✅ Live: all four load, no page errors |
| Sign-up | ✅ E2E ×3 sizes: asks to confirm email |
| Sign-in, dashboard, progress, notifications | ✅ E2E ×3 |
| Open an enrolled course | ✅ E2E ×3 |
| 7-day free trial | ✅ Trial course shows 2 lessons with content; a non-trial paid course shows 0 |
| Paid enrolment request and admin confirmation | ✅ NT and IT suite (online payment only in test mode) |
| Quizzes marked by the server, certificates, transcripts | ✅ IT suite |
| Education admin console | ✅ E2E ×3: "Sportech Education Admin Console" |
| Categories | ⚠️ Live: Explore menu shows "Sports Disciplines: 0 sports" because the live `sports` table is empty (content gap, visible to visitors) |
| Real lesson experience end to end on live | ❌ Not tested. I can't sign in to the live site; the owner should do one run-through. |

### Sportech Podcast — PARTIALLY VERIFIED

| Area | Result |
|---|---|
| Episode list and player | ✅ E2E ×3: player with media |
| Demo audio delivery | ✅ Live: MP3 files 200, `audio/mpeg`, cached for a year |
| Publishing permissions and review | ✅ NT + IT (team categories, admin publishes) |
| Podcast admin console | ✅ E2E ×3: "Podcast Studio" |
| Audio uploads | ⚠️ Only clips up to 390 KB, stored inside the record. Full episodes must be links to outside hosting. Fine for launch if episodes are hosted elsewhere (e.g. Spotify or SoundCloud links). |
| Seeking within the audio | ⚠️ The server ignores "part of a file" requests (returns the whole file). Playback works; skipping ahead in long files may be slower on some browsers. |
| Search and filtering | ⚠️ Not separately tested in this audit |

### Sportech Shop — PARTIALLY VERIFIED

| Area | Result |
|---|---|
| Products, bag, checkout with pickup and pay on handover | ✅ E2E ×3 (order numbers issued) |
| My orders and cancel | ✅ E2E ×3 |
| Prices, totals and stock set by the server | ✅ NT |
| Online payment (Pesapal) | ✅ Server-side verification, amount and currency match, duplicate-payment guard (`payment_record_result`), refunds. **Test mode only.** |
| Cancel after online payment | ❌ **Defect N1** |
| Shop admin console | ✅ E2E ×3 |

---

## E. Regression testing

| Check | Result |
|---|---|
| Journey suite, the same one as task 9.9 | First run: 30 of 42 pass. **All 12 failures were in my test script, not the site:**<br>• Explore ×3: it looked for service names, but the menu lists headings first (checked by screenshot).<br>• Admin consoles ×9: the old script used the learner sign-in; admins use the footer admin sign-in.<br>Re-run with the right steps: all 9 admin journeys pass. **Final: 39 of 42 journeys pass**, and the remaining 3 Explore failures are also the script's fault. No page errors. |
| Live pages (home, 3 services, 4 academies) | 0 page errors |
| Accessibility scan, live (axe, WCAG A/AA + best practice) | **1 serious issue on every page:** the footer "Sportech Innovations" logo button's spoken name doesn't contain its visible text (`src/components/Footer.tsx:141`, `src/components/shop/ShopFooter.tsx:150`). Task 9.8d reported 0, so this is **new since 9.8d or caused by live logo data**; cause not confirmed. Sign-in window: 0 issues. |
| Shared parts (top bar, footer, cards, account menu) | No breakage seen in the journeys |
| Old errors in the live error log | B1 and B2 have not recurred since their fixes |

---

## F. Performance and quality results (all actually run)

| Check | Result |
|---|---|
| Unit tests | **176 / 176 pass** |
| Integration tests (data rules, local copy) | **92 / 92 pass** |
| Type check (`tsc --noEmit`) | 0 errors |
| Lint (`npx eslint .`) | 0 errors, 8 warnings. **But the project's lint setup only checks the two old Firebase rule files; the app code isn't linted.** A one-off lint of `src/` with React-hooks and unsafe-code rules found 0 errors. |
| Dependency vulnerabilities (`npm audit`) | 0 |
| Production build | Succeeds. 33 code files, 4.6 MB total (largest: admin 1.2 MB / 239 KB compressed; main 770 KB / 171 KB; PDF maker 388 KB, loaded only when needed) |
| Page download (live, after scrolling) | Home 4.1 MB · Education 3.0 MB · Podcast 2.9 MB · Shop 4.2 MB. Code is 1.7–2.1 MB of each. |
| Caching | Code and media files cached 1 year (immutable); pages not cached (correct) |
| Data-service speed advisor | 12 "unused index" notes only (normal at this traffic) |
| Core Web Vitals | **Not tested.** No field data yet; Lighthouse not run. |
| Console and network errors | 0 page errors. Blocked requests in my tests came from my test network (currency-rate services), not the site. |

---

## G. Production configuration assessment

| Item | Status |
|---|---|
| HTTPS / TLS | ✅ Verified on workers.dev |
| Own domain and DNS | ❌ Not set (task 10.3) |
| Places that name the test address and must change with the domain | `src/utils/siteOrigin.ts` (`PUBLIC_SITE_ORIGIN`); `connect-src` in `public/_headers`; Supabase `site_url` and return addresses; Pesapal callback and notification address; demo episode audio links |
| Sign-in return addresses | ⚠️ Remove `sportecheducation.org`, `www.sportecheducation.org` and `localhost` entries at launch |
| Google sign-in | Off (optional, 10.7) |
| Environment and secrets | ✅ Server secrets are in Cloudflare; `.env.production` holds public values only. Its comment "To roll back to Firebase…" is stale. |
| Email sending | ✅ Gmail SMTP set, sends 100 emails per hour |
| Payments | ⚠️ Pesapal **test mode** (`/api/payments/mode` → sandbox) |
| Automatic deploys | ✅ Every merge deploys; checked many times |
| Rollback procedure | ❌ Not written or rehearsed (task 10.6) |
| Error monitoring | ⚠️ Errors are recorded in the admin console, but nobody is alerted. **108 reports are open**: 85 are harmless "you are offline" notices, others are your own upload attempts. |
| Logs | ✅ Cloudflare request logs on; Supabase logs available |
| Health or uptime check | ❌ None |
| Backups and recovery | ❌ Free plan: no restorable backups, and the project can pause when idle |
| Search engines | ⚠️ `robots.txt` exists. `/sitemap.xml` returns the home page, not a sitemap. |

---

## H. Outstanding issues

| # | Issue | Severity | Where | Correction | Blocks launch? |
|---|---|---|---|---|---|
| N1 | A customer can cancel an order already **paid online** by a direct request: the order becomes cancelled and stock is returned, but the money stays paid with no refund or alert. A late payment confirmation can also leave a payment "paid" on a cancelled order. The screen hides the button, so only a deliberate request does it. | **Medium** (money and records) | `cancel_my_order` (`supabase/migrations/20261219000021_shop_cancel_restock.sql`); `mark_order_paid_after_payment` (`…20261220000028_shop_online_payment.sql`) | Refuse cancelling when `payment_status = 'paid'` (customer asks for a refund instead). Raise a refund request plus an admin alert when a payment lands on a cancelled order. New migration with tests. | **Yes**, before live payments |
| N2 | No restorable backups; free plan may pause | High | Supabase plan | Pro plan (10.2) | **Yes** |
| N3 | Leaked-password check off; 8-character minimum only; no bot check on sign-up | Medium | Supabase Auth settings | Turn on with Pro; consider requiring letters and numbers; consider Cloudflare Turnstile on sign-up | Leaked check: **Yes**. Others: no |
| N4 | Sign-in request limit not proven on the live site | Medium (unverified) | `worker.ts:780` + `wrangler.jsonc` | Test 15 attempts from one address and expect a 429 | No, but verify |
| N5 | Payments in test mode | High for selling | Cloudflare `PESAPAL_MODE` and secrets | Live keys after Pesapal approval (10.9) | **Yes**, for online payments |
| N6 | No own domain; test address hard-coded in 4 places | High | See section G | Task 10.3 | **Yes** |
| N7 | No alerting on errors; 108 open reports; no uptime check | Medium | Admin console / Cloudflare | Task 10.6; stop recording plain "offline" notices as errors | **Yes** (minimal alerting) |
| N8 | Legal: PDPO registration, lawyer review, real contact details | High (legal) | Legal pages | Task 10.5 | **Yes** |
| N9 | Demo content live; "0 sports" in the Explore menu | Medium (trust) | Live data | Remove demo, add real content and sports (10.8) | **Yes** |
| N10 | Footer logo button: spoken name doesn't contain visible text | Low (WCAG 2.5.3) | `Footer.tsx:141`, `ShopFooter.tsx:150` | Make the label start with the visible words, or remove the extra label | No |
| N11 | Podcast audio and video upload only up to 390 KB, stored inside records | Medium (feature) | `talkHelpers.ts:676`, `SportechTalksAdminTab.tsx` | Upload to the media storage bucket (with draft protection) | No, if episodes are hosted elsewhere |
| N12 | Lint doesn't check app code | Low (quality) | `eslint.config.mjs` | Add TypeScript/React lint for `src/` | No |
| N13 | `/sitemap.xml` returns the home page | Low (search) | `public/` | Add a real sitemap (10.4) | No |
| N14 | Audio server ignores "part of a file" requests | Low | Cloudflare static files | Check after moving to the domain; or serve audio from Supabase Storage | No |
| N15 | Stale "roll back to Firebase" comment | Low | `.env.production` | Delete the comment | No |
| N16 | Large code download (1.7–2.1 MB per page) | Low–Medium (mobile data) | Build | Split the main and admin code further | No |
| N17 | Structural debt: god files, two servers, Firebase-style compat names, one shared user record, no real page addresses | Low now | `AdminPage.tsx`, `server.ts`/`worker.ts`, `src/backend/compat/` | Schedule after launch | No |

---

## I. Professional quality assessment

| # | Dimension | Status | Score | Evidence and what holds it back |
|---|---|---|---|---|
| 1 | Security | PARTIALLY VERIFIED | **74** | **For:** row-level rules on all 48 tables (0 without rules, 178 rules); 55 of 57 local attack attempts and 15 of 15 live requests refused; server-side payments; strong headers; no exposed secrets. **Against:** N1, the leaked-password check off, no bot check, sign-in limit unproven. |
| 2 | Functionality | PARTIALLY VERIFIED | **72** | **For:** all main journeys pass on 3 sizes, and the 3 admin consoles work. **Against:** online payments only in test mode, podcast uploads small-only, no full live run-through by a signed-in user. |
| 3 | Reliability | PARTIALLY VERIFIED | **66** | **For:** B1 and B2 fixed with no recurrence; 0 page errors. **Against:** no alerting, free-plan pausing, timeouts in the error log. |
| 4 | Data integrity | PARTIALLY VERIFIED | **72** | **For:** server-side prices, stock and totals; duplicate-payment and amount checks; 92 rule tests. **Against:** N1, and no backups. |
| 5 | Performance | PARTIALLY VERIFIED | **60** | **For:** images compressed, long caching. **Against:** pages 2.9–4.2 MB, 1.2 MB admin chunk; Core Web Vitals not measured. |
| 6 | User experience | PARTIALLY VERIFIED | **72** | **For:** consistent design on desktop, tablet and phone; loading and empty messages. **Against:** demo content, "0 sports" menu entry, plain-language error wording still technical in places. |
| 7 | Accessibility | PARTIALLY VERIFIED | **78** | **For:** keyboard, dialogs, contrast and structure work from 9.8a–d. **Against:** 1 serious scanner issue on every page (N10); no real screen-reader test. |
| 8 | Maintainability | PARTIALLY VERIFIED | **58** | **For:** 268 automated tests; migrations as the source of truth; tracker kept. **Against:** app code not linted, very large files, two servers, Firebase-era names. |
| 9 | Scalability | PARTIALLY VERIFIED | **60** | **For:** indexes in place, shared request limits. **Against:** free plan limits, media stored inside records, large code bundle. |
| 10 | Deployment readiness | PARTIALLY VERIFIED | **50** | **For:** automatic, verified deploys; HTTPS. **Against:** no domain, test address hard-coded, test-mode payments, rollback not written or rehearsed. |
| 11 | Privacy and data protection | PARTIALLY VERIFIED | **55** | **For:** each person sees only their own data (NT); error reports only for the super admin; legal pages exist. **Against:** PDPO registration and lawyer review pending; footer sign-ups unconfirmed. |
| 12 | Monitoring and recovery | FAILED | **35** | **For:** errors recorded; Cloudflare and Supabase logs. **Against:** no backups, no alerting, no uptime check, 108 unhandled reports. |

**Unweighted average: 63 / 100.** This isn't a pass mark. It reflects a well-protected app whose operations side (backups, alerts, domain, live payments, legal) isn't in place yet.

---

## J. Final production readiness verdict

**2 – CONDITIONALLY READY: REMAINING BLOCKING ISSUES MUST BE FIXED.**

**Why not "Approved" or "Ready for staging":**
- These blockers aren't fixed yet: N1 (code), N2 backups, N3 leaked-password check, N6 domain, N7 alerting, N8 legal, N9 content.
- Online selling also needs N5, the live payment keys.
- Several items can only be checked once the domain and live keys exist, such as payment notifications to the real address and the email links.

**Why not "Not ready":** the core protections that matter most were independently verified, and all pass:
- payments;
- certificates;
- course access;
- each person seeing only their own data;
- admin limits per service.

---

## K. Final release checklist

**Code (my tasks, each with your approval):**
- [ ] Fix N1 (cancel after online payment) with tests.
- [ ] Fix N10 (footer logo label).
- [ ] Prove the sign-in limit on the live site (N4).
- [ ] Add a real sitemap (N13) and remove the stale comment (N15).

**Your actions:**
- [ ] Upgrade Supabase to Pro; confirm a backup exists; turn on the leaked-password check (10.2).
- [ ] Choose and buy the domain; add it to Cloudflare (10.3). Then I update the 4 places in section G and remove the old return addresses.
- [ ] Real contact details, lawyer review, PDPO registration (10.5).
- [ ] Choose an alert email; set up an uptime check (10.6).
- [ ] Remove the demo content; add real courses, products, episodes and sports (10.8).
- [ ] Pesapal live approval and live keys entered in Cloudflare (10.9).
- [ ] Confirm the right to use the brand logos (e.g. Nike) in photos.

**Launch day (10.10):**
- [ ] On the real domain: sign up, confirm the email, sign in, take a course, play an episode, buy a product, and make one small real payment plus a refund.
- [ ] Check the error log is clean.

---

## L. Final recommendations (safe after the first release)

1. Store podcast audio and video in the media storage bucket instead of inside records (N11), with draft protection.
2. Lint the app code (N12) and split the largest files (`AdminPage.tsx`, `AuthContext.tsx`, `App.tsx`).
3. Keep one server for `/api` (`worker.ts`) and retire the duplicate logic in `server.ts`.
4. Real page addresses for courses, episodes and products, for sharing and search engines (C1).
5. Smaller code downloads per page (N16); measure Core Web Vitals with real visitors.
6. Footer sign-up confirmation emails (SR-9); bot check on sign-up.
7. Rename the Firebase-style internal names (`src/backend/compat/`, `src/firebase/`) gradually.
8. A real screen-reader test (VoiceOver or TalkBack).
9. Separate each service's data from the shared user record (X4) as the services grow.
