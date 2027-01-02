import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { allServices, canOpenMonitoring, MONITORING_PLATFORM, needsAttention, roundTop, scopeHas, stepName, toggleScope, type MonitorToday } from '../src/utils/monitoring';

const admin = (assignedPlatforms: string[], status = 'active') => ({ uid: 'u1', email: 'a@example.com', emailVerified: true, role: 'admin', status, assignedPlatforms, isAdminFlag: true });
const none = { waiting: 0, late: 0, oldest: null };
const quiet: MonitorToday = { at: '2027-01-02T09:00:00Z', errors: { open: 0, serious: 0, today: 0 }, messages: { ...none, urgent: 0 }, questions: none, parents: none, payments: { stuck: 0, failed: 0, refunds: 0 }, emails: { stuck: 0, failed: 0 }, people: { total: 2, joined: 0, left: 0 } };
const works = { database: true, signIn: true, recentErrors: 0 };

test('only the super admin and the people named for it open the Monitoring Centre', () => {
  assert.equal(canOpenMonitoring(admin([MONITORING_PLATFORM])), true);
  assert.equal(canOpenMonitoring({ ...admin([]), isSuperAdminFlag: true }), true);
  for (const ctx of [admin(['all']), admin(['sportech-education']), admin([]), admin([MONITORING_PLATFORM], 'suspended'), { uid: 'u2', role: 'learner', assignedPlatforms: [MONITORING_PLATFORM] }, null]) assert.equal(canOpenMonitoring(ctx), false);
});

test('"all services" never ticks monitoring by itself, and keeps it when it was ticked', () => {
  assert.equal(scopeHas(['all'], 'sportech-shop'), true);
  assert.equal(scopeHas(['all'], MONITORING_PLATFORM), false);
  assert.deepEqual(toggleScope(['all'], MONITORING_PLATFORM), ['all', MONITORING_PLATFORM]);
  assert.deepEqual(toggleScope(['all', MONITORING_PLATFORM], MONITORING_PLATFORM), ['all']);
  assert.deepEqual(toggleScope(['all', MONITORING_PLATFORM], 'sportech-shop'), [MONITORING_PLATFORM, 'sportech-shop']);
  assert.deepEqual(allServices(['sportech-shop', MONITORING_PLATFORM]), ['all', MONITORING_PLATFORM]);
});

test('what needs attention: the most urgent first, and nothing when all is well', () => {
  assert.deepEqual(needsAttention(quiet, works), []);
  const list = needsAttention({ ...quiet, errors: { open: 3, serious: 1, today: 1 }, messages: { waiting: 4, late: 1, urgent: 0, oldest: null }, payments: { stuck: 0, failed: 1, refunds: 0 } }, { ...works, signIn: false });
  assert.deepEqual(list.map((a) => a.urgency), ['urgent', 'urgent', 'urgent', 'late', 'waiting', 'waiting']);
  assert.equal(list[0].text, 'People cannot sign in');
  assert.ok(list.some((a) => a.text === '1 message has waited more than 2 working days') && list.some((a) => a.text === '3 messages are waiting for an answer'));
});

test('the chart: round scales and names of days, months and years', () => {
  assert.deepEqual([0, 4, 5, 12, 13, 131, 1000].map(roundTop), [4, 4, 5, 12, 15, 150, 1000]);
  assert.equal(stepName('2027-01-02', 'day'), 'Sat, 2 January 2027');
  assert.equal(stepName('2027-01-01', 'month'), 'January 2027');
  assert.equal(stepName('2027-01-01', 'year'), '2027');
});

test('the rules in the migration: no open table, no name in the count, a child is never named', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20270102000084_monitoring.sql', import.meta.url), 'utf8');
  for (const fn of ['monitor_today', 'monitor_people', 'monitor_errors', 'monitor_set_error']) assert.match(sql.slice(sql.indexOf(`function public.${fn}(`)).slice(0, 900), /if not private\.is_monitor\(\) then raise exception/);
  assert.match(sql, /revoke all on private\.people_log from public, anon, authenticated/);
  const table = sql.slice(sql.indexOf('create table private.people_log'), sql.indexOf('create index people_log_time_idx'));
  assert.doesNotMatch(table, /user|email|name/);
  assert.match(sql, /'child'/);
});
