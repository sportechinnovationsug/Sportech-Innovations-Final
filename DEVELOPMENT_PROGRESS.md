# Sportech Innovations: development progress

Updated after every completed task. Status: ✅ done · 🔄 in progress · ⏳ awaiting approval · ⬜ not started.

## Current position

- **Current phase:** 1. Foundation
- **Current task:** 1.5 "Confirmation link expired" reports: ⏳ awaiting owner review
- **Next recommended task:** Phase 2/3: agree tools, then present the design direction (3.1)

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
| 1.5 | Check the "Confirmation link expired" reports: the link had worked; it was opened again later. Now shows "Email Already Confirmed" when signed in | ⏳ |

### Phase 2: Tools and workflow
| # | Task | Status |
|---|---|---|
| 2.1 | Agree workflow and tools; record them in `CLAUDE.md` | ⬜ |

### Phase 3: Design system and shared UI
| # | Task | Status |
|---|---|---|
| 3.1 | Present design direction (colours, type, components) for approval | ⬜ |
| 3.2 | Colours, typography, buttons | ⬜ |
| 3.3 | Top bar and phone menu | ⬜ |
| 3.4 | Parent home page | ⬜ |
| 3.5 | Cards, forms, loading, empty and error states | ⬜ |

### Phase 4: Sportech Education
| # | Task | Status |
|---|---|---|
| 4.1 | Paid course unlock needs a real payment record (S1-12) | ⬜ |
| 4.2 | Certificates issued by the system only, from real progress (S1-13) | ⬜ |
| 4.3 | Educators see only their own learners (S1-08) | ⬜ |
| 4.4 | Education home, course discovery and course pages | ⬜ |
| 4.5 | Learner dashboard and progress | ⬜ |
| 4.6 | Assessments, quizzes, certificates | ⬜ |
| 4.7 | Instructor tools and course management | ⬜ |

### Phase 5: Sportech Podcast
| # | Task | Status |
|---|---|---|
| 5.1 | Hide draft episodes from the public (S1-07) | ⬜ |
| 5.2 | Podcast roles separate from educators (S4-01, S4-03) | ⬜ |
| 5.3 | Episode pages and audio player | ⬜ |
| 5.4 | Publishing workflow | ⬜ |
| 5.5 | Listener engagement | ⬜ |

### Phase 6: Sportech Shop
| # | Task | Status |
|---|---|---|
| 6.1 | Catalogue, categories, search and filters | ⬜ |
| 6.2 | Cart and checkout polish | ⬜ |
| 6.3 | Order management; restock on cancel | ⬜ |
| 6.4 | Admin dashboard and sales reports | ⬜ |

### Phase 7: Shared services
| # | Task | Status |
|---|---|---|
| 7.1 | Admins limited to their own platform (S1-04, S1-05, S1-06) | ⬜ |
| 7.2 | Navigation between services; shared notifications | ⬜ |

### Phase 8: Monetisation
| # | Task | Status |
|---|---|---|
| 8.1 | Compare payment providers for Uganda/East Africa; owner chooses | ⬜ |
| 8.2 | Secure payments: server-side verification, webhooks, records, refunds | ⬜ |

### Phase 9: Security, quality, performance
| # | Task | Status |
|---|---|---|
| 9.1 | Full security scan; Supabase advisor warnings | ⬜ |
| 9.2 | Remove unused Firebase code from the site (610 KB per visit) | ⬜ |
| 9.3 | Shrink images and code; move uploads to Supabase Storage | ⬜ |
| 9.4 | Accessibility audit | ⬜ |
| 9.5 | Full test pass on desktop, tablet and phone | ⬜ |

### Phase 10: Launch
| # | Task | Status |
|---|---|---|
| 10.1 | Supabase paid plan with backups | ⬜ |
| 10.2 | Own domain, DNS, HTTPS; update `PUBLIC_SITE_ORIGIN` and Supabase URLs | ⬜ |
| 10.3 | Proper page addresses, SEO, sitemap | ⬜ |
| 10.4 | Privacy policy, terms, cookies | ⬜ |
| 10.5 | Monitoring, analytics, deploy and rollback procedure | ⬜ |
| 10.6 | Google sign-in (needs owner's Google credentials) | ⬜ |

## Outstanding bugs

| Bug | Where | Found |
|---|---|---|
| "Confirmation link expired" shown during registration (2 reports) | Registration / email link | 18 Dec, live error reports; **fix awaiting review (task 1.5)** |

## Open security gaps (copied from Firebase on purpose; no real users or payments yet)

S1-04 admins read all enquiries · S1-05 Education admins edit the parent brand · S1-06 admin with no platform = Education admin ·
S1-07 drafts public · S1-08 educators read all progress · S1-12 self-declared course payment · S1-13 self-issued certificates ·
S4-01/S4-03 any educator publishes podcasts. Supabase advisor: leaked-password protection off; 5 browser-callable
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
