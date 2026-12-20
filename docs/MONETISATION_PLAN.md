# Sportech Innovations: monetisation and payments plan (task 8.1)

Status: **research and recommendation only.** Nothing has been connected, no account
has been opened and no live payment is switched on. Every step below that touches
money or a provider account needs the owner's approval first.

Prepared 20 December 2026. Prices and rules change often: every fee below must be
confirmed in writing with the provider before signing.

---

## 1. Where Sportech stands today

| Service | How money works today |
|---|---|
| **Education** | Paid courses: the learner sends a request ("awaiting payment"), pays outside the site (for example by mobile money), and an Education admin presses "Mark as paid" to unlock the course (task 4.1). A 7-day free trial opens selected courses (task 4.5b). |
| **Shop** | Customers pay **on delivery or at pickup** (cash or mobile money); a Shop admin marks the order paid (task 6.3). |
| **Podcast** | No income yet. |

This is honest and safe, but it is manual: an admin must check every payment, and
customers cannot pay online at the moment they decide to buy.

---

## 2. Payment providers that can serve Uganda

What matters most for Sportech: **MTN Mobile Money and Airtel Money** (how most
Ugandans pay), **cards** (for diaspora and international customers), **UGX**, a
**server-side way to confirm each payment**, and a provider **licensed in Uganda**.

| Provider | What it offers in Uganda | Fees (to confirm in writing) | Notes |
|---|---|---|---|
| **Flutterwave** | MTN and Airtel mobile money, local and international cards, UGX and USD; hosted checkout; payouts to bank or mobile money | Published on its Uganda page: **mobile money 3.0%, local cards 3.2%, international cards 3.8%**; bank payouts within 24 h | Received a **Payment Systems Operator licence from the Bank of Uganda (Aug 2024)**. Well documented API with webhooks and a "verify transaction" call. Needs business registration documents, national ID and a website. |
| **Pesapal** | Mobile money, cards, hosted checkout; strong local presence | Rate given at onboarding; third-party guides quote about **2–3.5%** | Settlement to a local bank in about 1–3 working days. Ask for a written rate card including settlement and refund fees. |
| **DPO Pay** (Network International) | Cards and MTN/Airtel mobile money, UGX/USD/GBP | Quote-based; guides quote about **1.5–3% mobile money, 2.9–4.5% cards**, possibly setup or monthly fees | Large pan-African card processor; pricing depends on industry and volume. |
| **Yo! Payments** (Ugandan) | Mobile money collections and payouts via API (business accounts only) | Published: **3% on incoming mobile money**, UGX 250 flat per payout | Mobile money only, no cards. |
| **MTN MoMo API / Airtel Money API** (direct) | Mobile money straight from the operator | Not published; negotiated with each operator (guides quote about 2–3%) | Cheapest at high volume, but two separate contracts, two integrations, KYC with each operator, and no cards. Better later, once volume justifies it. |
| **Stripe / Paystack** | Not available to businesses registered in Uganda | n/a | Only possible by registering a company abroad. Not recommended. |

### Recommendation

1. **Primary: Flutterwave.** It is licensed by the Bank of Uganda, covers MTN, Airtel
   and cards in one integration, publishes its prices, and has a test mode, webhooks
   and a server "verify" call, which is what Sportech's security rules require.
2. **Get a second quote from Pesapal** before signing, as a price check and a
   possible backup.
3. **Later (high volume): direct MTN and Airtel APIs** for mobile money, keeping
   Flutterwave for cards.

**Owner's decision (20 December 2026): Pesapal.** Sportech will build on Pesapal's
API 3.0 (hosted checkout for MTN, Airtel and cards). Everything is built in Pesapal's
sandbox first; nothing goes live without the owner's approval.

How Pesapal API 3.0 confirms a payment (to check against the official docs during 8.2):

1. Sportech's server gets a short-lived access token with its consumer key and secret.
2. Once, it registers the address where Pesapal sends payment notices (IPN) and gets an IPN ID.
3. For each checkout it sends an order (Sportech's own reference, amount, currency, IPN ID)
   and receives a Pesapal payment page address to send the customer to.
4. When the customer returns, or when Pesapal sends a notice, Sportech's server asks Pesapal
   for the transaction status and only then marks the payment as paid. Pesapal's notices
   carry no signature, so **this status check is the only proof a payment succeeded.**

Sandbox address: `https://cybqa.pesapal.com/pesapalv3`; live: `https://pay.pesapal.com/v3`.

---

## 3. Ways each service can earn

| Service | Options | Suggested first step |
|---|---|---|
| **Education** | Paid courses (exists, manual today); paid single units (exists); monthly or yearly subscription for an academy; certificates as a paid add-on; packages for schools, clubs and federations (invoice) | **Online payment for paid courses**, replacing the manual "Mark as paid" step. Subscriptions and institution packages later. |
| **Shop** | Product sales (exists); delivery fees (exist); promotions and discount codes; bundles | **"Pay now online" as a second option next to pay on delivery.** Discount codes later. |
| **Podcast** | Sponsors per episode or series; advertising slots; branded segments; premium episodes for members | **Sponsorship packages sold by invoice** (no online checkout needed at first): a "Sponsored by" spot on episodes and a sponsor enquiry form. Premium episodes later. |

---

## 4. Security rules every payment must follow

These come from the owner's master plan and are not negotiable:

1. **The browser never decides that a payment succeeded.** A course unlocks or an
   order becomes "paid" only after **Sportech's server asks the provider directly**
   ("verify transaction") and the amount, currency and reference match.
2. **Webhooks are verified:** a message from the provider is accepted only with the
   correct secret signature, and it is still double-checked with the provider.
3. **A record for every attempt:** a `payments` table with reference, amount,
   currency, provider, status (pending, paid, failed, cancelled, refunded), who paid
   and what for. Customers see only their own; the right admins see their service's.
4. **No double payment:** each checkout has one unique reference; a repeated message
   or a second click cannot charge or unlock twice.
5. **Failed and cancelled payments** leave the course locked or the order unpaid, with
   a clear message and a "try again" button.
6. **Refunds** are started by an admin, recorded, and reflected in the order or
   enrolment.
7. **Secret keys never appear in the website code, GitHub or chat.** The owner enters
   them as Cloudflare Worker secrets in the Cloudflare dashboard. The payment code
   runs in Sportech's existing Cloudflare Worker (`worker.ts`, the `/api/*` server).
8. **Test mode first.** Everything is built and tested with the provider's test keys;
   live keys are switched on only with the owner's explicit approval.
9. **Prices come from the database**, never from the browser. This is already true for
   Shop orders (the `place_order` database step re-prices every line); course checkout
   will work the same way.

---

## 5. What the owner needs to prepare (outside Claude Code)

Most providers ask for these before opening a live business account:

1. **Business registration** with URSB (certificate of incorporation or business name).
2. **URA TIN** for the business.
3. **A business bank account** (or registered business mobile money number) for settlements.
4. **National ID** of the directors or owner.
5. **The website address** (today the workers.dev address; a custom domain is better,
   see Phase 10).
6. **A privacy policy and terms of service** on the site, including refunds and
   delivery (the site already has policy pages; they will need reviewing).
7. **Registration with Uganda's Personal Data Protection Office** (pdpo.go.ug), which
   the Data Protection and Privacy Act 2019 requires for organisations that collect
   personal data. Confirm with the PDPO or a lawyer.
8. **Written rate cards** from the chosen provider (and Pesapal as a comparison),
   covering mobile money, cards, settlement, refunds and currency conversion.

---

## 6. Proposed Phase 8 tasks (one at a time, each needs approval)

| Task | What | Needs from the owner |
|---|---|---|
| 8.2 | **Payments foundation in Pesapal's sandbox:** `payments` table with its rules; Worker endpoints to start a checkout, receive Pesapal's notices and check the status with Pesapal; duplicate protection; tests | Get Pesapal **sandbox** keys from the developer portal; enter them as Worker secrets |
| 8.3 | **Education:** "Pay now" on paid courses and units; course unlocks only after server verification; admin "Mark as paid" stays as a fallback | — |
| 8.4 | **Shop:** "Pay now online" next to pay on delivery; order marked paid only after verification | — |
| 8.5 | **Refunds and payment reports** for admins | — |
| 8.6 | **Podcast sponsorship:** sponsor spot on episodes, sponsor enquiry form, sponsor list for Podcast admins (invoiced, no checkout) | Sponsorship prices and packages |
| 8.7 | **Go live:** switch to live keys after the owner's approval and a small real test payment | Live account approved by the provider; live keys entered as Worker secrets |

---

## Sources

- Flutterwave Uganda support page (fees, payouts): https://flutterwave.com/cm/support/general/heres-all-you-need-to-know-about-operating-a-flutterwave-account-in-uganda
- Flutterwave Uganda mobile money developer docs: https://developer.flutterwave.com/v3.0/docs/uganda
- Flutterwave Bank of Uganda PSO licence: https://nairametrics.com/2024/08/28/flutterwave-expands-african-footprint-with-payment-systems-license-in-uganda/ and https://cioafrica.co/flutterwave-secures-pso-license-in-uganda
- Pesapal and other gateways compared: https://boldrails.com/blog/best-payment-gateways-uganda, https://www.desishub.com/blog/best-payment-gateways-for-ecommerce-sites-in-uganda, https://www.trophydevelopers.com/payment-gateways-in-uganda/
- DPO Pay Uganda: https://dpogroup.com/online-payments/uganda/ and https://docs.dpopay.com/dpo-pay-by-network/reference/get-mobile-payment-options
- Yo! Payments fees: https://paymentsweb.yo.co.ug/index.php/how-it-works/81-fees
- MTN MoMo API onboarding: https://www.mctaba.com/learn/uganda/momo-api-integration-uganda and https://dev.to/msnmongare/how-to-go-live-on-mtn-momo-a-step-by-step-guide-1ekm
- Stripe availability in Uganda: https://www.worldfirst.com/af/blog/business-banking-insights/stripe-review-africa/ and https://www.onesafe.io/blog/does-stripe-work-in-uganda
- Uganda data protection registration: https://www.pwc.com/ug/en/assets/pdf/legal-alert-data-protection-and-privacy-act.pdf and https://privacymatters.dlapiper.com/2025/08/uganda-data-protection-regulator-clarifies-compliance-requirements-for-offshore-entities
- Pesapal API 3.0 reference: https://developer.pesapal.com/how-to-integrate/e-commerce/api-30-json/api-reference
- Pesapal SubmitOrderRequest: https://developer.pesapal.com/how-to-integrate/e-commerce/api-30-json/submitorderrequest
- Pesapal RegisterIPN: https://developer.pesapal.com/how-to-integrate/e-commerce/api-30-json/registeripnurl
- Pesapal authentication and sandbox keys: https://developer.pesapal.com/how-to-integrate/e-commerce/api-30-json/authentication
