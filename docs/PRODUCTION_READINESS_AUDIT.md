# Production readiness audit

**Sportech Innovations web app** (parent site, Education, Podcast, Shop)

- **Date:** 26 December 2026
- **Code checked:** `main` at `7b67bc5`, the version that is live
- **Live site:** https://sportech-innovations-final.sportechinnovationsug.workers.dev
- **Replaces:** all earlier audits (first audit, security review, accessibility review, launch readiness, final verification report). Old versions stay in the Git history.
- **How it was done:** the live site, database and hosting were only read. Nothing on them was changed.

## 1. The result

**Overall rating: 57%**

**Verdict: not ready for a public launch yet. Ready for a small test with invited people, with no real payments.**

The app itself is well built and well protected. What pulls the score down is what surrounds it: no backups, no alarm when something breaks, unfinished legal steps, sample content, and payments still in test mode. Most of these are account, legal and content jobs, not rebuilding.

### Score by area

| Area | Weight | Score | Main reason |
|---|---|---|---|
| Security | 20% | 78 | Private data is locked; some protections still missing |
| Main functions | 15% | 70 | All services work; small uploads only, live video may fail on mobile data |
| Payments and data accuracy | 10% | 72 | Server sets prices and checks payments; still test mode |
| Backups and recovery | 10% | 15 | No backups that can be restored |
| Monitoring and support | 10% | 40 | Errors are recorded, but nobody is alerted |
| Legal and privacy | 10% | 40 | No parent consent step; registration and lawyer review not done |
| Content, domain and trust | 8% | 35 | Sample content on show, test address, some untrue wording |
| Speed | 7% | 62 | Slow first load on a slow phone connection |
| Accessibility and design | 5% | 84 | Clean automatic scan; no real screen-reader test |
| Code quality and releases | 5% | 62 | Tests pass, but are not run before each release |
| **Weighted total** | **100%** | **57** | |

**Why this is lower than the 63 of 24 December:** the app did not get worse. The 63 was a plain average. This score gives more weight to what hurts most in real use, and this audit found new problems. My first version today said 59. It became 57 after I re-checked every item in the earlier audits and added the unfinished ones (section 9). The scores are my judgement from the evidence below, not a certificate.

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

**Added after checking the earlier audits:**

| # | Problem | Fix |
|---|---|---|
| 19 | Every uploaded file is still saved inside database records, not in the file storage that was set up for it. This limits course files and coursework to 750 KB and podcast clips to 390 KB, and will slow the database as it grows. | Move uploads to file storage |
| 20 | Live video classes connect people directly, with no relay service. They will fail for some learners on mobile networks. | Add a relay service, or teach live classes on YouTube Live |
| 21 | No emails are sent for orders, course enrolments, certificates or enquiry replies. People only see the bell inside the app. | Add an email service |
| 22 | One shared profile holds data for every service, so an Education admin can see a Shop customer's delivery address | Separate each service's data |
| 23 | Live class access is not yet limited to the learners of that class | Limit live classes to their own learners |
| 24 | No record of what admins do, such as changing prices or roles | Add an admin activity log |
| 25 | An order that is never paid keeps its stock reserved until someone cancels it | Cancel unpaid orders after a set time |
| 26 | No separate test copy of the site and database (you chose to postpone this) | Create one before bigger changes |

## 4. Can wait until after launch

- Pages have no real addresses of their own, and a wrong address shows the home page instead of "page not found".
- The admin page is very heavy (1.24 MB of code) and several files are very large (up to 8,001 lines).
- The automatic code checker does not cover the app's own code.
- Two copies of the server code must be kept in step.
- Newsletter sign-ups are not confirmed by email.
- No test with a real screen reader.
- The super admin is one fixed email address written into the code and database, with no second owner or written recovery steps.
- The Shop's bag code wraps the whole app, so a fault in it could affect Education and Podcast.
- Shop sports and product groups are fixed in the database; a new one needs a developer.
- Links shared on WhatsApp or Facebook have no picture.
- No automatic test clicks through whole journeys in a browser, and many tests only check the wording of the code.
- Old names remain inside the project ("react-example", "Sportech Education", Firebase and "Talks"), and podcast sign-ups are recorded under Code Academy.
- The four academy pages are separate copies, and about 2,900 colours are typed in by hand instead of using the shared palette.
- Time spent, readings and videos watched are reported by the learner's own browser. Marks and unit completion for submitted work are checked by the server.
- The Shop footer has no admin sign-in; other footers do (your decision).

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
6. Improve uploads, live classes and emails (items 19 to 21, and 23) before running paid or live classes.
7. Replace sample content with real content (item 5).
8. Switch payments to live, then test one small real payment and refund.
9. Repeat this audit on the real domain, then launch.

Steps 1 to 3 can start now. Steps 4 to 8 depend on purchases, the lawyer, Pesapal and your content, so I can't give a launch date.

## 9. Follow-up on the earlier audits

Every finding in the five earlier audits was compared with today's code, database rules and tracker. Codes in brackets are the old audit numbers.

**Finished:**

- **Education:** paid courses can't be opened for free (E1); learners can't issue their own certificates (E2); educators see only their own learners (E3).
- **Podcast:** drafts are hidden (P1); the Podcast has its own team and review step (P2, X5); chat moderation is checked (P3).
- **Shop:** payment step (S1), server prices (S2), protected stock (S3), restock on cancelling (S4), orders kept on the server (S5), paid orders can't be cancelled by the customer (N1).
- **Shared:** admins limited to their own service (X2, X3); moved off the trial Firebase project (C3); install problem fixed (C6); upload rules corrected (X6).
- **Security review:** course files protected, educator emails hidden, request limits, Firebase leftovers removed, media listing stopped, speed warnings fixed (items 1, 2, 5, 6, 7, 10, 11).
- **Accessibility:** all 9 findings, plus the footer logo label (N10).
- **Launch checks:** update error screen, admin crash and old wording (B1, B2, B3); sign-in limit (N4); sitemap (N13); old comment (N15). The new crashes in item 10 are a separate, unsolved matter.

**Not finished, and where each one is in this audit:**

| Earlier finding | Now in |
|---|---|
| No backups (N2) | Item 1 |
| Payments in test mode (N5) | Item 2 |
| Legal steps (N8) | Items 3 and 4 |
| Sample content and empty sports list (N9) | Items 5 and 16 |
| No alerts or uptime check, open error reports (N7) | Items 7 and 13 |
| Own domain (N6) | Item 8 |
| Leaked-password check, robot check (N3) | Item 9 |
| No checks before release (I-17) | Item 11 |
| Undo steps not written | Item 12 |
| Right to use brand logos | Item 14 |
| Old sign-in return addresses | Item 18 |
| Files stored in records (E5, S6, N11) | Item 19 |
| Live video relay (I-26) | Item 20 |
| Order and course emails (I-27) | Item 21 |
| One shared profile (X4) | Item 22 |
| Admin activity log (S2-15) | Item 24 |
| No test copy | Item 26 |
| Heavy pages (N16) | Section 6 |
| Audio skipping (N14) | See below |
| Page addresses (C1), two servers (C4), large files (C5, X8), Shop bag (C7), super admin email (X7), names (C2, P4, P5), academy pages (E6), Shop groups (S7), self-reported progress (E4), code checker (N12), newsletter confirmation, share pictures, screen reader, Shop footer sign-in (B4) | Section 4 |

**Audio skipping (N14):** the server sends a whole audio file instead of only the part asked for, so skipping ahead may fail on some browsers. This was found on 24 December and not re-checked. Fix it together with item 19.

Item 23 is new and item 25 comes from the roadmap; neither was a finding in the earlier audits. Wished-for new features, such as scheduled episodes, a podcast feed for Spotify and play counts, stay in `docs/IMPLEMENTATION_ROADMAP.md`.

## 10. Sources for outside facts

- Supabase plans: https://supabase.com/pricing
- Data Protection and Privacy Act 2019, sections 8 and 29: https://ulii.org/en/akn/ug/act/2019/9/eng@2019-05-03
- PwC Uganda legal alert on the Act: https://pwc.com/ug/en/assets/pdf/legal-alert-data-protection-and-privacy-act.pdf

This audit is not legal advice.
