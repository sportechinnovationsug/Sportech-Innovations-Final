/// <reference types="node" />
// Sportech Fitness, piece F11: my progress and my programmes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ProgrammeCard } from '../src/services/fitness/fitnessListService';
import { isComplete, longTime, progressOf, startedProgrammes, type FinishedTraining } from '../src/services/fitness/myFitness';

let n = 0;
const done = (when: Date, part: Partial<FinishedTraining> = {}): FinishedTraining => ({
  id: String((n += 1)), programmeId: 'p', programmeName: 'Old name', dayId: 'd1', week: 1, day: 1, setsDone: 3, setsTotal: 3, seconds: 600, finishedAt: when.toISOString(), ...part,
});
const card = (id: string, trainingDays: number) => ({ id, name: `Name ${id}`, trainingDays }) as ProgrammeCard;
// Wednesday 30 December 2026, 12:00 on the phone.
const now = new Date(2026, 11, 30, 12);
const daysAgo = (d: number, hour = 12) => new Date(2026, 11, 30 - d, hour);

test('trainings this week count from Monday, and weeks in a row may include the unfinished week', () => {
  assert.deepEqual(progressOf([], now), { thisWeek: 0, total: 0, seconds: 0, inARow: 0 });
  // Monday 00:30 is this week, Sunday 23:30 is last week.
  assert.equal(progressOf([done(new Date(2026, 11, 28, 0, 30)), done(new Date(2026, 11, 27, 23, 30))], now).thisWeek, 1);
  assert.equal(progressOf([done(daysAgo(0)), done(daysAgo(7)), done(daysAgo(14))], now).inARow, 3);
  assert.equal(progressOf([done(daysAgo(7)), done(daysAgo(14))], now).inARow, 2, 'nothing yet this week');
  assert.equal(progressOf([done(daysAgo(0)), done(daysAgo(14))], now).inARow, 1, 'a missed week starts again');
  assert.equal(progressOf([done(daysAgo(14))], now).inARow, 0);
  // Over New Year.
  assert.equal(progressOf([done(new Date(2027, 0, 5)), done(new Date(2026, 11, 29))], new Date(2027, 0, 6)).inARow, 2);
});

test('programmes: last one first, every day once, never more than complete', () => {
  const all = [done(daysAgo(0), { programmeId: 'b' }), done(daysAgo(1)), done(daysAgo(2), { dayId: 'd2' }), done(daysAgo(3)), done(daysAgo(4), { programmeId: null, programmeName: 'Gone' })];
  const [b, p, gone] = startedProgrammes(all, [card('p', 2), card('b', 4)]);
  assert.deepEqual([b.name, b.daysDone, isComplete(b)], ['Name b', 1, false]);
  assert.deepEqual([p.name, p.daysDone, isComplete(p)], ['Name p', 2, true]);
  assert.deepEqual([gone.name, gone.card, gone.daysDone, isComplete(gone)], ['Gone', null, 1, false]);
  assert.equal(startedProgrammes(all, [card('p', 1)])[1].daysDone, 1);
  assert.equal(startedProgrammes(all, [])[1].name, 'Old name');
});

test('times are easy to read', () => {
  assert.deepEqual([longTime(0), longTime(1500), longTime(3600), longTime(5400), longTime(3599)], ['0 min', '25 min', '1 h', '1 h 30 min', '1 h']);
});
