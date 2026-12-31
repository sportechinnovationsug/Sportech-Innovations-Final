import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROJECT_MARKING, markingLines, markingProblem, markingTotal } from '../src/utils/moduleProjects';
import type { ProjectMarkingSheet } from '../src/types';

const sheet = (marks: (number | undefined)[], late = false): ProjectMarkingSheet => ({ late, lines: Object.fromEntries(PROJECT_MARKING.map((l, i) => [l.key, { marks: marks[i] }])) });

test('the app and the database have the same lines', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261231000075_marking_sheet.sql', import.meta.url), 'utf8');
  assert.ok(sql.includes(`case p_key ${PROJECT_MARKING.map((l) => `when '${l.key}' then ${l.marks}`).join(' ')} end`));
  assert.ok(sql.includes(`array[${PROJECT_MARKING.map((l) => `'${l.key}'`).join(', ')}]`));
});

test('a sheet adds up, also for a late project and one of 100 marks', () => {
  assert.equal(markingTotal(sheet([2.5, 6, 3, 2, 1.5, 2]), 20), 17);
  assert.equal(markingTotal(sheet([2.5, 6, 3, 2, 1.5, 2], true), 20), 15);
  assert.equal(markingTotal(sheet([1, 0, 0, 0, 0, 0], true), 20), 0);
  assert.equal(markingTotal(sheet([15, 35, 20, 10, 10, 10], true), 100), 90);
  assert.deepEqual(markingLines(100).map((l) => l.marks), [15, 35, 20, 10, 10, 10]);
});

test('it says in plain words what is wrong', () => {
  assert.equal(markingProblem(sheet([3, 7, 4, 2, 2, 2]), 20, true), '');
  assert.match(markingProblem(sheet([3, undefined, 4, 2, 2, 2]), 20, true), /Skills of the module/);
  assert.equal(markingProblem(sheet([3, undefined, 4, 2, 2, 2]), 20, false), '', 'when changes are asked, lines may be empty');
  assert.match(markingProblem(sheet([3.5, 7, 4, 2, 2, 2]), 20, true), /0 to 3 marks/);
  assert.match(markingProblem(sheet([2.3, 7, 4, 2, 2, 2]), 20, true), /half marks/);
});

test('a marking guide never goes into the task that learners can read', () => {
  const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  for (const f of ['components/educator/ModuleProjectsWindow.tsx', 'components/educator/LearningMaterialModal.tsx']) assert.doesNotMatch(src(f), /^\s*(guide|markingGuide)[,:]/m, f);
  for (const f of ['pages/LearnerDashboardPage.tsx', 'components/education/ModuleProjectPanel.tsx', 'components/education/AssessmentHandInModal.tsx']) assert.doesNotMatch(src(f), /getMarkingGuides|MarkingGuide/, f);
});
