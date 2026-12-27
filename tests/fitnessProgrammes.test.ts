/// <reference types="node" />
// Sportech Fitness, piece F5: the programme builder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { FitnessExercise } from '../src/services/fitness/fitnessExercisesService';
import {
  PROGRAMME_AUDIENCES, PROGRAMME_GOALS, copyWeek, insertAfter, moveItem, newDay, newItem, newProgramme, newWeek,
  programmeProblem, programmeSize, type PlanWeek,
} from '../src/services/fitness/fitnessProgrammesService';

const exercise = (id: string, isShown = true) => [id, { id, name: `Move ${id}`, isShown } as FitnessExercise] as const;
const library = new Map([exercise('a'), exercise('b', false)]);
const ids = (plan: PlanWeek[]) => plan.flatMap((w) => [w.id, ...w.days.flatMap((d) => [d.id, ...d.items.map((i) => i.id)])]);
const ready = () => {
  const p = { ...newProgramme(), name: 'Start', summary: 'Four easy days.' };
  p.plan[0].days[0].items = [newItem('a')];
  return p;
};

test('an unfinished programme can be saved; one that is sent for checking must be complete', () => {
  assert.match(programmeProblem(newProgramme(), library, false), /name/);
  assert.equal(programmeProblem({ ...newProgramme(), name: 'Start' }, library, false), '');
  assert.equal(programmeProblem(ready(), library, true), '');
  assert.match(programmeProblem({ ...ready(), summary: ' ' }, library, true), /short text/);
  assert.match(programmeProblem({ ...ready(), plan: [newWeek()] }, library, true), /add exercises/);
  assert.match(programmeProblem({ ...ready(), plan: [...ready().plan, { id: 'w2', days: [] }] }, library, true), /Week 2 has no days/);
  assert.match(programmeProblem({ ...ready(), plan: [...ready().plan, newWeek()] }, library, true), /Week 2, day 1 has no exercises/);
  assert.equal(programmeProblem({ ...ready(), plan: [...ready().plan, { id: 'w2', days: [{ ...newDay(), rest: true }] }] }, library, true), '');
  const hidden = ready();
  hidden.plan[0].days[0].items.push(newItem('b'));
  assert.match(programmeProblem(hidden, library, true), /“Move b” is still hidden/);
});

test('wrong numbers and deleted exercises are named with week and day', () => {
  const wrong = (part: object, words: RegExp) => {
    const p = ready();
    Object.assign(p.plan[0].days[0].items[0], part);
    assert.match(programmeProblem(p, library, false), words);
  };
  wrong({ sets: 0 }, /Week 1, day 1, Move a: sets/);
  wrong({ sets: NaN }, /sets/);
  wrong({ amount: 201 }, /repetitions/);
  wrong({ kind: 'seconds', amount: 4 }, /seconds must be 5/);
  wrong({ pause: 2.5 }, /rest/);
  wrong({ exercise: 'gone' }, /no longer in the library/);
});

test('copies are the same but every week, day and line has its own id', () => {
  const p = ready();
  const plan = insertAfter(p.plan, 0, copyWeek(p.plan[0]));
  assert.equal(new Set(ids(plan)).size, ids(plan).length);
  assert.equal(plan[1].days[0].items[0].exercise, 'a');
  assert.deepEqual(programmeSize(plan), { weeks: 2, training: 2 });
  assert.deepEqual(moveItem([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.deepEqual(moveItem([1, 2, 3], 0, -1), [1, 2, 3]);
});

test('the choices are the same in the app and in the data rules', () => {
  const sql = fs.readFileSync('supabase/migrations/20261227000046_fitness_programmes.sql', 'utf8');
  const list = (column: string) => [...sql.match(new RegExp(`check \\(${column} in \\(([^)]*)\\)`))![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(list('goal'), Object.keys(PROGRAMME_GOALS));
  assert.deepEqual(list('audience'), Object.keys(PROGRAMME_AUDIENCES));
});

test('checking is done by the server: the app never writes the step itself', () => {
  const service = fs.readFileSync('src/services/fitness/fitnessProgrammesService.ts', 'utf8');
  const columns = service.slice(service.indexOf('const toColumns'), service.indexOf('type Row'));
  assert.doesNotMatch(columns, /status|checked|is_shown/);
  assert.match(service, /rpc\('fitness_send_for_check'/);
  assert.match(service, /rpc\('fitness_check_programme'/);
  const sql = fs.readFileSync('supabase/migrations/20261228000047_fitness_checking.sql', 'utf8');
  assert.match(sql, /revoke insert, update on public\.fitness_programmes from authenticated;/);
  assert.doesNotMatch(sql.match(/grant insert \(([\s\S]*?)to authenticated;/)![1], /status|check/);
});
