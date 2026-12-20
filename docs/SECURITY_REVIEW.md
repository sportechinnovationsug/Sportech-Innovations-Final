# Security and quality review (Phase 9, task 9.1)

Date: 20 Dec 2026. Read-only review of the live site and the live Supabase project. Nothing was changed.

## What is already fine

- **Database access rules:** row-level security is on for all 49 tables. Payments and footer sign-ups can't be read by visitors.
- **Public database functions:** reviewed. Quiz answers are only returned to course staff; the staff list only to Podcast admins; payment steps only to the server.
- **Secrets:** no secret keys in the code, on GitHub or in the files the site sends to browsers. Pesapal and Supabase secret keys live only in Cloudflare.
- **Packages:** `npm audit` reports 0 known vulnerabilities.
- **HTTPS and security headers:** HSTS, content security policy, no-sniff and referrer policy are sent on every page.
- **Sign-in settings:** email confirmation required, refresh-token rotation on, two-factor (TOTP) available.
- **Pages:** the four main pages load in under 1 second, each has a title, description and one main heading, no images without descriptions, no sideways scrolling on phones, and 0 page errors.

## Findings, most important first

| # | Finding | Risk | Proposed fix |
|---|---|---|---|
| 1 | Course files (`course-materials` storage) can be read by **any signed-in user**, not only enrolled learners and staff. No files are stored yet, so nothing has leaked. | High before courses carry paid files | Task 9.2: only staff and learners who may open the course can read its files |
| 2 | Anyone can look up an educator by username and get their **email address and account id** (`resolve_educator_username`, used for username sign-in). | Medium-high (privacy) | Task 9.3: return only what sign-in needs, or do username sign-in on the server |
| 3 | **No downloadable backups** on the current Supabase plan (no backups listed, no point-in-time restore). | High once real users join | Owner decision: Supabase Pro plan (daily backups) before launch |
| 4 | **Leaked-password check is off**; passwords need 8 characters but no mix of character types. | Medium | Owner/plan decision; I can turn on character rules |
| 5 | Limits on how often the server addresses (`/api/*`) can be called are kept in each server copy's memory, so many requests spread over copies are not limited well. | Medium | Task 9.4: Cloudflare's built-in rate limiting |
| 6 | Old Firebase leftovers: an unused Firebase config file, and the security policy still allows Firebase and Google hosts and lets `aistudio.google.com` embed the site. | Low-medium | Task 9.5: remove leftovers, tighten the policy |
| 7 | The public media storage lets anyone **list all file names**, and podcast media uploaded for a draft is public before publishing. | Low-medium | Task 9.5: stop listing |
| 8 | Shop page downloads **4.3 MB**: six photos of 600–800 KB each. Slow and costly on mobile data. | Quality | Task 9.6: compressed WebP images |
| 9 | Footer sign-ups have no email confirmation (known from 7.5). | Low | When emails are added |
| 10 | Database performance warnings: two access rules re-check per row, one missing index, duplicate read rules. Only matters at scale. | Low | Task 9.7 |
| 11 | A background profile write at sign-in is refused (harmless, known). | Low | Task 9.7 |

## Not yet tested

Full click-through of every journey on desktop, tablet and phone, and a detailed accessibility check (keyboard use, colour contrast). Planned as the last Phase 9 tasks.
