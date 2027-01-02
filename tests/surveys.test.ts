/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { designFor } from '../src/utils/emailQueue';
import { answerRows, CALM_VIEWS, missingAnswer, MOMENTS, promoterScore, resultsCsv, surveyLink, type SurveyQuestion, type SurveyResults } from '../src/utils/surveys';

const sql = readFileSync('supabase/migrations/20270102000086_surveys.sql', 'utf8');
const body = (name: string) => { const from = sql.indexOf(`function ${name}(`); assert.ok(from > 0, name); return sql.slice(from, sql.indexOf('$$;', sql.indexOf('$$', from) + 2)); };
const q = (o: Partial<SurveyQuestion>): SurveyQuestion => ({ id: 'a', kind: 'stars', text: 'How was it?', must: false, ...o });

test('a survey asks only for what must be answered, and never goes out empty', () => {
  const list = [q({ must: true }), q({ id: 'b', kind: 'text', text: 'Why?' })];
  assert.equal(missingAnswer(list, { b: 'x' }), 'Please answer: How was it?');
  assert.equal(missingAnswer(list, { a: 1 }), '');
  assert.equal(missingAnswer([list[1]], { b: '  ' }), 'Please answer at least one question.');
  assert.equal(missingAnswer([q({ kind: 'score' })], { a: 0 }), '', '0 is an answer');
  assert.equal(missingAnswer([q({ kind: 'yesno' })], { a: false }), '', 'No is an answer');
});

test('the recommendation score', () => {
  assert.equal(promoterScore({ 10: 5, 9: 1, 8: 2, 6: 1, 0: 1 }), 40);
  assert.equal(promoterScore({ 0: 3 }), -100);
  assert.equal(promoterScore({}), null);
  assert.equal(answerRows(q({ kind: 'score' })).length, 11);
});

test('a downloaded file runs no formula from an answer', () => {
  const survey = { title: 'T', questions: [q({ kind: 'text' }), q({ id: 'b', kind: 'yesno', text: 'OK?' })] } as SurveyResults['survey'];
  const csv = resultsCsv({ survey, total: 1, abouts: [], questions: [{ id: 'a', answered: 1, average: null, counts: null, texts: [{ text: '=HYPERLINK("x")', day: '2027-01-02' }] }, { id: 'b', answered: 1, average: null, counts: { true: 1 }, texts: null }] });
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(csv.includes('"OK?","Yes","1",""') && csv.includes('"OK?","No","0",""'));
});

test('answers are anonymous, and the tables are closed', () => {
  const table = sql.slice(sql.indexOf('create table private.survey_answers'), sql.indexOf('create index survey_answers_survey_idx'));
  assert.doesNotMatch(table, /\b(person|user_id|app_uid|email)\b|timestamptz/);
  assert.match(sql, /revoke all on private\.surveys, private\.survey_answers, private\.survey_seen from public, anon, authenticated/);
  for (const fn of ['monitor_surveys', 'monitor_survey_save', 'monitor_survey_do', 'monitor_survey_results']) assert.match(body(`public.${fn}`), /perform private\.need_monitor\(\)/, fn);
  assert.match(body('public.monitor_survey_do'), /p_do in \('publish', 'delete'\) and not private\.is_super_admin\(\)/);
});

test('a child is not asked, and the question about leaving never stops anybody', () => {
  assert.match(body('private.may_be_asked'), /parent_requests/);
  assert.match(body('public.leave_survey'), /parent_requests/);
  assert.match(body('private.survey_of_key'), /is_child_email/);
  const leave = body('public.delete_own_account_why');
  assert.match(leave, /exception when others then/);
  assert.ok(leave.indexOf('perform public.delete_own_account()') > leave.indexOf('exception when others'));
  const modal = readFileSync('src/components/AccountSettingsModal.tsx', 'utf8');
  assert.match(modal, /<LeaveQuestions/);
});

test('the invitation stays away from lessons, tests, checkout and the admin pages', () => {
  for (const view of ['learner-dashboard', 'course-detail', 'sportech-shop', 'sportech-fitness', 'admin']) assert.ok(!CALM_VIEWS.includes(view), view);
  for (const m of Object.keys(MOMENTS)) assert.ok(sql.includes(`'${m}'`), m);
});

test('the help desk answer asks how the help was, only while that survey is on', () => {
  const key = 'a1'.repeat(32);
  const details = { name: 'Grace', answer: 'Done.', number: 12, writeBack: key };
  const mail = (rate?: boolean) => designFor({ kind: 'question_answer', details: { ...details, rate } as never }, 'https://site.test')!;
  for (const text of [mail(true).html, mail(true).text]) assert.ok(text.includes(surveyLink(key, 'https://site.test')));
  assert.doesNotMatch(mail().html + mail().text, /\?survey=/);
});
