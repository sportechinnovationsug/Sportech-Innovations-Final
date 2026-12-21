# Launch readiness report (task 9.9)

**Date:** 21 Dec 2026 | **Site:** https://sportech-innovations-final.sportechinnovationsug.workers.dev
**How:** automatic checks, user journeys run in a browser on desktop (1366 px), tablet (iPad) and phone
(iPhone 13) against a local copy with test data, and read-only checks of the live site and live database.
Nothing on the live site or in the live database was changed.

## Verdict

The site is **technically ready for real users on the workers.dev address**, once the two bugs below are
fixed (both small). Going live on your own domain and taking real money still need your steps (last section).

## Automatic checks

| Check | Result |
|---|---|
| Unit tests | ✅ 166 / 166 |
| Database tests (access rules, payments, orders, podcast, education) | ✅ 92 / 92 |
| Type check / lint | ✅ no errors (8 old warnings) |
| Known security holes in the site's packages (`npm audit`) | ✅ 0 |
| Database changes applied live | ✅ all 34 |
| Secret keys in the site's code | ✅ none (only the public Supabase key) |
| Security headers (HTTPS-only, content policy, no framing) | ✅ present |
| Accessibility scanner, 5 pages × desktop + phone | ✅ 0 problems |
| Tap targets too small and too close | ✅ 0 |
| Page errors while browsing the live site | ✅ 0 |
| Page download size (live) | Home 2.2 MB, Education 2.2 MB, Podcast 2.3 MB, Shop 3.3 MB |

Supabase's own warnings: the database speed check shows only "index not used yet" notes (normal for a new
site). The security check shows the same items as the 9.1 review: 19 notes about database functions that
visitors or signed-in users may call (each was reviewed: they are meant to be public and check
permissions inside), and **leaked-password protection is off** (your decision, below).

## User journeys (desktop, tablet and phone)

| Journey | Result |
|---|---|
| Visitor: home, Education, Podcast, Shop open | ✅ |
| Visitor: Explore menu | ✅ |
| Sign-up form creates an account and asks to confirm the email | ✅ |
| Learner: sign in, open an enrolled course, learning room, assignments and quiz retake | ✅ |
| Learner: dashboard shows the course and progress | ✅ |
| Notifications bell | ✅ |
| Podcast: episode opens in the player with its media | ✅ |
| Shop: add to bag, checkout (pickup, pay on handover), order number shown | ✅ |
| Shop: order listed in "My orders" and cancelled (stock returned) | ✅ |
| Sign out | ✅ |
| Education, Podcast and Shop admins: admin sign-in and admin console | ✅ |

Online payment with Pesapal was tested end to end in task 8.7 (sandbox) and is not repeated here.

## Bugs found

| # | What | Who sees it | Severity | Proposed fix |
|---|---|---|---|---|
| B1 | **"Something went wrong" after a new version goes live.** Someone who has the site open while we deploy, then opens a page they haven't visited yet (e.g. My Account, Shop), gets an error screen: their browser asks for an old file that no longer exists. Seen in the live error log 3 times (18–20 Dec). | Anyone with the site open during a deploy | 🟡 Major | When this happens, reload the page once automatically so the new version loads. |
| B2 | **Crash in the admin console, shown on the home page address** ("Rendered fewer hooks than expected", React error #300), recorded twice (18 and 20 Dec). Cause: one piece of the console's state was declared after its early exits, so the console crashed when the admin was signed out while it was open. | Rare, admins | 🟡 Major | ✅ Fixed in task 9.11, with a test that checks every component for this mistake. |
| B3 | An admin-console timeout message still mentions "Cloud Firestore" (the old backend). | Admins only | 🟢 Minor | Change the wording. |
| B4 | The Shop footer has no hidden admin sign-in (the other sections' footers do). Shop admins sign in from any other footer and choose "Sportech Shop". This was the same in the original app. | Shop admins | 🟢 Minor | Optional: add it for consistency. |

## Smaller launch items

- **No sitemap:** `/sitemap.xml` returns the app page instead of a site map. Search engines still find the
  site, but a sitemap and a sharing image (`og:image`) help. Best done when the real domain is set.
- **Unknown addresses** show the home page instead of a "page not found" message. Common for this kind of app; fine.

## What's needed from you before a public launch

1. **Backups:** upgrade Supabase to Pro for daily backups (recommended before real users join).
2. **Leaked-password protection:** switch it on in Supabase (needs Pro).
3. **Brand images:** confirm the right to use the brand logos in the Shop and home-page photos, or replace them.
4. **Live payments:** Pesapal live approval, fee quote, PDPO registration, lawyer review (`docs/PAYMENTS_GO_LIVE.md`).
5. **Your own domain** (Phase 10): choose it; I'll prepare the DNS steps, sitemap and email-link settings.
6. **Real content:** the live site has 1 course, no lessons, products or episodes yet.
7. **A person's screen-reader check** (VoiceOver or TalkBack), recommended.
