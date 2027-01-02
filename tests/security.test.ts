/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { designFor } from '../src/utils/emailQueue';
import { needsAttention, type MonitorToday } from '../src/utils/monitoring';
import { AREAS, changeLines, countryName, recordLine, securityText, type AdminRecord } from '../src/utils/security';
import { noteSecurity, securityCalls } from '../src/utils/securityEvents';

const sql = readFileSync('supabase/migrations/20270102000087_security_record.sql', 'utf8');
const body = (name: string) => { const from = sql.indexOf(`function ${name}(`); assert.ok(from > 0, name); return sql.slice(from, sql.indexOf('$$;', sql.indexOf('$$', from) + 2)); };
const check = { action: 'signin', outcome: 'failure', identifierHash: 'id_a_b', verifiedUid: null, country: 'UG' };
const line = (o: Partial<AdminRecord>): AdminRecord => ({ id: 1, at: '', actor: 'Okello', area: 'price', action: 'changed', source: 'courses', title: 'Java', person: null, before: {}, after: {}, hidden: false, ...o });

test('only wrong sign-ins, and verified sign-ins, are told to the Monitoring Centre', () => {
  assert.deepEqual(securityCalls(check), [{ p_kind: 'wrong_password', p_ident: 'id_a_b', p_country: 'UG' }]);
  assert.deepEqual(securityCalls({ ...check, reason: 'credential_stuffing_rate_limit' }).map((c) => c.p_kind), ['wrong_password', 'many_accounts']);
  assert.deepEqual(securityCalls({ ...check, outcome: 'attempt' }), []);
  assert.deepEqual(securityCalls({ ...check, outcome: 'success' }), [], 'a success without a checked person is nothing');
  assert.deepEqual(securityCalls({ ...check, outcome: 'success', verifiedUid: 'u1', country: 'x' }), [{ p_kind: 'staff_sign_in', p_person: 'u1', p_country: null }]);
});

test('a sign-in goes on when the note cannot be written', async () => {
  const env = { SUPABASE_URL: 'https://x.test', SUPABASE_SECRET_KEY: 'k' };
  const log = console.error;
  console.error = () => {};
  await noteSecurity(env, check, (async () => { throw new Error('down'); }) as typeof fetch);
  await noteSecurity(env, check, (async () => new Response('', { status: 500 })) as typeof fetch);
  console.error = log;
  await noteSecurity({}, check, (async () => { throw new Error('must not be called'); }) as typeof fetch);
});

test('the access rules', () => {
  for (const fn of ['monitor_find_account', 'monitor_paused', 'account_pause', 'account_resume', 'monitor_security', 'monitor_security_done', 'monitor_record']) assert.match(body(`public.${fn}`), /perform private\.need_monitor\(\)/, fn);
  assert.match(sql, /grant execute on function public\.security_event_add\(text, text, text, text\) to service_role;/);
  assert.doesNotMatch(sql, /security_event_add[^;]*to (anon|authenticated)/);
  const why = body('private.why_not_pause');
  const order = ['private.app_uid()', "'owner'", 'private.is_super_admin()', "'admin'", "'child'"].map((x) => why.indexOf(x));
  assert.deepEqual([...order].sort((a, b) => a - b), order, 'owner first, then the super admin, then the limits of a monitor');
  assert.match(sql, /before truncate on private\.admin_record/);
  const columns = sql.slice(0, sql.indexOf('create or replace function')).replace(/--.*/g, '');
  assert.doesNotMatch(columns, /\bip\b|inet/);
  for (const [, area] of sql.matchAll(/record_change\('(\w+)'/g)) assert.ok(AREAS.some((a) => a.id === area), area);
});

test('the record in plain words', () => {
  assert.equal(recordLine(line({})), 'changed the course Java');
  assert.equal(recordLine(line({ source: 'profiles', title: '', person: 'A learner', before: { status: 'active' }, after: { status: 'suspended' } })), 'paused the account of a learner');
  assert.equal(recordLine(line({ source: 'enrolments', action: 'added', person: 'Nakato' })), 'gave access to the course Java, for Nakato');
  assert.deepEqual(changeLines(line({ before: { price_ugx: 50000, module_prices: { One: 50000, Two: 1 } }, after: { price_ugx: 5000, module_prices: { One: 5000, Two: 1 } } })), [{ name: 'Price', from: 'UGX 50,000', to: 'UGX 5,000' }, { name: 'Price of One', from: 'UGX 50,000', to: 'UGX 5,000' }]);
  assert.deepEqual(changeLines(line({ before: { assigned_platforms: ['sportech-shop'] }, after: { assigned_platforms: ['sportech-shop', 'sportech-monitoring'] } })), [{ name: 'Services', from: 'Shop', to: 'Shop, Monitoring Centre' }]);
});

test('events, names of countries and the list of today', () => {
  for (const [, kind] of /kind in \(('wrong_password'[^)]+)\)/.exec(sql)![1].matchAll(/'(\w+)'/g)) assert.ok(securityText({ kind, country: null, times: 5, who: null }), kind);
  assert.equal(countryName('UG'), 'Uganda');
  const today = { at: '', errors: { open: 0, serious: 0, today: 0 }, messages: { waiting: 0, late: 0, oldest: null, urgent: 0 }, questions: { waiting: 0, late: 0, oldest: null }, parents: { waiting: 0, late: 0, oldest: null }, payments: { stuck: 0, failed: 0, refunds: 0 }, emails: { stuck: 0, failed: 0 }, people: { total: 1, joined: 0, left: 0 } } as MonitorToday;
  assert.equal(needsAttention(today, null).length, 0);
  assert.deepEqual(needsAttention({ ...today, security: { open: 3, high: 1 } }, null).map((a) => [a.urgency, a.open]), [['urgent', 'security'], ['waiting', 'security']]);
});

test('the emails say what happened and never why', () => {
  const mail = (kind: string, details: object) => designFor({ kind, details: details as never }, 'https://site.test');
  assert.match(mail('account_paused', { reason: 'SECRET' })!.text, /You cannot sign in for now/);
  assert.doesNotMatch(mail('account_paused', { reason: 'SECRET' })!.html, /SECRET/);
  assert.match(mail('account_opened', {})!.subject, /open again/);
  assert.match(mail('owner_pause', { by: 'Okello' })!.text, /Okello paused an account/);
  assert.match(mail('owner_security', { event: 'new_country', country: 'KE', who: 'Okello' })!.subject, /Okello signed in from Kenya/);
  assert.match(mail('owner_security', { event: 'new_right', who: 'Okello' })!.text, /If you did this yourself, all is well/);
  assert.equal(mail('owner_security', { event: 'unknown' }), null);
});
