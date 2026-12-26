# Production readiness audit

**Sportech Innovations web app** (parent site, Education, Podcast, Shop)

- **Date:** 26 December 2026
- **Code checked:** `main` at `7b67bc5`, the version that is live
- **Live site:** https://sportech-innovations-final.sportechinnovationsug.workers.dev
- **Replaces:** all earlier audits (first audit, security review, accessibility review, launch readiness, final verification report). Old versions stay in the Git history.
- **How it was done:** the live site, database and hosting were only read. Nothing on them was changed.

## 1. The result

**Overall rating: 59%**

**Verdict: not ready for a public launch yet. Ready for a small test with invited people, with no real payments.**

The app itself is well built and well protected. What pulls the score down is what surrounds it: no backups, no alarm when something breaks, unfinished legal steps, sample content, and payments still in test mode. Most of these are account, legal and content jobs, not rebuilding.

### Score by area

| Area | Weight | Score | Main reason |
|---|---|---|---|
| Security | 20% | 80 | Private data is locked; some sign-in protections are off |
| Main functions | 15% | 76 | All services work; no signed-in run on the live site today |
| Payments and data accuracy | 10% | 72 | Server sets prices and checks payments; still test mode |
| Backups and recovery | 10% | 15 | No backups that can be restored |
| Monitoring and support | 10% | 40 | Errors are recorded, but nobody is alerted |
| Legal and privacy | 10% | 40 | No parent consent step; registration and lawyer review not done |
| Content, domain and trust | 8% | 35 | Sample content on show, test address, some untrue wording |
| Speed | 7% | 62 | Slow first load on a slow phone connection |
| Accessibility and design | 5% | 84 | Clean automatic scan; no real screen-reader test |
| Code quality and releases | 5% | 62 | Tests pass, but are not run before each release |
| **Weighted total** | **100%** | **59** | |

**Why this is lower than the 63 of 24 December:** the app did not get worse. That score was a plain average. This one gives more weight to what hurts most in real use, and this audit found new problems. The scores are my judgement from the evidence below, not a certificate.

## 2. Must be fixed before the public launch

| # | Problem | Why it matters | Who |
|---|---|---|---|
| 1 | **No backups.** The database is on the free plan, which has none and pauses after a week without activity. | One mistake could lose every account, order and certificate for good. | Owner upgrades (from US$25 a month); Claude checks a backup exists |
| 2 | **Payments are in test mode, and customers are not told.** No real money moves. | People may think they have really paid. | Claude: hide online payment or label it as a test until live. Owner: Pesapal live approval |
| 3 | **Children's data.** The app serves young athletes, but there is no age question or parent consent step, and the privacy policy does not mention children. | Uganda's data protection law asks for a parent's or guardian's consent first, with few exceptions. | Lawyer advises; Claude builds |
| 4 | **Legal steps.** Registration with the Personal Data Protection Office and a lawyer's review are not recorded as done. Privacy policy says nothing on how long data is kept. | Registration is a legal duty for those who collect personal data. | Owner and lawyer |
| 5 | **Sample content looks real.** 8 of 9 courses, all 9 products and all 6 episodes are samples. Products show prices, and most say "in stock" and can be added to the bag. | Visitors could order things that don't exist. | Claude removes; owner adds real content |
| 6 | **Untrue or unproven wording.** The Education footer says "accredited" and "Google Cloud Infrastructure". The site runs on Supabase and Cloudflare, and the app's own documentation says not to claim accreditation. The Shop says "Verified Competition Quality". | Misleading claims damage trust and may be a legal risk. | Claude corrects; owner supplies proof of any accreditation |
| 7 | **No alarm.** No alert rules and no uptime check. | The site could be down for days unnoticed. | Claude, with the owner's alert email |
| 8 | **No own domain.** The test address is written in at least 7 files. | Weak for trust, email links and search. | Owner buys; Claude connects |
| 9 | **Sign-in protection.** The leaked-password check is off (needs the paid plan), and sign-up has no robot check. Every admin account should use two-step sign-in. | Stolen passwords are a common way in, and an admin account opens everything. | Owner and Claude |

## 3. Should be fixed soon

| # | Problem | Fix |
|---|---|---|
| 10 | Three "Something went wrong" crashes on the live site (two on 24 December, one early on 25 December, UTC). I tried to repeat them with a missing page file, at normal and slow speed, and could not. The cause is not confirmed. | Investigate, then recover automatically |
| 11 | No tests run before a release. Any merge to `main` goes live, and `main` has no protection rule. | Run the checks first and block a failing release |
| 12 | No written or practised way to undo a bad release | Write it and rehearse it once |
| 13 | 157 error reports are open. 106 are only "you are offline" notices, and 20 came from test copies, which should not write to the live log. | Stop recording both; clear the list |
| 14 | A photo on the football boots shows the Nike logo; the right to use it is not confirmed | Use own or licensed photos |
| 15 | Public footer links open internal technical documentation | Remove from the public site |
| 16 | The managed sports list in the database is empty | Add the real sports |
| 17 | Course and coursework storage accepts any file type | Limit the types |
| 18 | Old sign-in return addresses (`localhost`, the old domain) were still allowed on 24 December; not re-checked | Remove at the domain step |

## 4. Can wait until after launch

- Podcast uploads are limited to 390 KB. Longer episodes must be links to outside hosting.
- Pages have no real addresses of their own, and a wrong address shows the home page instead of "page not found".
- The admin page is very heavy (1.24 MB of code) and several files are very large (up to 8,001 lines).
- The automatic code checker does not cover the app's own code.
- Two copies of the server code must be kept in step.
- Newsletter sign-ups are not confirmed by email.
- No test with a real screen reader.

## 5. What is already strong

- **Private data is locked.** All 48 tables have access rules. Acting as a visitor and as a signed-in stranger, I got 0 rows from profiles, admins, enrolments, orders, enquiries, submissions and error reports. The live payments address refused me.
- **Paid lessons stay hidden.** A visitor sees the 12 free lessons and none of the 4 paid ones.
- **Payment steps run only on the server.** Visitors and users cannot call them directly.
- **Limits against abuse** are active on sign-in, payments and other server requests.
- **No secret keys** found in the code or the public site files.
- **Tests:** 197 of 197 automatic tests pass, with 0 type errors and 0 known weak packages.
- **Database is in step:** 35 changes in the code, 35 applied live.
- **Accessibility:** 100 of 100 in the automatic scan of the four main pages (private copy, without live content).
- **Problems from 24 December now fixed:** customers can no longer cancel a paid order, the sign-in limit is proven, the footer logo label is corrected, and the sitemap works.

## 6. Speed results

Measured on a private copy with a simulated slow phone. The copy could not load live courses, products or episodes, so real pages will be heavier.

| Page | Speed score | First content | Main content |
|---|---|---|---|
| Home | 71 | 3.9 s | 4.0 s |
| Education | 71 | 3.8 s | 4.2 s |
| Podcast | 67 | 4.1 s | 5.5 s |
| Shop | 61 | 4.2 s | 7.7 s |

A good target for main content is 2.5 seconds or less.

## 7. What was and was not tested

**Checked today:** code, tests, build, packages, database rules, live error log, hosting settings, repository settings, live Home, Education, Podcast and Shop pages at phone width, sitemap, and speed and accessibility on a private copy.

**Relied on from 24 December, not repeated:** 92 of 92 database rule tests, 55 of 57 break-in attempts refused (one of the other two was harmless, the other has been fixed), and 39 of 42 user journeys passed; the 3 failures were faults in the test script.

**Not tested:**

- A full signed-in run on the live site (sign up, learn, buy).
- Real payments and refunds.
- Many people using the site at once.
- Sign-in emails arriving in different inboxes.
- An independent security test by an outside company.

## 8. Recommended order

1. Turn on backups and stronger sign-in protection (items 1 and 9).
2. Correct the wording and make test payments safe (items 2 and 6).
3. Add release checks and the alarm, and look into the crashes (items 7, 10, 11, 12).
4. Buy and connect the domain (item 8).
5. Finish the legal work, including parent consent (items 3 and 4).
6. Replace sample content with real content (item 5).
7. Switch payments to live, then test one small real payment and refund.
8. Repeat this audit on the real domain, then launch.

Steps 1 to 3 can start now. Steps 4 to 7 depend on purchases, the lawyer, Pesapal and your content, so I can't give a launch date.

## 9. Sources for outside facts

- Supabase plans: https://supabase.com/pricing
- Data Protection and Privacy Act 2019, sections 8 and 29: https://ulii.org/en/akn/ug/act/2019/9/eng@2019-05-03
- PwC Uganda legal alert on the Act: https://pwc.com/ug/en/assets/pdf/legal-alert-data-protection-and-privacy-act.pdf

This audit is not legal advice.
