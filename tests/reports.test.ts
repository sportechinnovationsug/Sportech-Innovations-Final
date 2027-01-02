/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { monthReportPages } from '../src/documents/monthReportLayout';
import { designFor } from '../src/utils/emailQueue';
import { difference, GROUPS, groupsFor, LAUNCH, launchScore, monthsBack, reportCsv, type LaunchFacts, type MonthReport } from '../src/utils/reports';

const sql = readFileSync('supabase/migrations/20270102000089_reports.sql', 'utf8');
const numbers = { joined: 20, left: 1, accounts: 300, enrolled: 8, lessons: 40, certificates: 2, orders: 5, paid: 3, money: 254100, refunds: 0, messages: 9, answered: 9, late: 1, surveys: 4, errors: 2, security: 0 };
const report = (o: Partial<MonthReport> = {}): MonthReport => ({ month: '2027-01-01', start: '2026-12-01', running: false, until: '2027-01-31', now: numbers, before: { ...numbers, joined: 15, money: 100000 }, diary: [{ kind: 'incident', title: '=HYPERLINK("x")', day: '2027-01-05', solvedOn: null }], ...o });
const body = (name: string) => { const from = sql.indexOf(`function public.${name}(`); assert.ok(from > 0, name); return sql.slice(from, from + 900); };

test('every function asks who it is, and money is only for the super admin', () => {
  for (const fn of ['monitor_diary', 'monitor_diary_save', 'monitor_diary_delete', 'monitor_diary_compare', 'monitor_report', 'monitor_launch', 'monitor_launch_tick']) assert.match(body(fn), /perform private\.need_monitor\(\)/, fn);
  assert.match(sql, /revoke all on private\.diary, private\.launch_done from public, anon, authenticated/);
  assert.ok(!groupsFor({ joined: 1 }).some((g) => g.lines.some((l) => l.id === 'money')));
  assert.ok(groupsFor(numbers).some((g) => g.lines.some((l) => l.id === 'money')));
  for (const l of GROUPS.flatMap((g) => g.lines)) assert.ok(sql.includes(`'${l.id}', (`), l.id);
  assert.equal((sql.match(/provider_mode = 'live'/g) || []).length >= 5, true, 'test payments are never counted');
});

test('differences in words that are honest', () => {
  assert.equal(difference('joined', 20, 15), '+5');
  assert.equal(difference('joined', 300, 200), '+100 (+50%)');
  assert.equal(difference('left', 1, 3), '−2');
  assert.equal(difference('left', 3, 3), 'the same');
  assert.equal(difference('visits', undefined, 3), '');
  assert.equal(difference('money', 254100, 100000), '+UGX 154,100');
});

test('the list of months', () => {
  assert.deepEqual(monthsBack('2026-12-01', '2027-02-01'), ['2027-02-01', '2027-01-01', '2026-12-01']);
  assert.equal(monthsBack('2020-01-01', '2027-02-01').length, 24);
});

test('the file for Excel runs no formula and says what was not counted', () => {
  const csv = reportCsv(report());
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes('"The application","Visits","Not counted","Not counted"'));
  assert.ok(csv.includes('"Shop and payments","Money received online (UGX)","254100","100000"'));
});

test('the PDF: one page for an ordinary month, more when the diary is long, and nothing outside the paper', () => {
  const measure = (t: string, size: number) => t.length * size * 0.19;
  const make = (r: MonthReport) => monthReportPages(r, { measure, madeOn: '2027-02-01', site: 'site.test' });
  assert.equal(make(report()).length, 1);
  assert.equal(make(report({ before: null, running: true })).length, 1);
  const long = make(report({ diary: Array.from({ length: 40 }, (_, i) => ({ kind: i % 2 ? 'change' : 'incident', title: `Entry ${i} ${'with a long title '.repeat(5)}`.slice(0, 120), day: '2027-01-05', solvedOn: null })) as MonthReport['diary'] }));
  assert.ok(long.length > 1);
  for (const page of long) for (const s of page.shapes) if (s.kind === 'text') assert.ok(s.y < 290 && s.x >= 16 && s.x <= 194, s.text);
});

test('the weekly email', () => {
  const details = { from: '2026-12-28', to: '2027-01-03', now: numbers, before: numbers, waiting: { messages: 2, parents: 1, questions: 0, errors: 0, security: 0, refunds: 0 } };
  const mail = (o: object = {}) => designFor({ kind: 'owner_week', details: { ...details, ...o } as never }, 'https://site.test')!;
  assert.match(mail().subject, /28 Dec to 3 Jan/);
  assert.match(mail().text, /Waiting for your team now: 2 messages in the help desk and 1 parent request\./);
  assert.match(mail().text, /UGX 254,100/);
  assert.doesNotMatch(mail().text, /Visitors/, 'not counted in that week');
  assert.match(mail({ waiting: {} }).text, /Nothing is waiting for your team/);
  assert.equal(designFor({ kind: 'owner_week', details: {} as never }, 'https://site.test'), null);
  assert.match(designFor({ kind: 'owner_leak', details: { by: 'Okello' } as never }, 'https://site.test')!.text, /Personal Data Protection Office immediately/);
});

test('the launch checklist', () => {
  const items = LAUNCH.flatMap((g) => g.items);
  assert.equal(new Set(items.map((i) => i.id)).size, items.length);
  for (const i of items) assert.match(i.id, /^[a-z_]{2,40}$/);
  const facts: LaunchFacts = { done: { terms: { by: 'O', at: '2027-01-02' }, courses_full: { by: 'O', at: '2027-01-02' } }, courses: 48, coursesEmpty: 46, coursesNoPrice: 0, products: 0, delivery: 0, episodes: 0, ownerTwoStep: false, team: 0, errors: 0, urgent: 0, security: 0, emailsSent: 0, emailsBad: 0, livePayments: 0, liveRefunds: 0 };
  // A point that the application checks cannot be ticked by hand: only terms, courses_full (two courses are open), courses_price, errors, events and urgent are ready.
  assert.equal(launchScore({ facts, site: null, payments: 'sandbox' }).done, 6);
});
