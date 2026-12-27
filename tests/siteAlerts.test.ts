/// <reference types="node" />
// Task 10.6c: alerts from the server's own timer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEST_KEY, watchSite, type AlertMemory } from '../src/utils/siteAlerts';
import type { SmtpConnect } from '../src/utils/smtpClient';

type World = { site: boolean; script: string; db: boolean; auth: boolean; errors: number; stuck: boolean; gmail: boolean };

/** A pretend site, database, mail server and memory. */
function world() {
  const w: World = { site: true, script: 'text/javascript', db: true, auth: true, errors: 0, stuck: false, gmail: true };
  const store = new Map<string, string>();
  const mails: string[] = [];
  const bell: string[] = [];
  let looks = 0;
  let onWait: () => void = () => {};
  const memory: AlertMemory = {
    get: async (k) => store.get(k) ?? null,
    put: async (k, v) => void store.set(k, v),
    delete: async (k) => void store.delete(k),
  };
  const connect: SmtpConnect = async () => {
    const enc = new TextEncoder();
    let out!: ReadableStreamDefaultController<Uint8Array>;
    const readable = new ReadableStream<Uint8Array>({ start: (c) => { out = c; c.enqueue(enc.encode('220 hi\r\n')); } });
    const writable = new WritableStream<Uint8Array>({
      write: (chunk) => {
        const line = new TextDecoder().decode(chunk);
        let answer = '250 ok';
        if (line.startsWith('AUTH')) answer = w.gmail ? '235 ok' : '535 bad password';
        else if (line === 'DATA\r\n') answer = '354 go';
        else if (line.startsWith('From:')) mails.push(line);
        out.enqueue(enc.encode(answer + '\r\n'));
      },
    });
    return { readable, writable, close: () => {} };
  };
  const fetcher = (async (u: string, init?: RequestInit) => {
    const url = decodeURIComponent(String(u));
    if (url.includes('/auth/v1/health')) return new Response('{}', { status: w.auth ? 200 : 503 });
    if (!w.db) throw new Error('offline');
    if (url.includes('/error_reports')) return Response.json(Array.from({ length: w.errors }, (_, id) => ({ id })));
    if (url.includes('/email_queue')) {
      assert.match(url, /status\.in\.\(waiting,sending\).*status\.eq\.failed,attempts\.gte\.5/);
      return Response.json(w.stuck ? [{ id: 'x' }] : []);
    }
    if (url.includes('/profiles')) return Response.json([{ app_uid: 'owner' }]);
    if (url.includes('/notifications')) {
      bell.push(JSON.parse(String(init?.body)).body);
      return new Response(null, { status: 201 });
    }
    return Response.json([]);
  }) as unknown as typeof fetch;
  const page = async (path: string) => {
    if (path === '/') looks += 1;
    return path === '/'
      ? new Response('<div id="root"></div><script type="module" src="/assets/a.js"></script>', { status: w.site ? 200 : 500 })
      : new Response('x', { headers: { 'content-type': w.script } });
  };
  const env = { SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'p', SUPABASE_SECRET_KEY: 's', GMAIL_APP_PASSWORD: 'abcd', SITE_MEMORY: memory as AlertMemory | undefined };
  const run = () => watchSite(env, { page, connect, fetcher, timeoutMs: 300, wait: async () => onWait() });
  const text = (i: number) => Buffer.from(mails[i].split('base64\r\n\r\n')[1].split('\r\n--')[0], 'base64').toString();
  return { w, env, store, mails, bell, run, text, looks: () => looks, whileWaiting: (f: () => void) => (onWait = f) };
}

test('one email when a problem starts, none while it lasts, one when it is over', async () => {
  const s = world();
  assert.equal(await s.run(), 'all well');
  s.w.auth = false;
  assert.equal(await s.run(), 'told');
  assert.equal(await s.run(), 'already told');
  assert.match(s.text(0), /people cannot sign in/);
  s.w.errors = 3;
  assert.equal(await s.run(), 'told');
  assert.match(s.text(1), /3 errors/);
  assert.doesNotMatch(s.text(1), /sign in\./, 'only the new problem is described');
  Object.assign(s.w, { auth: true, errors: 0 });
  assert.equal(await s.run(), 'over');
  assert.match(s.mails[2], /Subject: The Sportech website works normally again/);
  assert.equal(await s.run(), 'all well');
  assert.equal(s.mails.length, 3);
});

test('alerts still work when the database is the problem', async () => {
  const s = world();
  s.w.db = false;
  assert.equal(await s.run(), 'told');
  assert.match(s.text(0), /service that stores them is not answering/);
  assert.equal(await s.run(), 'already told');
  assert.equal(s.mails.length, 1);
});

test('a short hiccup is not an alarm; a broken release is', async () => {
  const s = world();
  s.w.site = false;
  s.whileWaiting(() => (s.w.site = true));
  assert.equal(await s.run(), 'all well');
  assert.equal(s.looks(), 2);
  s.whileWaiting(() => {});
  s.w.script = 'text/html'; // the page opens but its program file is missing
  assert.equal(await s.run(), 'told');
  assert.match(s.text(0), /pages are not opening/);
});

test('when Gmail is the problem, the bell tells once and the email is tried again', async () => {
  const s = world();
  Object.assign(s.w, { stuck: true, gmail: false });
  assert.equal(await s.run(), 'email failed');
  assert.equal(await s.run(), 'email failed');
  assert.equal(s.bell.length, 1);
  assert.match(s.bell[0], /emails are not going out/);
  s.w.gmail = true;
  assert.equal(await s.run(), 'told');
  assert.equal(s.bell.length, 1);
});

test('a test alert is sent once and changes nothing else', async () => {
  const s = world();
  s.store.set(TEST_KEY, '1');
  assert.equal(await s.run(), 'all well');
  assert.equal(await s.run(), 'all well');
  assert.equal(s.mails.length, 1);
  assert.match(s.mails[0], /Subject: Test alert: nothing is wrong/);
  assert.equal(s.store.size, 0);
});

test('without its memory the watcher stays silent instead of repeating itself', async () => {
  const s = world();
  s.w.auth = false;
  s.env.SITE_MEMORY = undefined;
  assert.equal(await s.run(), 'off');
  s.env.SITE_MEMORY = { get: async () => { throw new Error('KV down'); }, put: async () => {}, delete: async () => {} };
  await assert.rejects(s.run());
  assert.equal(s.mails.length, 0);
});
