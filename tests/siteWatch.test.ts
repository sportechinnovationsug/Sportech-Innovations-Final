/// <reference types="node" />
// Task 10.6a: alerts when the live site has a problem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handleWorkerRequest } from '../worker';
import { readSiteStatus } from '../src/utils/siteStatus';

const scriptPath = '../scripts/site-watch.mjs';
type Result = { problems: string[]; recentErrors: number };
type Issue = { number: number; body: string; state: string; user: { login: string }; title: string; assignees?: string[] };
const watch = (await import(scriptPath)) as {
  look: (site: string, o: { fetcher: typeof fetch; wait: (ms: number) => Promise<void> }) => Promise<Result>;
  report: (r: Result, o: { api: unknown; owner: string; site: string }) => Promise<string>;
};
const env = { SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'pub', SUPABASE_SECRET_KEY: 'very-secret' };
const site = 'https://site.test';

test('/api/status answers yes/no and a number, and nothing private', async () => {
  const seen: Array<[string, string]> = [];
  const db = (async (u: string, init: { headers: Record<string, string> }) => {
    seen.push([String(u), init.headers.apikey]);
    return Response.json(String(u).includes('error_reports') ? [{ id: 'secret-report-id' }, { id: 'b' }] : [{ id: 'c' }]);
  }) as unknown as typeof fetch;
  const res = await handleWorkerRequest(new Request(`${site}/api/status`) as never, env as never, { statusFetch: db } as never);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, database: true, signIn: true, recentErrors: 2 });
  assert.match(res.headers.get('cache-control') || '', /no-store/);
  const errorsUrl = seen.find(([u]) => u.includes('error_reports'))!;
  assert.match(errorsUrl[0], /severity=eq\.error/);
  assert.match(errorsUrl[0], /title=neq\.Internet%20Connection%20Issue/);
  assert.equal(errorsUrl[1], 'very-secret');
  assert.ok(seen.filter(([, k]) => k === 'very-secret').length === 1, 'the secret key is used only for the count');
  const post = await handleWorkerRequest(new Request(`${site}/api/status`, { method: 'POST' }) as never, env as never, {} as never);
  assert.equal(post.status, 405);
});

test('a database or sign-in failure is seen, and a missing count is not a failure', async () => {
  const down = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
  assert.deepEqual(await readSiteStatus(env, down), { ok: false, database: false, signIn: false, recentErrors: null });
  const authDown = (async (u: string) => new Response('[]', { status: String(u).includes('/auth/') ? 503 : 200 })) as unknown as typeof fetch;
  assert.deepEqual(await readSiteStatus(env, authDown), { ok: false, database: true, signIn: false, recentErrors: 0 });
});

const live = (o: { page?: number; asset?: string; status?: unknown }) =>
  (async (u: string) => {
    if (String(u).endsWith('/api/status')) return o.status === undefined ? new Response('', { status: 404 }) : Response.json(o.status);
    if (String(u).endsWith('.js')) return new Response('x', { headers: { 'content-type': o.asset || 'text/javascript' } });
    return new Response('<div id="root"></div><script type="module" crossorigin src="/assets/a.js"></script>', { status: o.page || 200 });
  }) as unknown as typeof fetch;
const good = { database: true, signIn: true, recentErrors: 0 };
const look = async (fetcher: typeof fetch) => (await watch.look(site, { fetcher, wait: async () => {} })).problems;

test('the watcher recognises each kind of problem', async () => {
  assert.deepEqual(await look(live({ status: good })), []);
  assert.deepEqual(await look(live({ status: good, page: 500 })), ['website']);
  assert.deepEqual(await look(live({ status: good, asset: 'text/html' })), ['website']);
  assert.deepEqual(await look(live({})), ['website']);
  assert.deepEqual(await look(live({ status: { ...good, database: false, signIn: false } })), ['database', 'signin']);
  assert.deepEqual(await look(live({ status: { ...good, recentErrors: 3 } })), ['errors']);
});

test('a short hiccup is not reported', async () => {
  let n = 0;
  const bad = live({ status: good, page: 503 });
  const ok = live({ status: good });
  const fetcher = ((u: string) => (++n <= 3 ? bad : ok)(u)) as unknown as typeof fetch;
  assert.deepEqual(await look(fetcher), []);
});

test('one alert per problem: opened once, updated for a new problem, closed when over', async () => {
  const issues: Issue[] = [
    { number: 1, body: 'opened by a stranger', state: 'open', user: { login: 'stranger' }, title: 'x' },
  ];
  const comments: string[] = [];
  const api = async (method: string, path: string, body?: Record<string, never>) => {
    if (method === 'GET') return issues.filter((i) => i.state === 'open');
    if (path === '/issues') issues.push({ number: 2, state: 'open', user: { login: 'github-actions[bot]' }, ...(body as object) } as Issue);
    else if (path.endsWith('/comments')) comments.push(String((body as { body?: string })?.body));
    else Object.assign(issues.find((i) => path === `/issues/${i.number}`)!, body);
    return {};
  };
  const send = (problems: string[], recentErrors = 0) => watch.report({ problems, recentErrors }, { api, owner: 'theowner', site });
  assert.equal(await send([]), 'all well');
  assert.equal(await send(['database']), 'opened');
  assert.equal(await send(['database']), 'already reported');
  assert.equal(await send(['database', 'errors'], 4), 'updated');
  assert.equal(await send(['database', 'errors'], 5), 'already reported');
  assert.equal(await send([]), 'closed');
  assert.equal(await send([]), 'all well');
  assert.equal(issues.length, 2);
  assert.match(issues[1].body, /@theowner/);
  assert.deepEqual(issues[1].assignees, ['theowner']);
  assert.equal(comments.length, 2);
  assert.equal(issues[0].state, 'open', 'other people\'s issues are left alone');
});

test('the workflow never sends alerts from a pull request', () => {
  const yml = fs.readFileSync('.github/workflows/site-watch.yml', 'utf8');
  assert.match(yml, /github\.event_name == 'pull_request' && 'preview'/);
  assert.doesNotMatch(yml, /secrets\.|pull_request_target/);
});
