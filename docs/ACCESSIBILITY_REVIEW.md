# Accessibility review (task 9.8)

**Standard:** WCAG 2.1 AA (plus tap-target size from WCAG 2.2) | **Date:** 20 Dec 2026
**What was checked:** the live site (home, Education, Podcast, Shop, sign-in window) on desktop and phone,
and the signed-in learner dashboard on a local copy. Nothing was changed.
**How:** automatic scanner (axe-core 4.14), keyboard-only walk-through (40 Tab presses per page),
sign-in window keyboard test, tap-target measurement on an iPhone-sized screen, and a 320 px-wide
window (the same as zooming to 400%).

## Summary

| Severity | Count | What |
|---|---|---|
| 🔴 Critical | 1 | The sign-in window can't be used properly with a keyboard or screen reader |
| 🟡 Major | 4 | Grey text slightly too faint; a few coloured buttons/badges too faint; no "skip to content" link; clickable cards that contain other buttons |
| 🟢 Minor | 4 | Two "main" regions; heading levels skip; some button names differ from their visible text; tiny carousel dots |

## What already works

- **Images:** no image is missing a description (scanner found none).
- **Forms:** every form field on the scanned pages has a label.
- **Focus:** almost every button shows a visible focus ring when reached with Tab (37 of 40 or better on every page).
- **Zoom:** at 320 px wide (400% zoom) no page scrolls sideways.
- **Sign-in window:** it is marked as a dialog with a name, so screen readers know what it is.

## Findings

### Operable

| # | Issue | WCAG | Severity | Recommendation |
|---|---|---|---|---|
| 1 | Sign-in window: focus stays on the page behind it, Tab walks through the hidden page (30 of 30 presses), and Escape doesn't close it. | 2.1.2, 2.4.3 | 🔴 Critical | Move focus into the window when it opens, keep Tab inside it, close on Escape, return focus to the button that opened it. Check the other pop-up windows (cart, product quick view, checkout) the same way. |
| 2 | No "Skip to main content" link: keyboard users Tab through the whole top bar on every page. | 2.4.1 | 🟡 Major | Add a skip link that appears on the first Tab. |
| 3 | Course cards are clickable as a whole **and** contain their own buttons (e.g. "Quick view"); Shop carousel slides are `article` elements acting as buttons. | 4.1.2 | 🟡 Major | Make the card title the link and keep the inner buttons separate; use real buttons for slides. |
| 4 | Carousel dots are 12×6 px on phones; "All episodes ↓" is 17 px tall. | 2.5.8 (2.2) | 🟢 Minor | Give them a 24×24 px tap area (the dot can stay small). |

### Perceivable

| # | Issue | WCAG | Severity | Recommendation |
|---|---|---|---|---|
| 5 | Grey helper text (`text-slate-500`, used ~925 times) on the cream background is 4.49:1, just under 4.5:1. | 1.4.3 | 🟡 Major | Darken this grey one step site-wide (one setting). |
| 6 | A few coloured items are too faint: blue "Get started" on black 4.0:1; white on green "Contact Support" 3.65:1; white on light-blue count badges 3.5–3.7:1; "Or continue with" (`text-slate-400`) 2.6:1. | 1.4.3 | 🟡 Major | Use the darker blue/green shades for these, and darker grey for small text. |
| 7 | Heading levels skip (e.g. a level-4 heading straight after level 2). | 1.3.1 | 🟢 Minor | Use the right level; the look stays the same. |
| 8 | Two "main" regions on the page (the page wrapper and the section both use `main`). | 1.3.1 | 🟢 Minor | Keep one `main`. |

### Robust

| # | Issue | WCAG | Severity | Recommendation |
|---|---|---|---|---|
| 9 | Some buttons' spoken names differ from their visible text (e.g. the logo reads "Sportech Innovations Home"; account menu; Shop slides). Voice-control users say what they see and it doesn't match. | 2.5.3 | 🟢 Minor | Start each spoken name with the visible words. |

## Colour contrast check

| Element | Foreground | Background | Ratio | Required | Pass? |
|---|---|---|---|---|---|
| Grey helper text | #62748E | #FAF8F5 | 4.49:1 | 4.5:1 | ❌ (just) |
| "Get started" (footer, large) | #245BFF | #000000 | 4.01:1 | 4.5:1 | ❌ |
| "Contact Support" button | #FFFFFF | #009966 | 3.65:1 | 4.5:1 | ❌ |
| Count badge on blue | #FFFFFF | #4C83FC | 3.52:1 | 4.5:1 | ❌ |
| "Or continue with" | #90A1B9 | #FFFFFF | 2.63:1 | 4.5:1 | ❌ |
| Body text (black on cream) | #000000 | #FAF8F5 | 20:1 | 4.5:1 | ✅ |

## Keyboard navigation

| Element | Tab order | Enter/Space | Escape |
|---|---|---|---|
| Top bar (logo, Explore, search, Enquire, Help Desk, Get started) | Logical, left to right | Works | Menus: not tested further |
| Page content | Logical, top to bottom | Works | n/a |
| Sign-in window | ❌ focus stays behind the window | Opens it | ❌ doesn't close |

## Not covered (needs a person)

- Testing with a real screen reader (VoiceOver on iPhone, TalkBack on Android, NVDA on Windows).
- Pages that need data the live site doesn't have yet (checkout with products, lesson player, admin console).

## Priority fixes (proposed tasks)

1. **9.8a: sign-in and other pop-up windows** — keyboard focus, Tab stays inside, Escape closes. Blocks keyboard and screen-reader users from signing in.
2. **9.8b: colour contrast** — darken the grey text one step site-wide, and fix the five faint items above.
3. **9.8c: page structure** — skip link, one `main`, heading levels, spoken names matching visible text.
4. **9.8d: cards, carousels and tap targets** — no buttons inside clickable cards, real buttons for slides, 24 px tap areas.

## Progress

- **9.8a (done):** pop-up windows work with the keyboard (finding 1).
- **9.8b (done):** colour contrast, 0 failures on 20 views (findings 5 and 6).
- **9.8c (done):** skip link (finding 2), one `main` (8), heading levels (7), logo and account-menu names (9). Course cards, product cards and carousel slides still have names that don't match their text; they are rebuilt in 9.8d (findings 3 and 9).
- **9.8d (done):** cards and slides open through a real title button with a matching name, no buttons nested in buttons (findings 3 and 9); carousel dots, footer legal links and the podcast controls have 24px tap areas (finding 4). The full scanner finds 0 problems on the home, Education, Code Academy, Podcast and Shop pages, desktop and phone.
