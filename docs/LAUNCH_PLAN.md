# Launch plan (Phase 10)

Written 24 Dec 2026 (task 10.1). This is the order of work to take Sportech Innovations from the test
address to a public launch on its own domain. Each step is its own task: plan, build, test, then the
owner approves. Nothing here has been changed yet.

## Where things stand today

| Item | Today |
|---|---|
| Site address | https://sportech-innovations-final.sportechinnovationsug.workers.dev (test address) |
| Hosting | Cloudflare Worker, deploys automatically after each merge ✅ |
| Supabase plan | Free plan: **no daily backups you can restore**, project pauses after a week without visitors |
| Leaked-password protection | Off (needs the Pro plan) |
| Sign-in emails | Gmail sender set up ✅ |
| Google sign-in | Off (needs Google credentials) |
| Search engines | Page title and description ✅, `robots.txt` ✅, no sitemap, pages share one address (`?section=`) |
| Legal pages | Privacy policy, terms, cookies and payment terms in the footer ✅; lawyer review and PDPO registration still to do |
| Error reports | Saved and shown in the admin console ✅; nobody is alerted when one arrives |
| Payments | Pesapal **test mode** ✅; live mode waits for Pesapal's approval |
| Content | 1 real course plus demo content (8 courses, 9 products, 6 episodes, 1 pickup point) |

## The steps, in order

| # | Step | Who does what | Needs from the owner |
|---|---|---|---|
| 10.1 | This launch plan | Claude | Approval |
| 10.2 | **Backups:** move Supabase to the Pro plan (about US$25 a month) and switch on leaked-password protection | Owner upgrades in the Supabase dashboard (numbered steps given); Claude switches the setting on and checks a backup exists | Payment card, approval |
| 10.3 | **Own domain:** choose and buy the domain, add it to Cloudflare, point it at the site; Claude updates every place that names the test address (site address setting, Supabase sign-in addresses, Pesapal return and notification addresses, share links, demo audio links, `public/sitemap.xml` and `public/robots.txt`, the content-security `connect-src` in `public/_headers`; remove the old `sportecheducation.org` and `localhost` sign-in return addresses) | Owner buys the domain and adds it to Cloudflare (steps given); Claude does the rest and tests | Domain name, approval |
| 10.4 | **Search engines:** a sitemap, the address search engines should use for each page, share pictures for WhatsApp/Facebook, and a Google Search Console check | Claude; owner confirms the site in Google Search Console | Google account sign-in for Search Console |
| 10.5 | **Legal check:** update the privacy policy and terms with the real domain and contact details; list what the lawyer should review; PDPO (Uganda data protection) registration steps | Claude drafts; owner and lawyer review | Company contact details, lawyer review |
| 10.6 | **Watching the live site:** an email to the owner when a serious error is reported, a free uptime check, simple visitor numbers without tracking cookies (Cloudflare Web Analytics), and a written "how to undo a bad update" procedure | Claude; owner approves the email address used | Approval |
| 10.7 | **Google sign-in (optional):** "Continue with Google" for learners | Owner creates Google credentials (steps given) and pastes them into Supabase; Claude tests | Google Cloud account |
| 10.8 | **Real content:** remove all demo content in one step, then the owner and staff add real courses, products and episodes | Claude removes demo content; owner adds real content | Approval, real content |
| 10.9 | **Live payments:** switch Pesapal from test to live once Pesapal approves the account, then one small real payment and refund | Owner enters live keys in the Cloudflare dashboard; Claude switches and tests | Pesapal live approval and keys |
| 10.10 | **Launch day:** final check of every main journey on the real domain, desktop and phone; announce | Claude checks; owner announces | Go-ahead |

10.2 and 10.3 come first because everything after them depends on backups being safe and on the
final address. 10.7 is optional and can happen any time. 10.9 waits for Pesapal.

## Costs to expect

| Item | Rough cost |
|---|---|
| Supabase Pro | about US$25 a month |
| Domain name | about US$10–20 a year for .com; .ug or .co.ug costs more and needs local registration |
| Cloudflare (hosting, uptime, analytics) | free plan is enough to start |
| Pesapal | a fee per payment (to be confirmed in their quote) |

Prices change; check them when buying.

## Rules that stay in force

- Nothing goes live, no live data is changed and no live payment is switched on without the owner's approval.
- Secret keys are entered by the owner in the Supabase, Cloudflare and Pesapal dashboards, never in chat or in the code.
- The original `sportech-education` repository and its old Firebase site stay untouched.
