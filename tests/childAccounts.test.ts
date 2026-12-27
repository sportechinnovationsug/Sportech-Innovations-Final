/// <reference types="node" />
// Task 10.5c: withdrawing, the yearly renewal, the 18th birthday and the limits a child sees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { runParentRules } from '../src/utils/parentRequests';
import { designFor } from '../src/utils/emailQueue';
import { getReadableErrorMessage } from '../src/firebase/errors';

const site = 'https://site.test';
const read = (p: string) => fs.readFileSync(p, 'utf8');
const mail = (kind: string, details: Record<string, unknown> = {}) =>
  designFor({ kind, details: { parentName: 'Grace Akello', childName: '<b>Okello</b>', validUntil: '2027-12-27T14:25:37Z', deleteOn: '2027-01-26T22:30:00Z', ...details } } as never, site)!;

test('the timer runs the rules for children on the server, also when email is not set up', async () => {
  const calls: string[] = [];
  const ok = (async (url: string) => (calls.push(String(url)), Response.json({}))) as unknown as typeof fetch;
  await runParentRules({ SUPABASE_URL: 'https://db.test/', SUPABASE_SECRET_KEY: 'k' }, ok);
  assert.deepEqual(calls, ['https://db.test/rest/v1/rpc/parent_rules_run']);
  await runParentRules({}, ok);
  assert.equal(calls.length, 1, 'nothing without the keys');
  const bad = (async () => Response.json({ message: 'secret' }, { status: 500 })) as unknown as typeof fetch;
  await assert.rejects(runParentRules({ SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEY: 'k' }, bad), /^Error: parent_rules_run answered 500$/);
  const worker = read('worker.ts');
  assert.ok(worker.indexOf('await runParentRules(env)') < worker.indexOf('await sendQueuedEmails(env'));
});

test('the new emails give the dates in Ugandan time and the right way out', () => {
  const renew = mail('parent_renew');
  assert.match(renew.text, /ends on 27 December 2027/);
  assert.match(renew.text, /my-children=1/);
  const withdrawn = mail('parent_closed', { closeReason: 'withdrawn' });
  assert.match(withdrawn.text, /as you asked/);
  assert.match(withdrawn.text, /On 27 January 2027 we delete everything/);
  assert.match(withdrawn.text, /Open the account again/);
  assert.match(mail('parent_closed', { closeReason: 'expired' }).text, /not renewed/);
  assert.doesNotMatch(mail('parent_closed', { closeReason: 'child_left' }).text, /Open the account again/);
  assert.match(mail('parent_grown').text, /18 now/);
  assert.match(mail('child_grown').text, /confirm your date of birth once/);
  for (const kind of ['parent_renew', 'parent_closed', 'parent_grown', 'child_grown']) {
    const m = mail(kind);
    assert.doesNotMatch(m.html + m.text, /undefined|null|Invalid/);
    assert.doesNotMatch(m.html, /<b>Okello/);
  }
});

test('a child is told what the account cannot do, before trying', () => {
  assert.match(read('src/components/shop/ShopCheckoutModal.tsx'), /\{isChild && <ChildLimitNote about="order"/);
  assert.match(read('src/components/shop/ShopPayOnlineButton.tsx'), /if \(isChild\) return <ChildLimitNote about="pay"/);
  assert.match(read('src/pages/CourseDetailPage.tsx'), /onlinePayment === 'open' && !isChild;/);
  assert.match(read('src/pages/CourseDetailPage.tsx'), /isChild\s+\? 'Send a request'\s+: 'Pay another way'/);
  for (const p of ['src/components/talks/SportechTalkPlayerModal.tsx', 'src/components/live/LiveLectureClassroomModal.tsx']) {
    assert.match(read(p), /currentUser && !mayChat/);
  }
  assert.match(getReadableErrorMessage({ code: 'auth/user-disabled', message: 'User is banned' }), /This account is closed/);
});

test('withdrawing asks first, renewing is never ticked beforehand', () => {
  const panel = read('src/components/common/MyChildrenPanel.tsx');
  assert.match(panel, /useState\(false\);\s+const \[busy/);
  assert.match(panel, /setAgreed\(false\)/);
  assert.match(panel, /disabled=\{busy \|\| !agreed\}/);
  assert.match(panel, /Yes, withdraw/);
  assert.match(read('src/components/AccountSettingsModal.tsx'), /<MyChildrenPanel hideWhenEmpty \/>/);
});
