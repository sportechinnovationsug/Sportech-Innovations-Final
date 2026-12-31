# Sportech Innovations: development progress

Updated after every completed task. Status: ✅ done · 🔄 in progress · ⏳ awaiting approval · ⬜ not started.

## Current position

- **Current phase:** 10. Launch (phases 1 to 9 complete)
- **Current task:** 10.2 Backups: waiting for the owner to upgrade Supabase. Interface polish continues on request (10.1b–10.1s done; Podcast page complete).
- **Next recommended task:** 10.2 Backups (Supabase Pro plan). The switch to live payments (checklist D) waits for the owner's Pesapal live account.

## Phases and tasks

### Phase 0: Migration to Supabase (before this plan) ✅
Firebase → Supabase migration, live on workers.dev, Gmail email sender, owner super-admin account,
certificate/share links on workers.dev. Details: `docs/SUPABASE_MIGRATION.md`. Pull requests #1–#7.

### Phase 1: Audit and foundation
| # | Task | Status |
|---|---|---|
| 1.0 | Read-only project audit and roadmap (18 Dec 2026) | ✅ |
| 1.1 | `CLAUDE.md` project guide and this progress tracker (approved 18 Dec 2026) | ✅ |
| 1.2 | Automatic deploys on merge into main (GitHub workflow + Cloudflare deploy hook); tested 18 Dec (approved 18 Dec 2026) | ✅ |
| 1.2b | Test copy (second Supabase project + test worker): deferred by owner, revisit before Phase 4 database changes | ⬜ |
| 1.3 | Fix the admin-console crash (React error #300 logged on the live site): crashed on sign-out from the console; fixed and tested locally (approved 18 Dec 2026) | ✅ |
| 1.4 | Fix the phone top bar ("Explore" button icons overlap its text): fixed in all 4 top bars; tested at 17 screen widths (approved 18 Dec 2026) | ✅ |
| 1.5 | Check the "Confirmation link expired" reports: the link had worked; it was opened again later. Now shows "Email Already Confirmed" when signed in (approved 18 Dec 2026) | ✅ |

### Phase 2: Tools and workflow
| # | Task | Status |
|---|---|---|
| 2.1 | Agree workflow and tools; record them in `CLAUDE.md` | ⬜ |

### Phase 3: Design system and shared UI
| # | Task | Status |
|---|---|---|
| 3.1 | Present design direction (colours, type, components) for approval | ✅ approved 18 Dec 2026 (v2) |
| 3.2 | Colours, typography, buttons | ✅ approved 18 Dec 2026 |
| 3.3a | Shared top bar styles (`common/topBarStyles.ts`), used on Education | ✅ approved 18 Dec 2026 |
| 3.3b | Shared top bar on Shop (black bar, Bag badge; Help Desk folds into the phone Explore menu below 440px) | ✅ approved 18 Dec 2026 |
| 3.3c | Shared top bar on Podcast (black bar; Share button gets a top-bar look) | ✅ approved 18 Dec 2026 |
| 3.3d | Shared top bar on the Innovations home; phone Explore menu is full-screen on all four pages | ✅ approved 18 Dec 2026 |
| 3.4 | Parent home page (opening buttons, built-in service cards, admin-only empty sections, picture-less card panels, black closing banner) | ✅ approved 18 Dec 2026 |
| 3.4b | Home page: sports logo strip just before Our services, partner logo strip just before the footer; both always shown, as on the Education page; shared logo strip restyled in the approved design, with visitor-friendly empty messages | ✅ approved 18 Dec 2026 |
| 3.5a | Footer on all four pages: black with blue accents | ✅ approved 18 Dec 2026 |
| 3.5b | Form fields: shared style (`formStyles.ts`), used on the sign-in and registration form | ✅ approved 18 Dec 2026 |
| 3.5c | Course cards: shared style (`cardStyles.ts`); Education slider, catalogue and one shared academy-page card (`AcademyCourseCard.tsx`) | ✅ approved 18 Dec 2026 |
| 3.5d | Podcast episode and Shop product cards (catalogue card and Store Highlights card) in the shared card style | ✅ approved 18 Dec 2026 |
| 3.5e | Empty and error messages: shared `EmptyState.tsx`, restyled shared notice (`PopupMessageNotice.tsx`), visitor-friendly wording on academy, catalogue, home sliders and Podcast | ✅ approved 18 Dec 2026 |

### Phase 4: Sportech Education
| # | Task | Status |
|---|---|---|
| 4.1 | Paid course unlock needs a real payment record (S1-12): learners send a request, an Education admin marks it paid (migration `20261219000009`, applied to the live database 19 Dec 2026) | ✅ approved 19 Dec 2026 |
| 4.1b | Protect paid lesson content in the database: full lessons and course materials only for staff, free courses and paid learners (only their paid units); everyone else gets the outline (migration `20261219000010`, applied to the live database 19 Dec 2026) | ✅ approved 19 Dec 2026 |
| 4.2 | Certificates issued by the system only, from real progress (S1-13): the database checks every published unit is completed, fills in course details and the grade itself, and accepts only the account's own name (migration `20261219000011`, applied to the live database 19 Dec 2026) | ✅ approved 19 Dec 2026 |
| 4.2b | Unit completion checked by the database: a unit can be marked completed only once every assignment, quiz, test, project or question in it is submitted (owner chose "work submitted"; readings and videos stay browser-reported) (migration `20261219000013`, applied to the live database 19 Dec 2026) | ✅ approved 19 Dec 2026 |
| 4.2c | Transcripts checked against real records by the database: enrolment, unit counts, completed units, every unit score (real average of graded, approved work), letters, GPAs, CGPA and totals must all match or the transcript is refused; the account's own name only (migration `20261219000014`, applied to the live database 19 Dec 2026) | ✅ approved 19 Dec 2026 |
| 4.3 | Educators see only their own learners (S1-08): learner profiles, unit progress and submission files only for learners and courses of the educator's own academies (migration `20261219000012`, applied to the live database 19 Dec 2026) | ✅ approved 19 Dec 2026 |
| 4.4 | Education home, course discovery and course pages: hero sentence and course search; calmer white academy panels; visitors see the unit outline (titles only, locked); empty course-page parts hidden; plain-language enrol buttons; free courses show only "Free"; fixed the catalogue hiding every course (empty sport filter) and a search crash on courses without a description | ✅ approved 19 Dec 2026 |
| 4.5 | Learner dashboard and progress: removed the false 30-day free-trial promise (dashboard banner and counter, sign-up, app-access, help and Membership texts); compact welcome on phones; course card fixes (no repeated "Unit 1:", "1 of 2 units unlocked", plain-language buttons); three tabs with the transcript button inside Progress; "No grades yet" / "None yet" instead of a green "Pending" and 0/0; approved colours | ✅ approved 19 Dec 2026 |
| 4.5b | 7-day free trial (owner chose: selected paid courses, 7 days from sign-up): admin tick box "Included in the 7-day free trial"; database opens ticked courses to learners in their first 7 days (sign-up date from the sign-in system, which nobody can change) once they send an enrolment request; locks again on day 8 with progress kept; certificates and transcripts still need payment; day counter on the dashboard; old browser-written 30-day trial dates no longer used. Migration `20261219000015` (applied live 19 Dec 2026) | ✅ approved 19 Dec 2026 |
| 4.6 | Quizzes marked by the database: correct answers moved to a private table only Education staff can read; new `submit_quiz` database function marks the answers and saves the graded result; learners can no longer save or change a quiz score themselves. Quiz results screen (score, each question right or wrong, correct answer and explanation). Grades record the educator's real name. Quiz, assignment and grading windows in the approved design. Migration `20261219000016` (applied live 19 Dec 2026) | ✅ approved 19 Dec 2026 |
| 4.7 | Educator workspace: short header (no badges or big logo), section bar that fits (all 8 sections on desktop, a "Section" list on phones), no broken course pictures, plain wording (no capitals or emojis; e.g. "Create material", "Send for approval"), approved colours. Fixed: "Password and security" always jumped back to "My courses" for educators. No database changes | ✅ approved 19 Dec 2026 |

### Phase 5: Sportech Podcast
| # | Task | Status |
|---|---|---|
| 5.1 | Hide draft episodes from the public (S1-07): the database shows only published episodes, showcase items (highlights and posters) and episode chat to visitors and listeners; Podcast admins and the host who created a draft still see it. Migration `20261219000017` applied live | ✅ approved 19 Dec 2026 |
| 5.2 | Podcast team, topics and review (S4-01, S4-03), in three parts. Owner's direction: hosts are Sportech staff with accounts, roles and podcast categories; their topics need admin approval | ✅ approved 19 Dec 2026 |
| 5.2a | Podcast team accounts and roles: new "Podcast team" section for Podcast admins (staff account, role Host or Producer, categories Tech / Sports / Sports Tech, status Active or Paused). Only active team members can create or change episodes, highlights and posters; Education-only educators lose Podcast access. Migration `20261219000018` applied live | ✅ approved 19 Dec 2026 |
| 5.2b | Topic proposals: team members propose topics (title, category from their own, summary, planned guests and date) and follow the decision; a Podcast admin approves, rejects with a note, or reopens. Only Podcast admins decide; the wording stays the member's. Migration `20261219000019` applied live | ✅ approved 19 Dec 2026 |
| 5.2c | Review before publishing: team members save episodes, highlights and posters as drafts in their own categories (optionally linked to an approved topic) and press "Send for review"; a new "Review" section lets a Podcast admin publish or send back with a note. Members cannot publish, feature, unpublish, delete or change published content; chat moderation can only pin or mark answered (S4-03). Migration `20261219000020` applied live | ✅ approved 19 Dec 2026 |
| 5.3 | Podcast pages for listeners: visitors see published episodes with "Sign in to listen" (playing and chat still need an account); cleaner opening section (name once, one sentence, no zero counters, no empty area); episode window closes with Escape, title shown once, "Open original" link; plain wording; approved colours on the Podcast page, player and highlight window. No database change | ✅ approved 19 Dec 2026 |
| 5.4 | Podcast console and Studio restyle: fixed the invisible Studio heading (now "Podcast Studio"); one section bar for admins with plain labels (Episodes, highlights and posters · Review · Podcast team · Topic proposals · Podcast logo · Page text and footer), a Section drop-down on phones, duplicate Preview removed; plain Studio wording (New video episode, Start live session, Unpublish, Add video…); approved colours in the Podcast console, Studio, highlights editor and logo section. Shared admin console header left for a separate task. No database change | ✅ approved 19 Dec 2026 |
| 5.3 | Episode pages and audio player | ⬜ |
| 5.4 | Publishing workflow | ⬜ |
| 5.5 | Listener engagement | ⬜ |

### Phase 6: Sportech Shop
| # | Task | Status |
|---|---|---|
| 6.1 | Inspect and plan (survey only, no changes). Works: server-side prices and stock in `place_order`, delivery fees, own-orders-only, order confirmation, phone layout. Found: cancelling doesn't return stock; customers can't cancel; checkout never says how or when to pay; visitors must sign in to add to bag; jargon button "PROCEED TO ORDER FULFILLMENT"; 4 cart buttons have no text label; no pickup points set up | ✅ approved 19 Dec 2026 |
| 6.2 | Stock returned when an order is cancelled or a waiting order is deleted; a cancelled order can't be reopened; customers cancel their own waiting orders (`cancel_my_order`, migration `20261219000021`) | ✅ approved 19 Dec 2026 |
| 6.3 | Pay on delivery or pickup (owner's choice, until Phase 8): checkout, confirmation and order list say how to pay; orders start unpaid; only a Shop admin marks paid (database stamps who and when); cancelled orders can't be marked paid (migration `20261219000022`) | ✅ approved 19 Dec 2026 |
| 6.4 | Visitors fill the bag without signing in; sign-in is asked at checkout and checkout opens afterwards with the bag kept; plain bag and checkout wording ("Go to checkout", "Checkout", "Delivery fee"); cart buttons named per product | ✅ approved 19 Dec 2026 |
| 6.5 | Shop admin console: honest figures (paid sales, waiting for payment, orders to handle; cancelled never counted); Sold out badge; plain labels; quick order filters (To handle, Not paid yet, Paid, Cancelled); order cards on phones; named menu button | ✅ approved 19 Dec 2026 |
| 6.6 | Sales reports: new Reports section (paid sales by day/week/month chart + table, best sellers, unpaid orders to follow up after 3 days, cancelled count, period buttons, spreadsheet download safe against formulas); no database change | ✅ approved 19 Dec 2026 |

### Phase 7: Shared services
| # | Task | Status |
|---|---|---|
| 7.1 | Shared services: look first and plan (survey of navigation, accounts, admin scoping, notifications; no app changes) | ✅ 19 Dec 2026 |
| 7.2 | Admins limited to their own service (S1-04 enquiries and error reports, S1-05 Education admins editing the parent site, S1-06 admin with no service = Education admin); database change | ✅ approved 19 Dec 2026 |
| 7.3 | One account menu in every service (same links to My courses, My orders, Podcast; one role name); parent "My Account" becomes a hub across services instead of opening the Education dashboard | ✅ approved 19 Dec 2026 |
| 7.4 | In-app notifications (bell): enrolment approved, work graded, podcast item sent back or published, topic decided, order paid or dispatched; database change | ✅ approved 19 Dec 2026: bell in all four top bars; migration `20261219000024` applied live |
| 7.5 | Footer "updates" sign-up forms really saved (today they only stay in the visitor's own browser) and visible to admins; email sending later needs an email service account | ✅ approved 19 Dec 2026: migration `20261219000025` applied live; also fixed the account menu opening off-screen since 7.4 |

### Phase 8: Monetisation
| # | Task | Status |
|---|---|---|
| 8.1 | Compare payment providers for Uganda/East Africa; owner chooses (`docs/MONETISATION_PLAN.md`) | ✅ 20 Dec 2026: owner chose **Pesapal** |
| 8.2 | Payments foundation in Pesapal's sandbox: `payments` table, Worker routes `/api/payments/start`, `/check`, `/pesapal-ipn`; paid only after the server checks with Pesapal and the amount matches; no double charges | ✅ approved 20 Dec 2026: migration `20261220000026` applied live; payments stay off until the owner saves the keys; real sandbox check pending |
| 8.2b | Real Pesapal sandbox check (20 Dec 2026): sign-in, notice address and payment creation work; the status check wrongly failed for an unpaid order (Pesapal answers "Pending Payment" as an error), now treated as "not paid yet" | ✅ approved 20 Dec 2026 |
| 8.3 | Pay now online for paid courses (Pesapal): price from the database; a confirmed payment unlocks the whole course for that learner automatically and replaces any waiting manual request; "Pay another way" and the admin's "Mark as paid" stay; a message after returning from Pesapal | ✅ approved 20 Dec 2026: migration `20261220000027` applied live |
| 8.4 | Pay now online for Shop orders (Pesapal): button on the order confirmation and in My orders; a confirmed payment marks the order paid ("Paid online") and the customer is told; an online payment can't be undone with "Undo" (refund only); pay on delivery stays | ✅ approved 20 Dec 2026: migration `20261220000028` applied live |
| 8.5 | Refunds and an "Online payments" list in the Shop and Education admin consoles: admin asks for a full refund with a reason, the server sends it to Pesapal, the owner approves it in the Pesapal account, "Check refund" records it; a refunded course is closed again and a refunded order shows "Refunded"; customer notified | ✅ approved 20 Dec 2026: migration `20261220000029` applied live |
| 8.6 | Podcast sponsors billed by invoice: Podcast admins record sponsors (logo, website, private contact), which episodes they cover (all, one category or chosen episodes), dates, price, invoice number and paid/unpaid; printable invoice and spreadsheet; a "Sponsored by" spot on covered episodes while running; visitors only see name, logo and website | ✅ approved 20 Dec 2026: migration `20261220000030` applied live |
| 8.7 | Payments go-live checklist (`docs/PAYMENTS_GO_LIVE.md`): owner's business/legal items, one sandbox payment and refund on the live site with the owner, site changes still needed (payment terms, Test/Live label), and the switch steps with rollback | ✅ approved 20 Dec 2026: sandbox test on the live site passed (payment end to end; refund request accepted by Pesapal, approval to be checked on the live account); test data removed |
| 8.8 | Terms of service: "Payments and Refunds" (Pesapal, UGX, when courses open, pay online or on delivery, 7-day full refunds, how to ask); privacy policy: "Payments" section and corrected storage text (Supabase, Cloudflare); "Test mode" / "Live mode" label on the admin payment lists | ✅ approved 20 Dec 2026 |

### Phase 9: Security, quality, performance
| # | Task | Status |
|---|---|---|
| 9.1 | Security and quality review (read-only), report now in the Git history | ✅ approved 20 Dec 2026 |
| 9.2 | Course files readable only by staff and learners with access | ✅ approved 20 Dec 2026 (live database updated) |
| 9.3 | Stop the educator username lookup revealing emails | ✅ approved 20 Dec 2026 (live database updated) |
| 9.4 | Stronger request limits on the server addresses | ✅ approved 20 Dec 2026 |
| 9.5 | Tighten security policy; stop starting Firebase on Supabase; stop media listing | ✅ approved 20 Dec 2026 (live database updated) |
| 9.6a | Compress site images (38 MB → 10 MB; Shop page 8.2 MB → 4.6 MB) | ✅ approved 20 Dec 2026 |
| 9.6b | Remove the Firebase code and `firebase-applet-config.json`; PDF tool loads only when downloading (code per page 3.1 MB → 1.7 MB) | ✅ approved 20 Dec 2026 |
| 9.7 | Database speed fixes (17 tables' write rules split so reads check one rule, course-activity email read once per query, podcast topic index); admin sign-in no longer sends a profile write the database refuses | ✅ approved 20 Dec 2026 |
| 9.8 | Accessibility check (report now in the Git history; 1 critical, 4 major, 4 minor) | ✅ approved 20 Dec 2026 |
| 9.8a | Sign-in and 16 other customer pop-up windows usable by keyboard: focus moves in, Tab stays inside, Escape closes, focus returns (`src/hooks/useDialogA11y.ts`) | ✅ approved 20 Dec 2026 |
| 9.8b | Colour contrast: grey text one shade darker site-wide, red-600 = Sportech red, and 8 faint items fixed; scanner finds 0 contrast failures on 20 page views | ✅ approved 20 Dec 2026 |
| 9.8c | Page structure: "Skip to main content" link on every page (goes to the page's main heading), one main region per page, footer and dashboard headings in order, logo and account-menu spoken names include the visible words; card and slide names move to 9.8d with the card rebuild | ✅ approved 20 Dec 2026 |
| 9.8d | Cards, carousels and tap targets: 8 course, product, episode and slide cards open through a real button on their title (whole card still clickable, small "+" buttons stay separate), carousel dots and footer legal links get 24px tap areas; scanner finds 0 problems on all pages | ✅ approved 21 Dec 2026 |
| 9.9 | Full test pass on desktop, tablet and phone: all automatic checks pass, all main journeys pass on 3 screen sizes; 2 bugs and 2 small items found (report now in the Git history) | ✅ approved 21 Dec 2026 |
| 9.10 | Fix: when a new version went live while the site was open, the page reloads once to fetch it instead of showing "Something went wrong" (B1); the admin timeout message no longer says "Cloud Firestore" (B3) | ✅ approved 21 Dec 2026 |
| 9.12 | Wording clean-up: about 150 messages (mostly admin-only) no longer mention Firebase or Firestore, and, at the owner's request, visible text no longer uses the word "database" (plain words such as "Saved." instead); admin help links now open the Supabase dashboard; the old prototype audit PDF is labelled "archived"; new test `tests/noFirebaseWording.test.ts` guards it | ✅ approved 24 Dec 2026 |
| 9.11 | Fix: rare crash, React error #300 (B2). Cause: the admin console declared one piece of state (payment confirmation, task 4.1) after its early exits, so it crashed when an admin was signed out while the console was open (for example from another tab). Moved it before the early exits; new test checks every component for this mistake | ✅ approved 21 Dec 2026 |

### Phase 10: Launch
| # | Task | Status |
|---|---|---|
| 10.1 | Launch plan (`docs/LAUNCH_PLAN.md`) | ✅ approved 24 Dec 2026 |
| 10.0 | Final verification audit (report now in the Git history): verdict conditionally ready | ✅ 24 Dec 2026 |
| 10.0a | Fix N1: paid orders can't be cancelled by the customer; late payments on cancelled orders flagged for refund | ✅ approved 24 Dec 2026 |
| 10.0b | Fix N10: footer logo's spoken name includes its visible slogan | ✅ approved 24 Dec 2026 |
| 10.0c | Small audit items: N4 sign-in limit proven live (10 tries, then blocked); N13 real sitemap; N15 stale Firebase comment removed | ✅ approved 24 Dec 2026 |
| 10.1b | Interface polish 1: sign-in and register window redesigned (black brand panel with the service logos, Azonix service name and pitch lines, short wording); behaviour unchanged | ✅ approved 24 Dec 2026 |
| 10.1c | Interface polish 2: the "Verify your email" and two-step verification screens restyled to match the new sign-in window; shorter wording | ✅ approved 24 Dec 2026 |
| 10.1d | Interface polish 2b: sign-in window's left panel changed from black to a milky textured background with water droplets (drawn in code, no image file); right panel unchanged | ✅ approved 24 Dec 2026 |
| 10.1e | Interface polish 3: email-confirmation screens outside the sign-in window (top strip, dashboard, Podcast, Education home) restyled to match, with plain wording; stray green "Success" box removed from the window's verify screen | ✅ approved 25 Dec 2026 |
| 10.1f | Interface polish 4: top bar menus. One shared style for the four Help menus, the account menu and notifications (larger text, blue icon tiles, plain labels); menus span the screen on phones; signed-in bars no longer overlap at 320 and 390 px | ✅ approved 25 Dec 2026 |
| 10.1g | Top bar logo keeps clear of the Explore button: the logo zoom setting no longer makes an uploaded logo cover Explore or spill past the bar's edge, at any screen width | ✅ approved 25 Dec 2026 |
| 10.1h | Interface polish 5: Education home page. Academy rows with their logos and lighter frames; courses without a picture get a branded cover; new "Start learning with Sportech" panel (milky texture, academy logos); no blank gap when there is no billboard; logo zoom applied in round logos (also in the sign-in window) | ✅ approved 25 Dec 2026 |
| 10.1i | Interface polish 6: learner dashboard. Welcome header with the milky brand side and the academy logo; plain section titles (My courses, Assignments and quizzes, Grades and feedback, Questions to instructors) and shorter text; academy names instead of codes; courses without a picture get a branded cover; friendlier empty states; faint text darkened and the marks tables reachable by keyboard; behaviour unchanged | ✅ approved 25 Dec 2026 |
| 10.1j | Interface polish 7: study room window. Header with the academy logo, course and unit; simple unit list (Unlock price, locked and done states); unit heading with duration; unit instructor card with Praise and Ask instructor; plain section tabs and filters (no emoji or capitals); shorter checklist and buttons; footer progress bar. The room, the praise/question window and the quiz window are now proper windows for screen readers and keyboards (Escape closes the top window only; a quiz is not closed by Escape). Same learning area on the course page and the educator workspace. Behaviour unchanged | ✅ approved 25 Dec 2026 |
| 10.1k | Interface polish 8: course page. Milky cover with the academy logo when there is no picture, plain chips, larger title, "Taught by", simpler fee box, short enrolment and unlock wording, "What you'll learn" / "Before you start" / "What you'll study", units open one at a time with a clear locked state, shorter unenrol question; fixes faint text and the Share button name. Educator and admin wording kept; behaviour unchanged | ✅ approved 25 Dec 2026 |
| 10.1l | Course page: darker green "Free" label so it is readable (found on the live site after 10.1k) | ✅ approved 25 Dec 2026 |
| 10.1m | Interface polish 9: course catalogue. Milky header with the academy logo and a plain title; one filter panel (Category, Topic, Sport, Level) with removable filter tags and a course count; quiet category headings instead of coloured banners; branded covers for courses without a picture; shorter join and sign-in wording. Fixes: Referees courses were labelled "Coach"; category counts included other academies; courses with no unit count showed "4 units"; "Show all courses" now also clears the sport everywhere; the category menu closes with Escape or a click outside | ✅ approved 25 Dec 2026 |
| 10.1n | Interface polish 9b: course catalogue follow-up. The Sport filter is built from the courses' own sports (the managed sports list in the database is empty) and sport names are shown properly (Football, Running); the page opens on "All together" when most categories hold one course, and keeps the person's own choice after that. No database change | ✅ approved 25 Dec 2026 |
| 10.1o | Interface polish 10a: round logos on the course catalogue are no longer cut off by the circle (4 of 5 were); the frame measures the logo and lowers the zoom only when needed. The "Logos & Slogans" settings are unchanged | ✅ approved 25 Dec 2026 |
| 10.1p | Interface polish 10b: top of the Podcast page. Shorter banner; tidier sign-in, verify-email and add-Podcast boxes; simple All / Video / Audio buttons; one featured episode that only the visitor changes (no automatic sliding), opened by mouse or keyboard, ordered live, featured, playable, upcoming; branded cover when there is no picture; repeated title, counts strip and technical wording removed. Access rules, player and staff tools unchanged | ✅ approved 25 Dec 2026 |
| 10.1q | Interface polish 10c: Podcast audio and upcoming episodes. Full titles, branded covers, 40 px share and staff buttons; every card opens by keyboard from its title; upcoming audio is listed once (under upcoming, soonest first) with a plain countdown and correct wording; poster text sits under the poster; signed-in members without the Podcast are taken to the box that adds it. Access rules and player unchanged | ✅ approved 25 Dec 2026 |
| 10.1r | Interface polish 10d: Podcast episode list. One filter panel (Format, Category, Topic, Language, Show) offering only choices that episodes have, with removable tags and a count; repeated All / Video / Audio buttons and format buttons removed; one shared episode card (branded cover, date or length, full title, speaker) used here and for upcoming sessions; up to 9 episodes open all together, longer lists by category | ✅ approved 26 Dec 2026 |
| 10.1s | Interface polish 10e: Podcast loading, videos, shorts and player. "Loading episodes…" instead of "coming soon" while loading; highlights and shorts use the shared card style and open by keyboard; the clip viewer keeps the keyboard inside its window; the episode player, audio controls and clip viewer restyled in white with larger buttons and plainer wording. Playback, live detection, access and comments logic unchanged | ✅ approved 26 Dec 2026 |
| 10.1t | New production readiness audit (`docs/PRODUCTION_READINESS_AUDIT.md`), replacing the five earlier audits; every earlier finding re-checked and unfinished ones carried over. Rating 57%: not ready for a public launch, ready for a small invited test without real payments | ✅ approved 26 Dec 2026 |
| 10.1u | Fix: blank page and crashes around a release. Cause 1: the reload from task 9.10 cancelled the browser's error, so the page crashed ("reading 'default'") while waiting for the reload. Cause 2: when the main code file was not there yet, nothing could recover. Now: the page says "Loading the latest version", `public/start-recovery.js` retries a failed start up to 3 times and then shows a "Try again" button, and missing code files answer "not found" instead of the home page. 5 new tests | ✅ approved 26 Dec 2026 |
| 10.1v | Automatic checks before every release: `.github/workflows/checks.yml` (type check, unit tests, build) runs on every pull request and again after merging; `deploy.yml` contacts Cloudflare only if they pass, otherwise the live version stays | ✅ approved 26 Dec 2026 |
| 10.1w | Honest wording: unproven claims ("accredited", "Google Cloud Infrastructure", "Verified…", "100% Authentic", "Official sports gear") removed from public pages, and a "Test mode: no real money is taken" notice beside every online payment button. The notice follows the server's PESAPAL_MODE and disappears when payments go live. 9 new tests | ✅ approved 26 Dec 2026 |
| 10.1x | Test payments no longer count as real ones: while payments are in test mode, the server lets only the super admin start or complete one. Other visitors see "Online payment is coming soon" and use "Pay another way" or pay when a Shop order arrives. With PESAPAL_MODE set to "live" it opens for everyone. No database change. 5 new tests | ✅ approved 26 Dec 2026 |
| 10.1y | Profile emails always match the sign-in email: the database fills in the profile copy itself and updates it when a sign-in email changes (migration `20261226000036`). No app screens change. 15 new database checks | ✅ approved 26 Dec 2026, applied to the live database |
| 10.6a | Alerts: GitHub looks at the live site about every 15 minutes (website, database, sign-in, new errors) and emails the owner through a GitHub notice that opens once per problem and closes by itself. New address `/api/status` gives only yes/no answers and a number. 6 new tests | ✅ approved 27 Dec 2026 |
| 10.6b | Order and course emails: 11 designs, a queue in the database (migration `20261227000037`) and a sender on the Cloudflare server that runs every 2 minutes through Gmail. Only confirmed sign-in emails receive them; at most 300 a day. It stays silent until the owner enters the `GMAIL_APP_PASSWORD` secret. 10 new app tests, 27 new database checks | ✅ live 27 Dec 2026; new order, order received and cancelled emails proven with a real test order (one landed in Spam: needs an own domain) |
| 10.6c | Site alerts from the Cloudflare timer: every 10 minutes the server checks the pages, the stored data, sign-in, new errors and stuck emails, and emails the owner once when a problem starts and once when it is over (also on the in-app bell). Added because the GitHub timer of 10.6a had not run; GitHub stays as a backup. Needs a small Cloudflare storage space (KV `SITE_MEMORY`). No database change. 6 new tests | ✅ live 27 Dec 2026, test alert received |
| 10.6d | Shop: cancelling an order asks in our own box with clear buttons ("Yes, cancel my order" / "Keep my order"), for customers and Shop admins, and the order screen says where the email goes and to check Spam. 2 new tests | ✅ approved 27 Dec 2026 |
| 10.5a | Parent consent, step 1: date of birth at sign-up, asked once of existing accounts; under-18s are told parent sign-up is coming and nothing about them is saved; the date itself is never kept. The database refuses orders, enrolments, payments, hand-ins and chats without a confirmed age (migration `20261227000038`). Terms and privacy policy updated. 3 new app tests, 24 new database checks | ✅ approved 27 Dec 2026, migration applied |
| 10.5b | Parent consent, step 2: an under-18 gives only a parent's email; the parent gets an email, uses an own adult account, reads what is kept and agrees (nothing ticked beforehand); an administrator phones the parent and approves or refuses; only then can the child sign up. The database refuses orders and payments by a child, and chat messages unless the parent allowed them (migration `20261227000039`). Requests are deleted after 7 days without an answer. A new Google account of an under-18 is deleted at once. Enquire, newsletter, contact and policy texts updated. 7 new app tests, 48 new database checks | ✅ approved 27 Dec 2026, migration applied |
| 10.5b fix | Join always opens the normal form: an earlier under-18 answer on the same phone is no longer remembered. Before anyone is told they are under 18, the website asks whether the chosen date is right, so a wrong tap can be corrected (sign-up and the question after signing in) | ✅ approved 27 Dec 2026 |
| 10.5b fix 2 | The approval link in the owner's email opens the administrator sign-in and then the request list when the owner is signed out; the same for a parent whose request is no longer open. Clearer words for a child whose request Sportech has not approved yet | ✅ approved 27 Dec 2026 |
| 10.5c | Parent consent, step 3: parents see their children's accounts under My children in Account settings, allow or stop chat messages, and withdraw. Withdrawing closes the account at once; everything is deleted after 30 days, and until then the parent can open it again. Permission lasts one year, with reminders 30 and 7 days before. At 18 the parent's part ends. Children see plain messages in the Shop, on payment buttons and in chats; Education admins can close an account for a parent (migration `20261227000040`, run by the Worker's timer). 4 new app tests, 72 new database checks | ✅ approved 27 Dec 2026, migration applied |
| 10.5c fix | On a paid course a child sees "Send a request" and "Request single units" instead of buttons about paying; adults see the same as before | ✅ approved 27 Dec 2026 |
| 10.6e | All test content deleted from the live site on 27 Dec 2026: courses, lessons, category, enrolment, products, demo pickup point, podcast episodes, test orders, test child, old error reports. The owner has a copy of the content | ✅ approved 27 Dec 2026 |
| 10.6f | A draft course is really hidden: only administrators and educators of its academy and learners already in it can see it; nobody new can open it, read its lessons or send a request (migration `20261227000041`). Empty Shop and category areas say "coming soon" to visitors. 2 new app tests, 29 new database checks | ✅ approved 27 Dec 2026, migration applied |
| 10.5d | Shop rules on returns, refunds and warranty, as decided by the owner: no returns for a change of mind; a faulty, wrong or broken product is exchanged if reported within 7 days, or refunded if no exchange is possible. Help Center, checkout and Terms of Service say the same. "About" no longer speaks about the admin pages. 3 new app tests. A lawyer should check the text | ✅ approved 27 Dec 2026 |
| 10.7a | One Help Centre for the whole web app: 51 frequently asked questions for the platform and each app, searchable answers in 9 topics, each with its own address, buttons that open the right screen, and a form that reaches the admin pages (Enquiries). The Help button is the same in all four services and shows the answers that fit; also in the footers and account menu. Removed: the old Education help window (wrong file size, an always "On-Duty" sign) and the Shop's "Live Help", which answered by itself and sent nothing. The Shop admin keeps own questions and rules. Answers live in `src/help/helpContent.ts` and `helpFaqs.ts`; tests compare them with the app. No database change | ✅ approved 27 Dec 2026 |
| 10.7b | Emails about questions sent through the website (Help Centre, contact forms, Join our team): Sportech gets each new question and can press Reply to answer; the person gets a fixed "We received your message". Safety concerns are announced without their content. Limits against misuse: 5 messages a day per address, 200 in all, 30 emails a day to Sportech, 40 confirmations, one per address (migration `20261227000042`). Also: the general contact page said "sent" even when sending failed, and long messages were refused; both repaired. 5 new app tests, 29 new database checks | ✅ approved 27 Dec 2026, migration applied |
| 10.2 | Backups: Supabase Pro plan and leaked-password protection | ⬜ |
| 10.3 | Own domain, DNS, HTTPS; update the site address, Supabase sign-in addresses and Pesapal addresses | ⬜ |
| 10.4 | Search engines: sitemap, page addresses, share pictures, Search Console | ⬜ |
| 10.5 | Legal check: privacy policy and terms with real details, lawyer review list, PDPO registration | ⬜ |
| 10.6 | Watching the live site: error alerts by email, uptime check, cookie-free visitor numbers, undo procedure | ⬜ |
| 10.7 | Google sign-in in all four services. The owner set it up in Google and Supabase and signed in with it on the live site | ✅ live 29 Dec 2026 (PR #146) |
| 10.8 | Remove demo content; add real content | ⬜ |
| 10.9 | Live payments (after Pesapal approval) | ⬜ |
| 10.10 | Launch day check | ⬜ |

### Phase 11: Sportech Fitness (new service)
Planned with the owner on 27 Dec 2026: 31 small pieces, F1 to F31, each approved on its own. Same design, accounts, admin and data rules as the other services. Hidden from visitors until F17. The owner chose to build it before adding real content to the other services.
| # | Task | Status |
|---|---|---|
| F1 | Name, logo and slogan: `sportech-fitness` in the brand settings, a first logo in the family style. **Own button in the admin service switcher** with its own area (add, change and delete the logo and slogan) and its own Enquiries, like Education, Podcast and Shop (migration `20261227000043`). Nothing public. 6 app tests, 26 database checks | ✅ live 27 Dec 2026 (PR #124) |
| F2 | Fitness home page: same top bar, picture header, menus and footer as the other services, "Coming soon" message and cards. Its picture, texts and cards are added, changed, ordered and deleted in the Fitness admin area. Fitness administrators only, also in the data rules (migration `20261227000044`); visitors land on the start page. 4 app tests, 24 database checks | ✅ live 27 Dec 2026 (PR #125) |
| F3 | Fitness administrators: can be appointed in Admin Accounts and see only Fitness | ✅ live 27 Dec 2026, together with F1 (PR #124) |
| F4 | Exercise library in the Fitness admin area: add, change, show or hide, search, filter and delete. YouTube link, optional picture, steps, safety tips, level, body part, equipment. Only complete exercises can be shown; administrators only (migration `20261227000045`). 4 app tests, 27 database checks | ✅ live 27 Dec 2026 (PR #126) |
| F5 | Programme builder in the Fitness admin area: name, text, picture, level, goal, audience; weeks, training and rest days, exercises with sets, repetitions or seconds, and rest; copy, move, show or hide, delete. Exercises in use are protected (migration `20261227000046`). 4 app tests, 38 database checks | ✅ live 28 Dec 2026 (PR #127) |
| F6 | Checking: a programme is shown only after a checker approved it. Checkers are the owner and trainers the owner chooses under Checkers; a trainer cannot approve an own change; any change of the programme or its exercises needs a new check (migration `20261228000047`). 5 app tests, 37 database checks | ✅ live 28 Dec 2026 (PR #128) |
| F7 | List of approved programmes on the Fitness page: cards with picture, level, goal, weeks, training days and equipment; search and filters. Administrators only until Fitness opens (migration `20261228000048`). 3 app tests, 11 database checks | ✅ live 28 Dec 2026 (PR #129) |
| F8 | Programme page: facts, who approved it, safety note, the plan by week and day with videos, steps and safety tips. Without an account only the first training day opens (the rest is not sent). Own address `?programme=…`, phone Back button works, "See it without an account" switch for administrators (migration `20261228000049`). 3 app tests, 14 database checks | ✅ live 28 Dec 2026 (PR #130) |
| F9 | Seven health questions before the first training. Answers stay on the phone; only the date is kept, asked again after a year. One "yes" asks to see a doctor first (migration `20261228000050`). 3 app tests, 19 database checks | ✅ live 28 Dec 2026 (PR #131) |
| F10 | Training screen: one exercise at a time with video, steps and safety tips; sets, rest timer, get-ready and countdown for exercises in seconds, sound and vibration, pause, skip, stop, continue later; finished days get a "Done" mark. Only after the health questions (migration `20261228000051`). 5 app tests, 22 database checks | ✅ live 28 Dec 2026 (PR #132) |
| F11 | My fitness: next training, progress (this week, weeks in a row, total, time), started programmes and history. Only for the person. Own address `?fitness=my`; in the Fitness menu and account menu. No database change. 3 app tests | ✅ live 28 Dec 2026 (PR #133) |
| F12 | Fitness tests: add, change, show or hide and delete in the admin; test page with video, steps, safety tips, clock or stopwatch; own results with first, best, latest and a small line, also in My fitness. Results are private and need the health questions. Five hidden tests to start with (migration `20261228000052`). 6 app tests, 38 database checks | ✅ live 28 Dec 2026 (PR #134) |
| F13 | Language of the session: exercises, programmes and tests are made in English, Luganda or Swahili; people choose the language above the programmes and the tests; videos in Luganda and Swahili need English captions before they are shown, and start with them on (migration `20261228000053`). The screens stay in English (owner's choice). Live classes (F18) get the same choice. 5 app tests, 18 database checks | ✅ live 28 Dec 2026 (PR #136) |
| F14 | Under 18: the parent answers the health questions for the child in My children (no answer is saved, only the date), sees the number of finished trainings and the date of the last one, and can stop Fitness; the child reads "Ask your parent or guardian" until then (migration `20261228000054`). 3 app tests, 33 database checks | ✅ live 28 Dec 2026 (PR #137) |
| F15 | Paid programmes: a price for each programme (paid once, first training day free to try), Pesapal like courses (test mode), a parent buys for a child, "Mark as paid" and the list of people, online payments with refunds under Payments in the Fitness admin; who trained with a free programme keeps it (migration `20261228000055`). 5 app tests, 52 database checks | ✅ live 28 Dec 2026 (PR #138) |
| F16a | Emails and bell messages: programme paid, opened by the team, refunded (a child gets only the bell message, the parent gets the email); a programme waits for a checker, approved or sent back; an email to Sportech for each online payment. Database change `20261228000056_fitness_messages.sql` | ✅ live 28 Dec 2026 (PR #139) |
| F16b | Help answers: 9 answers and 10 short questions (hidden until opening), equipment links to products the Shop has in stock, own list for the email sign-up in the footer. Database change `20261228000057_fitness_updates.sql` | ✅ live 28 Dec 2026 (PR #140) |
| F17a | Rules and privacy: Fitness in the Privacy Policy and the Terms (hidden until opening), the owner's refund rule (7 days, at most 2 training days after the free one) in the Terms, before paying and in the Help, and what the rule says for each payment in the admin area. Database change `20261228000058_fitness_refund_rule.sql` | ✅ live 28 Dec 2026 (PR #141) |
| F17a-2 | Who has a paid programme keeps the last approved version while it is changed, checked again or taken off the list; a checker can close it for everyone when something is unsafe, with a message to the people who have it. Database change `20261228000059_fitness_keep_programme.sql` | ✅ live 28 Dec 2026 (PR #142) |
| F17b | Doors, hidden until the opening: Fitness on the start page, in all menus, footers, the "Get started" window, Membership and My account; joining and signing in from Fitness (back to the same programme); share button for Fitness and each programme; Fitness in the general Help answers and the bell. No database change | ✅ live 28 Dec 2026 (PR #143) |
| F17c | Opening: Fitness is open for everyone. Database change `20261228000060_fitness_opening.sql`; the same switch, `private.can_see_fitness()`, closes it again. Still to do by the owner: first programmes, own header picture, health questions read by a trainer or doctor, legal texts read by a lawyer before real payments | ✅ opened 28 Dec 2026 (PR #145) |
| F17c-2 | Membership page and one error hint name the real password length (12 characters). No database change | ✅ live 28 Dec 2026 (PR #144) |
| F17c-3 | The confirmation email brings a new member back to the Fitness place where they joined (`src/utils/emailReturn.ts`, address `/back/fitness/...`). No database change, no change to the email template | ✅ live 29 Dec 2026 (PR #147) |
| F17c-4 | Logo pop-up: white title on dark blue. No database change | ✅ live 29 Dec 2026 (PR #148) |
| F17c-5 | White titles on dark backgrounds: certificate check, lesson media window, admin panel (11 titles). No database change | ✅ live 29 Dec 2026 (PR #149) |
| F17c-6 | How text appears on the public pages: a title rises once into its place, its small text follows (`src/utils/textMotion.ts`, `data-text-motion` in `src/App.tsx`). A first version tied to the scroll was dropped (owner: shaky and unclear). Off for reduced motion, windows, forms, footers and working pages. No database change | ✅ live 29 Dec 2026 (PR #150) |
| F17c-7 | Start page: the four service buttons on the opening picture are removed (owner's wish); the service cards, menu and footer stay. No database change | ✅ live 29 Dec 2026 (PR #151) |
| F17c-8 | Start page sentence names all four services: "Education, Podcast, Shop and Fitness in one ecosystem, from Kampala to the world." No database change | ✅ live 29 Dec 2026 |
| F17c-9 | "Partner with…" sentence at the bottom of the start page names fitness. No database change | ✅ live 29 Dec 2026 |
| EDU-1 | 12 course categories entered on the live site, divided over the academies as the owner chose: Code 10, Athlete 6, Coaches 7, Referees 8. SubCategories only when the owner asks | ✅ 30 Dec 2026 |
| EDU-2 | A category can belong to two or three academies (`service_ids`, `20261230000061_category_academies.sql`, `src/utils/categoryAcademies.ts`); cut letters in the academy titles; two long titles no longer cut on phones | ✅ live 30 Dec 2026 (PR #154) |
| EDU-3 | Sports list as in "Our sports offer" (7), and "Not a sport" for courses without a sport. No database change, only rows | ✅ live 30 Dec 2026 (PR #155) |
| EDU-4 | Coaches page shows loading shapes instead of "No sports added yet" while it loads; a dancer icon for Dance; the subcategory button in the course form fits on a phone | ✅ live 30 Dec 2026 (PR #156) |
| EDU-5 | 11 subcategories that say who a course is for (`src/utils/educationLevels.ts`): "All Education Levels" is found under each of them, "Informal Learning" also shows the level. Manage categories and subcategories from the course form; new names reach the courses; a subcategory in use cannot be deleted; certificates never name a level. A course can be in up to 8 categories, with several subcategories in each (`courses.placements`, migration `20261230000062_course_placements.sql`, 6 database checks); the first is the main one | ✅ live 30 Dec 2026 (PR #159) |
| EDU-6 | "By category" shows each course once in a category, with level buttons and numbers above; the same in the admin course list (`LevelButtons.tsx`) | ✅ live 30 Dec 2026 (PR #160) |
| EDU-7 | One sports list: "Our Sports Offer" (`sport_logos`) fills `sports` through triggers (migration 0063); course form, Coaches page, menus, footer, Podcast and Shop follow it. Shop products can name any sport | ✅ live 30 Dec 2026 (PR #161); 11 sports, Athletics and Boxing added, Dance kept |
| EDU-8 | 46 courses named after UVTAB programmes entered, then published on the owner's word (ids `course_uvtab_…`) in 9 categories, at Polytechnic Certificate, Certificate and Diploma. No units or prices yet; none found for Languages, Coaching, Officiating | ✅ 30 Dec 2026 (data only) |
| EDU-9 | Certificate in ICT, Year 1 Semester 1: 15 units, 72 topics and 265 sub-topics from the owner's own notes, entered as units, published on the owner's word (ids `ncict-…`). The notes themselves are not in the app yet | ✅ 30 Dec 2026 (data only) |
| EDU-10 | Course builder in the admin panel: course, modules (each in one year and semester), sub-modules, topics, sub-topics, all numbered by the app (Module 2, 2.1, 2.1.3, 2.1.3.1); add, edit, move, delete. A sub-module can be saved without an educator, a failed save keeps the window open, and an unsaved topic is not lost. Migration 0064. Then: the ICT course is put into its 5 modules | ✅ live 30 Dec 2026 (PR #162). ICT: 5 modules, 25 sub-modules, 72 topics, 265 sub-topics |
| EDU-11 | "Module" and "sub-module" on every screen instead of "unit"; a module holds either sub-modules or topics directly (Module 5, topic 5.1, sub-topic 5.1.1); a new course is made of modules from the start, without sample texts. No database change. | ✅ live 30 Dec 2026 (PR #163). Owner: projects are projects, so ICT Project I stays as it was |
| EDU-12 | Certificate in ICT, Year 1 Semester 2: modules 6 to 10 (18 sub-modules, 63 topics, 144 sub-topics) from the owner's own notes, titles and hours only, published on his word | ✅ 30 Dec 2026 (data only) |
| EDU-13 | The label of a course covers all its modules: "Year 1, Semester 1", "Year 1" or "Year 1 to Year 2" (course page, catalogue, admin list, certificate) | ✅ live 30 Dec 2026 (PR #164) |
| EDU-14 | Certificate in ICT, Year 2 Semester 1: modules 11 to 14 (15 sub-modules, 60 topics, 212 sub-topics) from the owner's own notes, titles and hours only, published on his word. C++ topics come from the 2014 diploma; official list to be confirmed with UVTAB | ✅ 30 Dec 2026 (data only) |
| EDU-15 | Certificate in ICT, Year 2 Semester 2: modules 15 to 19 (24 sub-modules, 83 topics, 251 sub-topics) from the owner's own notes, titles and hours only, published on his word. The whole certificate is entered: 19 modules, 82 sub-modules, 278 topics, 872 sub-topics | ✅ 30 Dec 2026 (data only) |
| EDU-16 | Diploma in ICT (new course, hidden draft): Year 1 Semester 1, modules 1 to 6 (33 sub-modules, 154 topics, 69 sub-topics) from the owner's own notes on the 2014 syllabus, titles and hours only. The book itself was not checked: the owner chose the notes. Whole diploma: 26 modules, 20 still to enter | ✅ 30 Dec 2026 (data only, draft) |
| EDU-17 | The module name stands above its sub-modules on every screen: My courses, tasks, order window, Edit course window, progress report and its PDF, learner questions; and in every drop-down list (materials, suggestions, live lectures). Texts say module or sub-module by what the part is. No data changed | ✅ live 30 Dec 2026 (PR #165) |
| EDU-18 | A paid course is paid as a whole or per whole module (never per sub-module). A learner opens any module they have; only the sub-modules inside a module open in order. Paying for every module gives the whole course, so the certificate is not held back. Migration 0065: a sub-module added to a paid module later is open to the learners who paid for that module | ✅ live 30 Dec 2026 (PR #166, migration 0065) |
| EDU-19 | "Module prices" at a course in the admin panel: one window with a price box for every module (UGX 1,000 to 5,000,000), a way to fill in the same price, and the total. The course always costs the sum (migration 0066). A new module in a priced course needs a price. The old percentage boxes are gone for courses with modules | ✅ live 30 Dec 2026 (PR #167, migration 0066) |
| EDU-20 | The emails about a course request and an opened course name the chosen modules with their price and the total, read from the course (migration 0067). A second request for another module on the same day is emailed too (at most 5 a day for one course) | ✅ live 30 Dec 2026 (PR #168, migration 0067) |
| EDU-21 | "Mark as paid" opens a window with the learner, the chosen modules and the price from the course, read again at that moment. A warning shows when the request says another amount. What is opened and recorded follows the course, not the request. The Enrolments page was only in the Explore menu; it now has a button in the admin bar too, with a "Waiting for payment" list at the top | ✅ live 30 Dec 2026 (PR #169) |
| EDU-22 | Learner questions, Enquiries and Learner progress have buttons in the Education admin bar (before: only in the Explore menu), with the number of new ones. The bar stays on every Education page. A Help question about courses shows in Enquiries whichever academy is chosen (before: only under All Academies) | ✅ live 30 Dec 2026 (PR #170) |
| EDU-23 | Diploma in ICT: Year 1 Semester 2, modules 7 to 13 (28 sub-modules, 134 topics, 305 sub-topics) from the owner's own notes, titles and hours only. TDIT 122 has no notes of its own: it follows the diploma plan and the certificate notes. The diploma holds 13 of 26 modules and was published on the owner's word; the next semesters go live as soon as they are entered | ✅ 30 Dec 2026 (data only, published) |
| EDU-24 | Diploma in ICT: Year 2 Semester 1, modules 14 to 19 (33 sub-modules, 160 topics, 223 sub-topics) from the owner's own notes, titles and hours only. Parts of module 14 come from the certificate notes, as the diploma notes say. The diploma holds 19 of 26 modules, visible to learners | ✅ 30 Dec 2026 (data only, published) |
| EDU-25 | Diploma in ICT: Year 2 Semester 2, modules 20 to 26 (24 sub-modules, 137 topics, 224 sub-topics), titles and hours only. All 26 modules are in: 118 sub-modules, visible to learners. To check: TDCH 221 and 222 have no diploma notes, so they follow the diploma plan and the certificate notes; six topics have no notes yet (Presentations in Kiswahili, Uganda's experience of entrepreneurship, Intellectual property in business, SWOT analysis, Cost control, Taxation); Industrial Training II is entered with 360 hours, the syllabus prints 45 | ✅ 31 Dec 2026 (data only, published) |
| EDU-26 | Paid courses show what is inside step by step: nothing before the learner is enrolled, then the modules they have and the next one. Modules are bought in order, or the whole course at once. Free courses, whole-course learners, free trials and staff see everything as before. Migration 0068 | ✅ 31 Dec 2026 (live, PR #171) |
| EDU-27 | First the lesson, then "Complete sub-module": every note in the sub-topics (or in a topic without them) is read to its end, exercises and quizzes count, and an empty sub-module cannot be completed (database too). A reading, video or audio needs a sub-module and topic; an assessment covers one sub-module or a whole module. A module assessment stands after the sub-modules, opens when they are complete, and is needed for the certificate. Migration `20261231000069_content_before_complete.sql` (`src/utils/studyParts.ts`, DB test 035) | ✅ 31 Dec 2026 (live, PR #173) |
| EDU-28 | Certificate of one finished module, when the learner asks for it: made by the database from its own records (`issue_module_certificate`), with a random number, checked on the public page. A transcript is for one finished course and comes with its certificate; it lists all parts under their modules (the old limit was 60). Migration `20261231000070_module_certificates.sql` (DB test 036, `tests/moduleCertificates.test.ts`) | ✅ 31 Dec 2026, live (PR #174) |
| EDU-29 | New certificates and transcripts in the design of the app (`src/documents/`, one drawing for the screen and the PDF, with the milky texture of the sign-in window). The database makes all of them from its own records; the marks of whole-module assessments count in the result and GPA. The public check shows name, course, date and status; marks only when the learner allows it. Real signatures (admin: Certificates, "Who signs"), seal, LinkedIn and digital badges (Open Badges 3.0, Worker secret `BADGE_SIGNING_KEY`). Migration `20261231000071_documents_from_the_register.sql` (DB test 037, `tests/documents.test.ts`) | ✅ 31 Dec 2026, live (PR #175) |
| AUTH-1 | The app follows the password settings of Supabase: leaked-password protection is on (owner, 31 Dec 2026), and a stolen password now gets its own clear message at sign-up, reset and change, and a warning after sign-in. Works too when "Require current password" is on (`tests/passwordSettings.test.ts`) | ✅ 31 Dec 2026, live (PR #176) |
| EDU-30 | PDF notes for every sub-topic, made by the app from the text of the note (`src/utils/noteText.ts`, `src/documents/notesLayout.ts`, `NotesPdf.tsx`): own design in the brand, the faint academy logo behind the text, both brand logos and the copyright line at the foot of every page, A5 pages, pages and reading time (150 words a minute), one PDF per sub-topic or for a whole topic, in the tab PDF notes and below each note. For people who see less: large letters, a cream or black page, wide word spaces, no slanted letters, signs beside colours, and the real text for screen readers. Reading the PDF counts as reading the note. The words of the notes of 1.1 go in the database, not in this repository | ✅ 31 Dec 2026, live (PR #177); notes of 1.1 (36) in the database |
| EDU-31 | Notes of 1.2 Word Processing (18 sub-topics). The PDF letters have mathematical signs, Greek letters, ticks and arrows (from Inter, same open licence). Tables of short words and numbers stay tables; only wordy ones become lists | ✅ 31 Dec 2026, live (PR #178); notes of 1.2 (18) in the database |
| EDU-32 | Course content is not downloaded or printed by learners, educators and admins: no Download and Print in PDF notes, no save buttons on videos, audio and PDF files, and printing the page gives an empty sheet. Only the super admin may, and the Education admins who get the mark "May download course content" in Admin accounts (column `admins.can_download_content`, function `can_download_course_content`, migration 072) | ✅ 31 Dec 2026, live (PR #179, migration 072) |
| EDU-33 | Notes of 1.3 Spreadsheets (18 sub-topics). A piece of a worksheet stays a table with its columns and lines, also on a phone, where it is moved sideways; short tables of five or six columns stay tables; no number is split over two lines | ✅ 31 Dec 2026, live (PR #180); notes of 1.3 (18) in the database |
| EDU-34 | Notes of 1.4 Databases (17 sub-topics). Code, such as SQL, between two lines of ``` stays line by line as typed; a table of records with many short columns stays a table (sideways on a phone, smaller letters in the PDF) | ✅ 31 Dec 2026, live (PR #181); notes of 1.4 (17) in the database |
| EDU-35 | Notes of 1.5 Presentations (13 sub-topics), the last sub-module of module 1. No change in the app | ✅ 31 Dec 2026, live; notes of 1.5 (13) in the database |
| EDU-36 | Exercises, quiz and assignment of a topic stand under its notes (`TopicTasks.tsx`), in the letters and colours of the notes. An exercise can belong to a topic (`topicId`). Larger letters in the quiz window; after a quiz from the dashboard the result stays open; an assignment is no longer listed twice. Sub-module 1.1: 7 quizzes, 22 exercises, 7 assignments | ⏳ Waiting for approval; nothing of 1.1 is in the database |
| UI-1 | Text is never cut off: titles, names and buttons wrap on every screen size, long paragraphs get "Read more" / "Read less" (`src/components/common/ReadMore.tsx`), and card rows show whole cards that rest and then move one card at a time (`cardRow.tsx`). `tests/readableText.test.ts` stops cut-off text from coming back | ✅ 31 Dec 2026 (live, PR #172) |
| FIT-A | The Fitness admin screens look and work like Education, Podcast and Shop: same tab bar, titles with counts, list rows with Edit, Show or Hide and Delete, and pop-up windows for adding and editing (`src/components/admin/fitnessAdminUi.tsx`). No change to rules or data | ✅ live 30 Dec 2026 (PR #157) |
| FIT-B | The Fitness logo takes the same files as the other logos (PNG, SVG, JPG, WebP, GIF, also by link), with the same fit, zoom and trim controls | ✅ live 30 Dec 2026 (PR #158) |
| ACC-1 | Join and Get started open the sign-in form first; "Create an account" is one press away | ✅ live 30 Dec 2026 (PR #155) |
| F18–F31 | Live classes, coaching, teams, other trainers | ⬜ |

## Outstanding bugs

From the final verification audit (24 Dec 2026), report now in the Git history: N1 fixed (10.0a); N10 fixed (10.0b); others are launch tasks 10.2–10.10.

## Open security gaps (copied from Firebase on purpose; no real users or payments yet)

(S1-04, S1-05, S1-06 closed in task 7.2, 19 Dec 2026.) Noted for Phase 9: a background profile write at sign-in is refused by the database (harmless, seen before task 7.2).
Supabase advisor: leaked-password protection off; 5 browser-callable
database functions to confirm. Free plan: no backups.

## Latest test results (18 Dec 2026)

- Type check passes; 122/122 unit tests; lint 0 errors, 8 warnings; `npm audit`: 0 vulnerabilities.
- Integration tests (sign-in, platform content, Education, Podcast, Shop): 63/63 (last run before go-live).
- Live site: all section pages load in 3–5 s on desktop and phone; no sideways scrolling.

## Approved decisions

| Date | Decision |
|---|---|
| Dec 2026 | Backend is Supabase; Firebase kept untouched as backup; no data copied (none was real) |
| Dec 2026 | Hosting: Cloudflare Workers, workers.dev address until the domain moves |
| Dec 2026 | Email: Gmail SMTP; email confirmation required |
| Dec 2026 | Certificate and share links use the site's own address |
| Dec 2026 | Work one task at a time with approval (owner's master prompt) |
| 18 Dec 2026 | Design direction v2 (canvas "Sportech design direction" in Claude): colours Sportech Blue #245BFF (actions), Black #000000 (text, bars, heroes), Milky White #F7F7F2 (background; cards white), Signal Red #D21F2B only for live/errors/sold out, Pitch Green #10803F only for success; secondary text #5E6168 |
| 18 Dec 2026 | Type: Azonix as the "scoreboard" voice (1–4 words: hero/section titles, service names, numbers, logo; min 16 px; sizes desktop 96/48/56/28/18, tablet 64/36/44/24/16, phone 40/28/36/20/16); Plus Jakarta Sans for all reading and UI text, sentence case; Space Grotesk dropped |
| 18 Dec 2026 | Components: one shared top bar; blue main button, outlined second button, 44–48 px touch targets; radii 28 (big surfaces) / 20 (cards) / 14 (controls) / pill (chips, tags); services told apart by name, not colour; phone tab bar Learn / Listen / Shop / Me; motion only in response to taps, reduced-motion respected |
| 20 Dec 2026 | Payment provider: **Pesapal** (API 3.0), chosen by the owner (task 8.1). Sandbox first (`PESAPAL_MODE` = sandbox in `wrangler.jsonc`); live only with the owner's approval |

## Installed skills and plugins

Cloudflare, Supabase, Claude Security, frontend-design, Design. The Cloudflare and Supabase account
connections work; the Design plugin's extra connections (Figma, Slack, etc.) are blocked by the network and not needed.

## Deployment readiness

| Area | State |
|---|---|
| App runs on Supabase | ✅ |
| Email sending | ✅ |
| Automatic deploys | ✅ on merge into main (GitHub workflow + Cloudflare deploy hook) |
| Payments | ❌ none |
| Backups | ❌ Free plan |
| Own domain | ❌ workers.dev |
| Security gaps closed | ❌ see above |
| SEO / legal pages | ❌ |

## Demo content on the live site (24 Dec 2026)

Added at the owner's request so they can test each service. Every row has an id starting with `demo-` (and `extra.demo = true`), so it can be removed in one step before launch.

| Service | What was added |
|---|---|
| Education | 8 published courses, 2 per academy (Code, Athlete, Coach, Referees), half free and half paid (some included in the 7-day trial); 16 units with reading content, topics, quizzes and exercises |
| Shop | 9 products across football, running, basketball, gym and tennis (one low on stock, one out of stock) and 1 demo pickup point |
| Podcast | 6 published episodes: 4 recorded, each playing a 45-second instrumental demo clip from `public/assets/podcast-demo/`, and 2 upcoming |

To remove it all: delete from `lessons`, `courses`, `products`, `pickup_locations` and `sportech_talks` where the id starts with `demo-`, and delete the folder `public/assets/podcast-demo/`.
