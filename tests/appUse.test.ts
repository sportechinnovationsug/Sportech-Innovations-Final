/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { biggestLoss, busiestHours, change, deviceKey, pageKey, part, PATHS, pathSteps, wordsToKeep } from '../src/utils/appUse';
import { readCounters, saveCounters } from '../src/utils/appUseServer';

const sql = readFileSync('supabase/migrations/20270102000088_app_use.sql', 'utf8');

test('words of a search are kept only when they cannot point to a person', () => {
  assert.equal(wordsToKeep('  Swimming   Lessons '), 'swimming lessons');
  for (const bad of ['ab', 'grace@example.com', '0772 123 456', '0772123456', 'https://x.co', 'x'.repeat(41)]) assert.equal(wordsToKeep(bad), null, bad);
  assert.equal(wordsToKeep('form 4 2026'), 'form 4 2026');
});

test('the server passes on only the three known fields, and at most 30 counters', async () => {
  assert.deepEqual(readCounters({ items: [{ k: 'page', n: 'courses', c: 500, uid: 'u1' }, { k: 'hour', n: '01' }, { k: 'page' }, null] }), [{ k: 'page', n: 'courses', c: 20 }]);
  assert.equal(readCounters({ items: Array.from({ length: 90 }, () => ({ k: 'page', n: 'x', c: 1 })) }).length, 30);
  assert.deepEqual(readCounters('x'), []);
  let sent: RequestInit | undefined;
  await saveCounters({ SUPABASE_URL: 'https://x.test', SUPABASE_SECRET_KEY: 'k' }, { items: [{ k: 'visit', n: 'phone', c: 1 }] }, (async (_u: unknown, init: RequestInit) => { sent = init; return new Response(''); }) as typeof fetch);
  assert.deepEqual(JSON.parse(String(sent!.body)), { p: [{ k: 'visit', n: 'phone', c: 1 }] });
});

test('nothing about a person is kept, and the staff pages are not counted', () => {
  const table = sql.slice(sql.indexOf('create table'), sql.indexOf('alter table')).replace(/--.*/g, '');
  assert.doesNotMatch(table, /person|uid|user|visitor|\bip\b|inet|timestamp/);
  assert.match(sql, /grant execute on function public\.use_count_add\(jsonb\) to service_role;/);
  assert.match(sql.slice(sql.indexOf('function public.monitor_use(')), /perform private\.need_monitor\(\)/);
  assert.equal(pageKey('admin', null), null);
  assert.equal(pageKey('course-detail', 'code-academy', 'c1'), 'course:c1');
  assert.equal(pageKey('platform-home', 'code-academy'), 'code-academy');
  const counter = readFileSync('src/utils/useCounter.ts', 'utf8');
  assert.doesNotMatch(counter, /document\.cookie|randomUUID|Math\.random/);
  for (const [, key] of counter.matchAll(/localStorage\.\w+\((\w+)/g)) assert.equal(key, 'DAY_KEY', 'only the date of the last visit');
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /allowCounting\(authLoading \? null : !isAdmin && !isEducator\)/);
});

test('the privacy policy names the day on which the counting starts', () => {
  assert.match(readFileSync('src/components/modals/LegalPolicyModal.tsx', 'utf8'), /From 4 January 2027 we count, in numbers only/);
  assert.match(readFileSync('src/utils/useCounter.ts', 'utf8'), /COUNT_FROM = Date\.parse\('2027-01-04T00:00:00\+03:00'\)/);
});

test('where people stop', () => {
  const shop = PATHS.find((p) => p.title === 'Buying in the Shop')!;
  const steps = pathSteps(shop, { product_open: 200, cart_add: 60, checkout_open: 40, order_done: 10 });
  assert.deepEqual(steps.map((s) => s.share), [100, 30, 20, 5]);
  assert.equal(biggestLoss(steps), 1);
  assert.equal(biggestLoss(pathSteps(shop, { product_open: 4 })), null, 'too few to say anything');
  assert.equal(biggestLoss(pathSteps(PATHS[0], { join_open: 300, joined: 30 })), null, 'two steps need no such line');
  assert.deepEqual(pathSteps(PATHS[0], { join_open: 3, joined: 5 }).map((s) => s.share), [100, null]);
  const ids = new Set(PATHS.flatMap((p) => p.steps.map((s) => s.id)));
  const type = /export type UseStep = ([^;]+);/.exec(readFileSync('src/utils/appUse.ts', 'utf8'))![1];
  for (const [, id] of type.matchAll(/'(\w+)'/g)) assert.ok(ids.has(id), id);
});

test('a device is counted once a day, and once in any time', () => {
  assert.equal(deviceKey(null, '2027-01-05'), 'new');
  assert.equal(deviceKey('rubbish', '2027-01-05'), 'new');
  assert.equal(deviceKey('2027-01-05', '2027-01-05'), null);
  assert.equal(deviceKey('2027-01-02', '2027-01-05'), 'd3');
  assert.equal(deviceKey('2026-01-02', '2027-01-05'), 'd90');
});

test('small numbers are not dressed up as percentages', () => {
  assert.equal(part(3, 12), '3 of 12');
  assert.equal(part(25, 100), '25%');
  assert.equal(change(300, 99), null);
  assert.equal(change(99, 300), null);
  assert.equal(change(150, 100), 50);
  assert.equal(change(150, null), null);
});

test('the busiest hours', () => {
  assert.equal(busiestHours({ 19: 5, 20: 9, 21: 7, '08': 3 } as never), '19:00 to 22:00');
  assert.equal(busiestHours({}), null);
});
