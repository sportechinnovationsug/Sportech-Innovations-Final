/// <reference types="node" />
// Task 10.5b: parent consent, the server side and the emails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handleWorkerRequest } from '../worker';
import { toAppError } from '../src/backend/supabase/errors';
import { consentMessage } from '../src/services/parentConsentService';
import { ownerParentEmail, parentEmail } from '../src/utils/emailTemplates';

const site = 'https://site.test';
let ip = 1;
function server(reply: (name: string, body: Record<string, unknown>) => Response = () => new Response(null, { status: 204 })) {
  const calls: Array<{ name: string; body: Record<string, unknown> }> = [];
  const statusFetch = (async (url: string, init: { body: string }) => {
    const name = String(url).split('/rpc/')[1];
    const body = JSON.parse(init.body);
    calls.push({ name, body });
    return reply(name, body);
  }) as unknown as typeof fetch;
  const send = async (path: string, body: unknown, o: { origin?: string; ip?: string; method?: string } = {}) => {
    const res = await handleWorkerRequest(
      new Request(site + path, {
        method: o.method || 'POST',
        headers: { Origin: o.origin || site, 'Content-Type': 'application/json', 'CF-Connecting-IP': o.ip || `10.1.0.${ip++}` },
        body: o.method === 'GET' ? undefined : JSON.stringify(body),
      }) as never,
      { SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEY: 'key' } as never,
      { statusFetch } as never
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return { calls, send };
}

test('asking a parent sends only the parent address, and the answer reveals nothing', async () => {
  const s = server();
  assert.deepEqual(await s.send('/api/parent/ask', { email: ' mum@example.com ' }), { status: 200, body: { ok: true } });
  assert.deepEqual(s.calls, [{ name: 'parent_request_ask', body: { p_parent_email: 'mum@example.com' } }]);
});

test('robots, wrong addresses, other sites and extra details are stopped before the database', async () => {
  const s = server();
  assert.equal((await s.send('/api/parent/ask', { email: 'a@example.com', website: 'http://spam' })).status, 200);
  assert.equal((await s.send('/api/parent/ask', { email: 'nonsense' })).status, 400);
  assert.equal((await s.send('/api/parent/ask', { email: 'a@example.com', childName: 'James' })).status, 400);
  assert.equal((await s.send('/api/parent/ask', { email: 'a@example.com' }, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await s.send('/api/parent/ask', {}, { method: 'GET' })).status, 405);
  assert.equal(s.calls.length, 0);
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await s.send('/api/parent/ask', { email: 'a@example.com' }, { ip: '10.9.9.9' })).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429]);
});

test('database refusals become plain messages; faults stay private', async () => {
  const busy = server(() => Response.json({ code: '53400', message: 'secret detail' }, { status: 400 }));
  const res = await busy.send('/api/parent/ask', { email: 'a@example.com' });
  assert.equal(res.status, 429);
  const broken = await server(() => Response.json({ message: 'secret detail' }, { status: 500 })).send('/api/parent/ask', { email: 'a@example.com' });
  assert.equal(broken.status, 503);
  assert.doesNotMatch(JSON.stringify([res, broken]), /secret detail/);
});

test('a child continues only with an approved email and date of birth', async () => {
  const s = server((_n, b) => Response.json(b.p_child_email === 'son@example.com' && b.p_birth_date === '2012-03-05'));
  const check = async (email: string, birthDate: string) => (await s.send('/api/parent/child-check', { email, birthDate })).body;
  assert.deepEqual(await check('son@example.com', '2012-03-05'), { ok: true, approved: true });
  assert.deepEqual(await check('son@example.com', '2012-03-06'), { ok: true, approved: false });
  assert.equal((await check('son@example.com', '5 March')).ok, false);
});

test('the emails say what is needed and no more', () => {
  const ask = parentEmail('ask', { parentName: 'X', childName: 'Okello' }, site);
  assert.doesNotMatch(ask.html + ask.text, /Okello/, 'the first email holds no details');
  assert.match(ask.text, /deleted after 7 days/);
  assert.match(ask.text, /parent-consent=1/);
  const yes = parentEmail('approved', { parentName: 'Grace Akello', childName: '<b>Okello</b>', childEmail: 'son@example.com' }, site);
  assert.match(yes.text, /son@example\.com/);
  assert.match(yes.text, /stop at any time: sign in, open Account settings and look under My children/);
  assert.doesNotMatch(yes.html, /<b>Okello/);
  assert.match(parentEmail('refused', { parentName: 'Grace' }, site).text, /deleted the details of the child/);
  const own = ownerParentEmail(site);
  assert.match(own.text, /parent-requests=1/);
});

test('nothing is ticked beforehand, and an approval needs the phone call', () => {
  const form = fs.readFileSync('src/components/common/ParentConsentForm.tsx', 'utf8');
  assert.match(form, /allowChat: false, agreed: false/);
  assert.match(form, /useState\(false\);\s+const \[busy/);
  assert.match(fs.readFileSync('src/components/admin/ParentRequestsPanel.tsx', 'utf8'), /disabled=\{busy \|\| !phoned\[r\.id\]\}/);
});

test('plain refusals from the rules reach the person; technical ones do not', () => {
  assert.equal(consentMessage(toAppError({ code: '22023', message: 'Please check the phone number.' }), 'F'), 'Please check the phone number.');
  assert.equal(consentMessage(toAppError({ code: '42501', message: 'permission denied for table x' }), 'F'), 'F');
  assert.equal(consentMessage(new Error('boom'), 'F'), 'F');
});

test('the links in the emails also work for someone who has to sign in first', () => {
  const host = fs.readFileSync('src/components/common/ParentConsentHost.tsx', 'utf8');
  const yesText = parentEmail('approved', { parentName: 'Grace', childName: 'Okello', childEmail: 'son@example.com' }, site).text;
  assert.match(host, /goTo\(onAdminSignIn\)/, 'the learner sign-in refuses administrators');
  assert.match(fs.readFileSync('src/App.tsx', 'utf8'), /onAdminSignIn=\{\(\) => openAuth\('signin', undefined, 'admin'/);
  assert.match(yesText, /Sportech has already approved me/);
  assert.match(fs.readFileSync('src/components/common/UnderAgeNotice.tsx', 'utf8'), /Sportech has already approved me/, 'the email names the real button');
  assert.match(host, /if \(isAdmin\) openIfIdle\('admin'\)/);
  assert.match(host, /!closed\.current && \(s === 'welcome' \|\| s === 'none'\) \? next : s/);
});
