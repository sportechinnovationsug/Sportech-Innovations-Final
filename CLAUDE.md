# Sportech Innovations: project guide for Claude

Sportech Innovations is a sports-technology ecosystem: a parent site plus four services:
**Sportech Education** (Code, Athlete, Coach and Referees academies), **Sportech Podcast**,
**Sportech Shop** and **Sportech Fitness** (training programmes and fitness tests). This repository holds all of them in one web app.

## How we work (owner's rules; always follow)

- **One task at a time:** plan → explain → implement → test → present → **wait for approval**.
  Approval of one task is never approval of the next. Don't add unrelated changes.
- **Owner is not a programmer:** explain in simple language, ask one question at a time, and
  give numbered steps for anything they must do outside Claude Code.
- **End every task with the report format:** TASK, OBJECTIVE, IMPLEMENTATION, FILES AFFECTED,
  TESTING, ISSUES, NEXT RECOMMENDED TASK, MY APPROVAL.
- **Update `DEVELOPMENT_PROGRESS.md`** after every completed task.
- **Preserve working features.** Inspect before changing; no rewrites or stack changes
  without approval. Supabase is the backend; don't move back to Firebase or add another backend.
- **Ask first** before: production data changes, database schema changes on the cloud project,
  deploys of risky changes, live payments, installing tools that need account access, or
  anything irreversible. Read-only SQL on the cloud project is fine.
- **Report serious security problems immediately**, before continuing other work.
- **Never put secrets in code, GitHub or chat** (Supabase secret/service-role key, database
  password, SMTP password, OAuth secrets, payment keys). The owner enters secrets in dashboards.

## Stack

| Part | What it is |
|---|---|
| Frontend | React 19 + TypeScript + Vite + Tailwind CSS 4, single-page app (`src/`) |
| Backend | Supabase project **Sportech Education** (ref `rrzyyvwdkvpvknfvhseo`, West EU): Postgres with row-level security, Auth, Realtime, Storage |
| Server code | Cloudflare Worker `worker.ts` (`/api/*`: error reports, auth security checks, file validation, YouTube live status). `server.ts` is the local dev server (Express, port 3000) with the same endpoints. |
| Hosting | Cloudflare Workers, worker `sportech-innovations-final` → https://sportech-innovations-final.sportechinnovationsug.workers.dev (static files from `dist/`) |
| Email | Supabase Auth via Gmail SMTP (sender "Sportech Innovations"); branded templates in `supabase/templates/` |
| Order, course, parent and question emails | Database triggers fill `email_queue`; the Worker's timer (`scheduled` in `worker.ts`, every 2 minutes) sends them through Gmail. Designs in `src/utils/emailTemplates.ts`. Secret: `GMAIL_APP_PASSWORD` |

## Project structure

- `src/App.tsx`: top-level app and section switching (`?section=sportech-education|sportech-podcast|sportech-shop|sportech-fitness|sportech-innovations`).
- `src/pages/`: page-level views (academies, courses, dashboard, shop, podcast, admin).
- `src/components/`: UI, grouped by area (`admin/`, `education/`, `educator/`, `talks/` = Podcast, `shop/`, `innovations/`, `common/`, `modals/`).
- `src/context/AuthContext.tsx`: sign-in state, roles and profile. `CartContext.tsx`: Shop cart.
- `src/services/`: data access per service (`educationService.ts`, `sportechTalksService.ts`, `shop/`).
- `src/backend/compat/`: Firebase-style API (`auth`, `firestore`) implemented on Supabase, so the
  original app code runs unchanged. `BACKEND_PROVIDER` comes from `VITE_BACKEND_PROVIDER`.
- `src/backend/supabase/`: Supabase client, table map (`tables.ts`), row mapping (`mapper.ts`),
  generated columns (`columns.generated.ts`), `callFunction` for database functions.
- `src/utils/`: shared helpers. `rbac.ts` = roles/permissions in the UI; `siteOrigin.ts` = public site address.
- `supabase/migrations/`: the database (tables, access rules, functions). The source of truth for schema.
- `tests/`: unit tests; `tests/integration/`: end-to-end tests against Supabase.
- `docs/`: `PRODUCTION_READINESS_AUDIT.md` (current audit), `IMPLEMENTATION_ROADMAP.md`, `SUPABASE_MIGRATION.md`.

Large files that touch every service: `src/pages/AdminPage.tsx`, `src/context/AuthContext.tsx`, `src/App.tsx`. Change them carefully.

## Commands

```bash
npm install                 # .npmrc sets legacy-peer-deps
npm run dev                 # local app + API on http://localhost:3000
npm run build               # production build into dist/ (uses .env.production → Supabase)
npm run lint                # TypeScript type check (tsc --noEmit)
npx eslint .                # lint
npm test                    # unit tests
npm run supabase:start                  # local Supabase (needs Docker)
npm run test:supabase-it                # integration tests against local Supabase
```

Integration tests can target the cloud project with `SUPABASE_IT_URL`, `SUPABASE_IT_PUBLISHABLE_KEY`
and `SUPABASE_IT_SECRET_KEY`; they create and delete their own test users. Don't leave test data behind.

## Conventions

- **Schema changes go in a new migration** in `supabase/migrations/` (never edit applied ones);
  test locally first, then apply to the cloud project only with approval.
- Age rule: a person must have confirmed being 18 or over, or be a child with an approved parent request (`private.age_confirmed`, `public.parent_requests`). The Worker's timer calls `parent_rules_run` (yearly renewal, 18th birthday, deleting closed children after 30 days). A new table that holds a person's data must be added to `private.delete_child`. If the consent text changes, change `CONSENT_VERSION` in `src/services/parentConsentService.ts`. New tables where people save something get the
  `a_require_confirmed_age` trigger. Never store a date of birth of an adult, or anything about a minor without a parent's consent.
- Search: every search bar uses `src/utils/smartSearch.ts` (`smartFilter(list, query, FIELDS)`, with `FIELDS` declared once outside the component); courses use `courseSearch.ts` and `CourseSearchBox`. It reads the list itself, so a new item needs no work. Never name a module of a paid course in a result.
- Monitoring Centre: the role is `'sportech-monitoring'` in `assigned_platforms`, and `all` does not include it. A monitor reads no table: every number or name comes from a `monitor_*` function that checks `private.is_monitor()`. Use numbers; a name only where the person has a problem, and never a child's. Something open to "any admin" must use `private.is_service_admin()`. Help desk: a message stays a row of `enquiries` (new, in_review = waiting; responded = answered; archived = closed); who handles it, answers, notes and history are in `private.help_cases` and `private.help_entries`. The urgent topics are found by their titles in `HELP_TOPICS`.
- Surveys (`private.surveys`, migration 86): `survey_answers` never gets a person or a time; who was asked is in `survey_seen`. Never ask a child, and nothing about a survey may stop somebody from deleting the account (`delete_own_account_why`). The answer to a choice is its place in the list, so questions are locked once somebody answered.
- Admin record (`private.admin_record`, migration 87): the trigger `z_record` on a table writes what staff change; a new table with prices, rights, marks or payments gets this trigger. It is never changed or deleted by code. Pause an account only with `account_pause` and `account_resume`. Security events come from the Worker (`src/utils/securityEvents.ts`, service role only); never keep an IP address.
- App use (`private.use_counts`, migration 88): one number for each day and thing, never anything about a person, a visitor or a device. Count with `countPage`, `countStep` and `useSearchCount` (`src/utils/useCounter.ts`) only; a new step goes into `PATHS` in `src/utils/appUse.ts`. Counting something new needs a line in the privacy policy first.
- Reports (migration 89): `private.report_numbers` is the one place for the numbers of the month report, the weekly email and the diary; a new number also goes into `GROUPS` in `src/utils/reports.ts`. Money only for the super admin; test payments never count. The launch checklist is `LAUNCH` in the same file.
- Help answers for the whole app are in `src/help/helpContent.ts` and `helpFaqs.ts`. When a screen, button name or rule changes, change the answer too (`tests/helpCentre.test.ts` checks many of them).
- Access is enforced by row-level security in the database, not just the UI. Every new table gets RLS and policies.
- Certificates and transcripts are made only by the database (`issue_course_certificate`, `issue_module_certificate`, `issue_transcript`) and checked with `check_document`; nobody can insert one. Their design is in `src/documents/` (one drawing for the screen and the PDF). Digital badges are signed by the Worker with the secret `BADGE_SIGNING_KEY`.
- Introductory letters for industrial training are made only by the database (`make_training_letter`, private table, `src/services/trainingLetterService.ts`); the design is `src/documents/trainingLetterLayout.ts`, and the papers to print (form, logbook, skills) are in `trainingPapersLayout.ts`, with the marks of `TRAINING_MARKING`. The public check never shows the workplace or the town.
- Notes of a course are plain text with a few marks (`src/utils/noteText.ts`) in the `content` of a sub-topic. The PDF is made from that text in the browser (`src/documents/notesLayout.ts`), so it always matches; never store a second copy. A line `![Words under it](name)` shows a picture of `src/data/notePictures.ts` (files in `public/note-pictures/`): only own drawings and public domain or CC0 photos, with the source in the list. The repository is public: never commit the owner's notes.
- Joining a service (migration 90): everybody may look at every service and academy. The first real step there (start a course, play an episode, place an order, train) asks once to join: wrap the step in `joinFirst` of `useJoinFirst` (`src/components/common/JoinServiceDialog.tsx`, words in `src/utils/joinPlaces.ts`). Signing in never refuses somebody for that. The database writes the membership too (`private.join_service`). What is inside a free course opens only with an enrolment (`private.can_read_course_content`).
- Coming soon (migration 91): `courses.lessons_ready` is written by the database alone (`private.course_ready`: lesson text, a reading, a video, a book or a file; projects, tasks and quizzes alone do not count). A published course without it is shown with "Coming soon" and nobody can enrol, pay or start a trial; it opens by itself. Use `isComingSoon` (`src/utils/comingSoon.ts`) wherever a course is shown.
- Course content is not downloadable: use `useContentDownloads`, `usePrintGuard` and `playerGuard` (`src/hooks/useContentDownloads.ts`) in every new viewer or player of course content.
- Every module of every course has exactly five projects (materials of the type `project` with a `module_id`); the learner chooses one (`choose_project`). Helpers: `src/utils/moduleProjects.ts`. The database refuses a sixth and opens the choice only when five are published.
- Final assessments: questions, answers and marks are in private tables and go only through the functions of `20261231000077_final_assessment.sql` (`src/services/finalsService.ts`). Never send the right answers, the guides or marks that are not approved to a learner. Never commit real questions: the repository is public.
- Known weaknesses copied from Firebase are marked `PARITY GAP` in the migrations; fix them as roadmap tasks.
- `.env.production` is committed on purpose and holds only public values. Never add secrets to it.
- Don't commit regenerated files: `.manual-changelog.json`, `.manual-snapshot.json`,
  `SOFTWARE_USER_GUIDE.md`, `src/generated/softwareManualManifest.ts` (restore with `git checkout --`).
- Super admin = `sportechinnovationsug@gmail.com` with a confirmed email (set in the database).
- Run the type check and unit tests before every commit; run integration tests when data access changes.

## Git and deploys

- Work on a `claude/...` branch, open a pull request into `main`, merge when the owner approves.
- Commit at sensible milestones with clear messages.
- Checks: `.github/workflows/checks.yml` (type check, unit tests, build) runs on every pull request. Merge only when it is green.
- Deploy: every push to `main` runs `.github/workflows/deploy.yml`, which repeats those checks and, only if they pass, calls a Cloudflare deploy hook
  (repository secret `CLOUDFLARE_DEPLOY_HOOK`); Cloudflare then builds (`bun run build`) and deploys
  (`npx wrangler deploy`). After merging, check the Cloudflare build result and the live site.
  Cloudflare's own GitHub app does not receive push notifications for this repository, so its preview
  builds for other branches don't run.
- Alerts, main: the Worker's timer runs `src/utils/siteAlerts.ts` every 10 minutes and emails the owner; it remembers what it told in KV (`SITE_MEMORY`).
- Alerts, backup: `.github/workflows/site-watch.yml` runs `scripts/site-watch.mjs` about every 15 minutes. It reads the home page and `/api/status`,
  and opens a `site-alert` issue that names the owner. The repository is public: alerts must never hold error texts or people's details.
- The original repository `sportech-education` and its old Firebase site must not be changed.
