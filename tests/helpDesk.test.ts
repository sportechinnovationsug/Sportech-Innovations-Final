/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HELP_TOPICS } from '../src/help/helpContent';
import { WRITE_BACK_PAGE, readCaseKey } from '../src/services/helpCaseService';
import { designFor } from '../src/utils/emailQueue';
import { deskAlertEmail, questionAnswerEmail } from '../src/utils/emailTemplates';
import { addReadyAnswer, serviceName, waited } from '../src/utils/helpDesk';

const sql = readFileSync('supabase/migrations/20270102000085_help_desk.sql', 'utf8');
const site = 'https://site.test';
const key = 'a1'.repeat(32);
const details = { name: 'Grace Akello', answer: 'Your course is open.\nThank you', number: 12, writeBack: key };

test('the answer goes out with its text, a greeting and the private link', () => {
  const mail = designFor({ kind: 'question_answer', details: details as never }, site)!;
  assert.equal(mail.subject, 'Our answer to your message (number 12)');
  for (const text of [mail.html, mail.text]) for (const part of ['Hello Grace', 'Your course is open.\nThank you', 'Write back']) assert.ok(text.includes(part), part);
  const link = new URL(/https:\/\/\S+/.exec(mail.text)![0]);
  assert.equal(link.searchParams.get('help'), WRITE_BACK_PAGE);
  assert.equal(readCaseKey(link.search), key);
  assert.doesNotMatch(mail.text, /Reply to this email/);
  assert.match(questionAnswerEmail({ ...details, name: '' }, site)!.text, /Hello there/);
});

test('an answer cannot add code, and nothing is sent without a text or a key', () => {
  assert.doesNotMatch(questionAnswerEmail({ ...details, answer: '<script>x</script>' }, site)!.html, /<script>/);
  assert.equal(questionAnswerEmail({ ...details, answer: ' ' }, site), null);
  assert.equal(questionAnswerEmail({ ...details, writeBack: '"><a' }, site), null);
});

test('the alert for the team holds not a word of the message', () => {
  const mail = deskAlertEmail({ ...details, urgent: true }, site);
  assert.match(mail.subject, /^Urgent: message number 12/);
  assert.doesNotMatch(mail.html + mail.text, /Grace|course is open|a1a1/);
  assert.match(deskAlertEmail({ number: 3, yours: true }, site).text, /is with you/);
});

test('urgent topics are named as in the Help Centre', () => {
  const rule = new RegExp(/~\* '(\^Help: [^']+)'/.exec(sql)![1], 'i');
  const urgent = HELP_TOPICS.filter((t) => rule.test(`Help: ${t.title}`)).map((t) => t.id);
  assert.deepEqual(urgent, ['account', 'payments', 'safety']);
});

test('the rules in the migration: each function asks who it is, and the tables stay closed', () => {
  for (const fn of ['monitor_cases', 'monitor_case', 'monitor_case_write', 'monitor_case_do', 'monitor_ready_answers', 'monitor_ready_answer_save']) assert.match(sql.slice(sql.indexOf(`function public.${fn}(`)).slice(0, 700), /perform private\.need_monitor\(\)/, fn);
  assert.match(sql, /revoke all on private\.help_cases, private\.help_entries, private\.help_ready_answers from public, anon, authenticated/);
  assert.match(sql, /to anon, authenticated;/);
  assert.equal(sql.match(/to anon, authenticated;/g)!.length, 1, 'only the two functions of the private link are open to visitors');
});

test('small helpers: how long somebody waits, ready answers, names of services', () => {
  const now = Date.parse('2027-01-02T12:00:00Z');
  const ago = (minutes: number) => waited(new Date(now - minutes * 60_000).toISOString(), now);
  assert.deepEqual([0, 1, 59, 60, 47 * 60, 48 * 60].map(ago), ['less than a minute', '1 minute', '59 minutes', '1 hour', '47 hours', '2 days']);
  assert.equal(addReadyAnswer('Hello. ', 'Ready.'), 'Hello.\n\nReady.');
  assert.equal(addReadyAnswer('', 'Ready.'), 'Ready.');
  for (const t of HELP_TOPICS) assert.notEqual(serviceName(t.serviceId), 'Another service');
});
