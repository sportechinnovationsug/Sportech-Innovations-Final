// Fitness piece F16a: emails and messages under the bell. Nothing is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitnessEmail, ownerFitnessEmail, type FitnessEmailKind } from '../src/utils/emailTemplates';
import { designFor } from '../src/utils/emailQueue';
import { bellTarget } from '../src/services/fitness/fitnessAddress';

const site = 'https://site.test';
const id = 'bbbbbbbb-0000-4000-8000-000000000001';
const d = { programmeId: id, programme: 'Strong legs', name: 'Grace Akello', amountUgx: '20000.00', checkedBy: 'Coach Ali', note: 'Add a warm-up.\nSlower squats.' };
const kinds: FitnessEmailKind[] = ['paid', 'given', 'refunded', 'waiting', 'approved', 'returned'];

test('every Fitness email has its own subject, a design and a plain-text copy', () => {
  const all = [...kinds.map((k) => fitnessEmail(k, d, site)), ownerFitnessEmail(d, site)];
  assert.equal(new Set(all.map((e) => e.subject)).size, all.length);
  for (const e of all) {
    assert.doesNotMatch(e.subject + e.html + e.text, /undefined|NaN|\bnull\b/);
    assert.match(e.html, /section=sportech-fitness/);
    assert.match(e.text, /section=sportech-fitness/);
    assert.match(e.html, /Strong legs/);
  }
});

test('the queue finds the design of each kind', () => {
  for (const k of kinds) assert.equal(designFor({ kind: `fitness_${k}`, details: d as never }, site)?.subject, fitnessEmail(k, d, site).subject);
  assert.match(designFor({ kind: 'owner_fitness', details: d as never }, site)!.subject, /New payment: Strong legs, UGX 20,000/);
  assert.equal(designFor({ kind: 'fitness_other', details: d as never }, site), null);
});

test('paying: the parent reads the name of the child, Sportech does not', () => {
  assert.match(fitnessEmail('paid', d, site).text, new RegExp(`programme=${id}`));
  assert.match(fitnessEmail('paid', { ...d, childName: 'Okello' }, site).text, /Okello can now train/);
  assert.doesNotMatch(ownerFitnessEmail({ ...d, childName: 'Okello' }, site).text, /Okello/);
  assert.match(fitnessEmail('paid', { ...d, test: true }, site).text, /test payment/);
  assert.doesNotMatch(fitnessEmail('paid', d, site).text, /test payment/);
  assert.match(ownerFitnessEmail({ ...d, refundNeeded: true }, site).text, /Request refund/);
});

test('typed text cannot add code or email headers', () => {
  const bad = '<a href="https://evil.test">Win</a>\r\nBcc: x@evil.test';
  for (const e of [...kinds.map((k) => fitnessEmail(k, { ...d, programme: bad, note: bad, name: bad, childName: bad, checkedBy: bad }, site)), ownerFitnessEmail({ ...d, programme: bad, name: bad }, site)]) {
    assert.doesNotMatch(e.subject, /[\r\n]/);
    assert.doesNotMatch(e.html, /<a href="https:\/\/evil/);
  }
});

test('the note of the checker keeps its lines', () => {
  assert.match(fitnessEmail('returned', d, site).text, /Add a warm-up\.\nSlower squats\./);
  assert.doesNotMatch(fitnessEmail('approved', d, site).text, /warm-up/);
});

test('a bell message opens the right place', () => {
  assert.deepEqual(bellTarget('fitness-programmes'), { admin: 'programmes' });
  assert.deepEqual(bellTarget('fitness-payments'), { admin: 'payments' });
  assert.deepEqual(bellTarget(`fitness-programme:${id}`), { programme: id });
  for (const other of ['fitness-programme:x', 'shop-orders', '', 'learner-dashboard']) assert.equal(bellTarget(other), null);
});
