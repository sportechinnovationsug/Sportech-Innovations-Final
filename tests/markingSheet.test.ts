import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROJECT_MARKING, TRAINING_MARKING, markingLines, markingProblem, markingTotal } from '../src/utils/moduleProjects';
import type { ProjectMarkingSheet } from '../src/types';

const sheet = (marks: (number | undefined)[], late = false): ProjectMarkingSheet => ({ late, lines: Object.fromEntries(PROJECT_MARKING.map((l, i) => [l.key, { marks: marks[i] }])) });

test('the app and the database have the same lines', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261231000077_final_assessment.sql', import.meta.url), 'utf8');
  for (const [kind, lines] of [['project', PROJECT_MARKING], ['training', TRAINING_MARKING]] as const) {
    assert.ok(sql.includes(`when '${kind}' then case p_key ${lines.map((l) => `when '${l.key}' then ${l.marks}`).join(' ')} end`), kind);
    assert.ok(sql.includes(`array[${lines.map((l) => `'${l.key}'`).join(', ')}]`), kind);
  }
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

test('industrial training has 100 marks of its own', () => {
  const training: ProjectMarkingSheet = { kind: 'training', lines: { supervisor: { marks: 35 }, logbook: { marks: 25 }, report: { marks: 14 }, talk: { marks: 8 } } };
  assert.equal(TRAINING_MARKING.reduce((n, l) => n + l.marks, 0), 100);
  assert.equal(markingTotal(training, 100), 82);
  assert.equal(markingTotal({ ...training, late: true }, 100), 72);
  assert.equal(markingProblem(training, 100, true), '');
  assert.match(markingProblem({ ...training, lines: { ...training.lines, talk: { marks: 11 } } }, 100, true), /Short talk/);
});
