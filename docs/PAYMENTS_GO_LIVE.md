# Payments go-live checklist (task 8.7)

Sportech takes online payments through **Pesapal** (API 3.0). Today everything runs in
Pesapal's **sandbox** (test system): no real money moves. This checklist is what must be true
before real payments are switched on. Nothing here is switched on without the owner's approval.

How the mode is chosen: the Cloudflare Worker reads `PESAPAL_MODE`. Anything other than `live`
means sandbox (`https://cybqa.pesapal.com/pesapalv3`); `live` uses `https://pay.pesapal.com/v3`.
Every payment row records which mode it was made in (`provider_mode`), so test and real payments
never mix.

## A. Owner: business and legal (outside Claude Code)

| # | Item | Status |
|---|---|---|
| A1 | Pesapal **live** merchant account applied for and **approved** (business registration, TIN, bank account, directors' IDs, website address) | ☐ |
| A2 | Written fee quote from Pesapal (mobile money and card rates, settlement time) | ☐ |
| A3 | Refund rules decided: who may refund, within how many days, full refunds only | ☐ |
| A4 | Registration with Uganda's Personal Data Protection Office (PDPO) | ☐ |
| A5 | Legal texts reviewed by a lawyer (see C1) | ☐ |

## B. Sandbox test on the live site (owner + Claude, no real money)

Done once, because Claude's workspace cannot open Pesapal's website.

| # | Step | Result |
|---|---|---|
| B1 | A Shop admin adds a test product priced USh 1,000 | ✅ 20 Dec 2026 (test product, pickup point and accounts added by Claude as administrator) |
| B2 | A normal customer account (not an admin) orders it and presses **Pay now online** | ✅ order SPT-261220-3708, USh 1,000, pickup; Pesapal test page returned |
| B3 | On Pesapal's test page, pay with Pesapal's sandbox test details (developer.pesapal.com) | ✅ paid by the owner (MTN Mobile Money test) |
| B4 | Back on the site: "Your order is marked as paid"; Claude checks the payment record | ✅ payment "paid" (Pesapal "Completed", amount matched), order "Paid online", customer notified, shown in the admin list |
| B5 | Shop admin → Online payments → **Request refund**; approve it in the Pesapal sandbox dashboard; **Check refund** | ◐ refund request sent and accepted by Pesapal; approval not possible (the sandbox keys have no merchant dashboard), so it stays "Refund requested" |
| B6 | Order shows "Refunded"; customer gets the notification; Claude checks the records | ➜ moved to step D4 (first small real payment and refund on the live account) |
| B7 | Test product, order and payment removed afterwards | ✅ all test data and both test accounts removed |

## C. Site changes still needed before live payments (Claude, each with approval)

| # | Item | Status |
|---|---|---|
| C1 | Terms of service add **payments and refunds** (Pesapal, currencies, when courses unlock, refund window, cancelled orders); privacy policy names Pesapal as the payment processor | ✅ task 8.8 (7-day refund window); lawyer review still to do (A5) |
| C2 | Admin console shows clearly whether payments are in **Test** or **Live** mode | ✅ task 8.8 |
| C3 | Fixes for anything section B finds | ✅ nothing to fix |

## D. The switch (separate step, only with explicit approval)

1. Owner creates **live** consumer key and secret in the Pesapal live dashboard.
2. Owner replaces `PESAPAL_CONSUMER_KEY` and `PESAPAL_CONSUMER_SECRET` in Cloudflare
   (Workers & Pages → sportech-innovations-final → Settings → Variables and Secrets) and adds
   `PESAPAL_MODE` = `live`. Keys are never pasted in chat or committed.
3. Claude checks the site: starting a payment opens `pay.pesapal.com`, and the record says Live.
4. One small real payment (for example USh 1,000) and its refund, to prove the full cycle.
5. Rollback at any time: set `PESAPAL_MODE` back to `sandbox` (or remove it). Payments already
   made stay recorded with their mode.

## Already in place (tasks 8.2–8.6)

- Prices come from the database, never from the browser.
- Only the server talks to Pesapal; keys live only in Cloudflare secrets.
- A payment is marked paid only after the server asks Pesapal directly and the amount and currency match.
- Pesapal's notices are not trusted on their own; a wrong reference is rejected.
- One paid payment per course place or order; repeated notices change nothing.
- Failed and cancelled payments stay unpaid; reversed payments are recorded as refunded.
- Refunds: admin request with reason, owner approval in Pesapal, recorded only when Pesapal confirms.
- Admins see only their own service's payments; customers see only their own.
