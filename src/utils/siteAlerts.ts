/**
 * Watches the site from the server's own timer and tells the owner (task 10.6c).
 *
 * - One email when a problem starts, one when a new kind of problem joins it, one when all is over.
 * - What was already told is remembered in Cloudflare (KV), not in the database, so the alerts
 *   still work when the database is the problem.
 * - A new problem also goes to the bell inside the app, in case Gmail is the problem.
 * The GitHub watcher (.github/workflows/site-watch.yml) stays as a second pair of eyes: this
 * one cannot report that Cloudflare itself is down.
 */
import { siteAlertEmail } from './emailTemplates';
import type { SiteAlertData } from './emailTemplates';
import { emailsConfigured } from './emailQueue';
import { SUPER_ADMIN_EMAIL } from './rbac';
import { PUBLIC_SITE_ORIGIN } from './siteOrigin';
import { readSiteStatus } from './siteStatus';
import { sendBatch } from './smtpClient';
import type { SmtpConnect } from './smtpClient';

export type SiteProblem = 'website' | 'data' | 'signin' | 'errors' | 'emails';

export interface AlertMemory {
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string) => Promise<void>;
  delete: (key: string) => Promise<void>;
}

export interface SiteAlertEnv {
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_SECRET_KEY?: string;
  GMAIL_APP_PASSWORD?: string;
  SITE_MEMORY?: AlertMemory;
}

export interface SiteAlertDeps {
  /** Opens a page or file of the site as a visitor would get it. */
  page: (path: string) => Promise<Response>;
  connect: SmtpConnect;
  fetcher?: typeof fetch;
  wait?: (ms: number) => Promise<void>;
  timeoutMs?: number;
}

const STATE_KEY = 'site-alert';
/** Writing anything to this key sends one test alert at the next check. */
export const TEST_KEY = 'send-test';

const TEXT: Record<Exclude<SiteProblem, 'errors'>, string> = {
  website: 'The website pages are not opening.',
  data: 'Courses, products and podcasts cannot load, because the service that stores them is not answering.',
  signin: 'The sign-in service is not answering, so people cannot sign in.',
  emails: 'Order and course emails are not going out. The Gmail app password may have stopped working.',
};

interface Memory {
  /** Problems the owner was told about. */
  told: SiteProblem[];
  /** Problems already on the in-app bell. */
  bell: SiteProblem[];
}

const describe = (problems: SiteProblem[], recentErrors: number): string[] =>
  problems.map((p) =>
    p === 'errors'
      ? `Visitors met ${recentErrors >= 50 ? '50 or more errors' : recentErrors === 1 ? '1 error' : `${recentErrors} errors`} in the last 2 hours.`
      : TEXT[p]
  );

function supabaseGet(env: SiteAlertEnv, fetcher: typeof fetch, path: string, init: RequestInit = {}): Promise<Response> {
  const key = (env.SUPABASE_SECRET_KEY || '').trim();
  return fetcher(`${(env.SUPABASE_URL || '').trim().replace(/\/+$/, '')}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
}

/** Emails that have waited over 30 minutes, or that were given up after 5 tries today. */
async function emailsStuck(env: SiteAlertEnv, fetcher: typeof fetch, now: number): Promise<boolean> {
  if (!emailsConfigured(env)) return false;
  const iso = (msAgo: number) => encodeURIComponent(new Date(now - msAgo).toISOString());
  try {
    const res = await supabaseGet(
      env,
      fetcher,
      `email_queue?select=id&limit=1&created_at=gt.${iso(86_400_000)}` +
        `&or=(and(status.in.(waiting,sending),created_at.lt.${iso(1_800_000)}),and(status.eq.failed,attempts.gte.5))`
    );
    if (!res.ok) return false; // The database check reports a database problem.
    const rows = (await res.json()) as unknown;
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return false;
  }
}

async function websiteOpens(page: SiteAlertDeps['page']): Promise<boolean> {
  try {
    const home = await page('/');
    const html = home.ok ? await home.text() : '';
    const script = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
    if (!html.includes('id="root"') || !script) return false;
    const js = await page(script);
    await js.body?.cancel();
    return js.ok && /javascript/.test(js.headers.get('content-type') || '');
  } catch {
    return false;
  }
}

export async function lookAtSite(
  env: SiteAlertEnv,
  deps: SiteAlertDeps,
  now = Date.now()
): Promise<{ problems: SiteProblem[]; recentErrors: number }> {
  const fetcher = deps.fetcher || fetch;
  const [opens, status, stuck] = await Promise.all([
    websiteOpens(deps.page),
    readSiteStatus(env, fetcher, now),
    emailsStuck(env, fetcher, now),
  ]);
  const recentErrors = status.recentErrors || 0;
  const problems: SiteProblem[] = [];
  if (!opens) problems.push('website');
  if (!status.database) problems.push('data');
  if (!status.signIn) problems.push('signin');
  if (recentErrors > 0) problems.push('errors');
  if (stuck) problems.push('emails');
  return { problems, recentErrors };
}

async function email(env: SiteAlertEnv, deps: SiteAlertDeps, data: SiteAlertData, now: number): Promise<boolean> {
  if (!env.GMAIL_APP_PASSWORD?.trim()) return false;
  let sent = false;
  await sendBatch(
    [{ id: `alert${now}`, to: SUPER_ADMIN_EMAIL, ...siteAlertEmail(data, PUBLIC_SITE_ORIGIN) }],
    {
      user: SUPER_ADMIN_EMAIL,
      password: env.GMAIL_APP_PASSWORD.replace(/\s+/g, ''),
      fromName: 'Sportech Innovations',
      connect: deps.connect,
      timeoutMs: deps.timeoutMs,
    },
    async (_id, r) => {
      sent = r.result === 'sent';
    }
  );
  return sent;
}

async function ringBell(env: SiteAlertEnv, fetcher: typeof fetch, lines: string[]): Promise<boolean> {
  try {
    const who = await supabaseGet(env, fetcher, `profiles?select=app_uid&role=eq.admin&email=eq.${encodeURIComponent(SUPER_ADMIN_EMAIL)}&limit=1`);
    const uid = who.ok ? ((await who.json()) as Array<{ app_uid: string }>)[0]?.app_uid : null;
    if (!uid) return false;
    const res = await supabaseGet(env, fetcher, 'notifications', {
      method: 'POST',
      body: JSON.stringify({ user_id: uid, service: 'innovations', kind: 'site_alert', title: 'The website needs attention', body: lines.join(' ').slice(0, 600) }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type AlertOutcome = 'off' | 'all well' | 'told' | 'already told' | 'over' | 'email failed';

export async function watchSite(env: SiteAlertEnv, deps: SiteAlertDeps, now = Date.now()): Promise<AlertOutcome> {
  const memory = env.SITE_MEMORY;
  if (!memory) return 'off';
  // Without the memory nothing is sent, so a fault there cannot cause an email every 10 minutes.
  const saved = await memory.get(STATE_KEY);
  let past: Memory = { told: [], bell: [] };
  try {
    const parsed = saved ? (JSON.parse(saved) as Partial<Memory>) : null;
    if (Array.isArray(parsed?.told) && Array.isArray(parsed?.bell)) past = { told: parsed.told, bell: parsed.bell };
  } catch {
    // Unreadable: start again.
  }
  if (await memory.get(TEST_KEY)) {
    await memory.delete(TEST_KEY);
    await email(env, deps, { kind: 'test', problems: [] }, now);
  }

  const wait = deps.wait || ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let found = await lookAtSite(env, deps, now);
  // Look again before reporting, so a short hiccup or a release in progress is not an alarm.
  for (let i = 0; i < 2 && found.problems.some((p) => p === 'website' || p === 'data' || p === 'signin'); i++) {
    await wait(30_000);
    found = await lookAtSite(env, deps, now);
  }
  const { problems, recentErrors } = found;
  const save = (next: Memory) => memory.put(STATE_KEY, JSON.stringify(next));

  if (problems.length === 0) {
    if (past.told.length === 0) {
      if (past.bell.length > 0) await memory.delete(STATE_KEY);
      return 'all well';
    }
    if (!(await email(env, deps, { kind: 'over', problems: [] }, now))) return 'email failed';
    await memory.delete(STATE_KEY);
    return 'over';
  }

  const newOnBell = problems.filter((p) => !past.bell.includes(p));
  if (newOnBell.length > 0 && (await ringBell(env, deps.fetcher || fetch, describe(newOnBell, recentErrors)))) {
    past = { ...past, bell: [...past.bell, ...newOnBell] };
    await save(past);
  }
  const fresh = problems.filter((p) => !past.told.includes(p));
  if (fresh.length === 0) return 'already told';
  // Not remembered as told until the email really went out: it is tried again at the next check.
  if (!(await email(env, deps, { kind: 'problem', problems: describe(fresh, recentErrors) }, now))) return 'email failed';
  await save({ ...past, told: [...past.told, ...fresh] });
  return 'told';
}
