import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FINAL_BANK, FINAL_MARKS, FINAL_MINUTES, FINAL_PAPER, clock, countOfYear, examYears, isAnswered, isFullYear, thisExamYear } from '../src/services/finalsService';
import { orderedModules } from '../src/utils/academicStructure';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the app and the database agree about the paper', () => {
  const sql = read('supabase/migrations/20270101000081_final_years.sql');
  assert.ok(sql.includes(`section = 'A') >= ${FINAL_BANK.a} and count(*) filter (where section = 'B') >= ${FINAL_BANK.b}`));
  assert.ok(sql.includes(`case p.section when 'A' then ${FINAL_PAPER.a} else ${FINAL_PAPER.b} end`));
  assert.ok(sql.includes(`interval '${FINAL_MINUTES} minutes'`));
  assert.equal(FINAL_PAPER.a + FINAL_PAPER.b * 10, FINAL_MARKS);
  assert.ok(FINAL_BANK.a >= 2 * FINAL_PAPER.a && FINAL_BANK.b >= 2 * FINAL_PAPER.b, 'a second paper can have other questions');
});

test('the clock and the unanswered questions', () => {
  assert.deepEqual([7200, 3599.9, 61, 0, -3].map(clock), ['2:00:00', '0:59:59', '0:01:01', '0:00:00', '0:00:00']);
  assert.equal(isAnswered({ id: 'a', section: 'A', question: '' }, { a: 0 }), true, 'the first answer counts too');
  assert.equal(isAnswered({ id: 'b', section: 'B', question: '' }, { b: '  ' }), false);
});

test('how a module is marked is kept when a course is saved', () => {
  assert.match(read('src/services/educationService.ts'), /m\.marking \? \{ marking: m\.marking \}/);
  assert.equal(orderedModules({ modules: [{ id: 'm', title: 'M', year: 'Year 1', semester: 'Semester 1', marking: 'training' }] } as never)[0].marking, 'training');
});

test('no learner screen asks for questions with their answers', () => {
  for (const f of ['src/components/education/FinalPanel.tsx', 'src/components/education/FinalExam.tsx', 'src/pages/LearnerDashboardPage.tsx']) assert.doesNotMatch(read(f), /finalsService\.(questions|paper|papers)\(/, f);
});

test('examination years', () => {
  const m = { inUse: 2027, years: [{ year: 2027, a: 40, b: 8, waiting: 0 }, { year: 2026, a: 12, b: 1, waiting: 3 }] };
  assert.deepEqual(examYears(m, 2028), [2029, 2028, 2027, 2026]);
  assert.deepEqual(examYears(undefined, 2027), [2028, 2027]);
  assert.equal(isFullYear(countOfYear(m, 2027)), true);
  assert.equal(isFullYear(countOfYear(m, 2026)), false);
  assert.deepEqual(countOfYear(m, 2030), { a: 0, b: 0, waiting: 0 });
  assert.equal(thisExamYear(new Date('2026-12-31T21:30:00Z')), 2027, 'the year begins at midnight in Uganda');
});
