/// <reference types="node" />
// Sportech Fitness, piece F10: the rules of the training screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PlanDay } from '../src/services/fitness/fitnessProgrammesService';
import {
  canContinue, clock, doSet, finishNow, moreRest, pause, resume, secondsLeft, skipExercise, skipRest, startTraining, tick, totalSets,
} from '../src/services/fitness/trainingSession';

const day: PlanDay = {
  id: 'day-1', title: '', rest: false,
  items: [
    { id: 'i1', exercise: 'squat', sets: 2, kind: 'reps', amount: 10, pause: 60 },
    { id: 'i2', exercise: 'plank', sets: 2, kind: 'seconds', amount: 30, pause: 20 },
    { id: 'i3', exercise: 'jump', sets: 1, kind: 'reps', amount: 5, pause: 0 },
  ],
};
const items = day.items;
const T = 1_000_000;
const start = () => startTraining('p', day, T, 'id');
const at = (s: { item: number; set: number; phase: string; setsDone: number }) => `${s.item}/${s.set} ${s.phase} ${s.setsDone}`;

test('a whole training: sets, rests, get ready, countdown, end', () => {
  let s = start();
  assert.equal(at(s), '0/1 ready 0');
  s = doSet(s, items, T + 20_000);
  assert.equal(at(s), '0/2 rest 1');
  assert.equal(secondsLeft(s, T + 30_000), 50);
  s = tick(s, items, T + 79_999);
  assert.equal(s.phase, 'rest');
  s = tick(s, items, T + 80_000);
  assert.equal(at(s), '0/2 ready 1');
  s = skipRest(doSet(s, items, T + 100_000), T + 110_000);
  assert.equal(at(s), '1/1 ready 2');
  s = doSet(s, items, T + 120_000);
  assert.equal(s.phase, 'prep');
  s = tick(s, items, T + 125_000);
  assert.deepEqual([s.phase, secondsLeft(s, T + 125_000)], ['work', 30]);
  s = tick(s, items, T + 155_000);
  assert.equal(at(s), '1/2 rest 3');
  s = tick(s, items, T + 175_000);
  s = tick(tick(doSet(s, items, T + 180_000), items, T + 185_000), items, T + 235_000);
  assert.equal(at(s), '2/1 ready 4');
  s = doSet(s, items, T + 240_000);
  assert.equal(at(s), '2/1 finished 5');
  assert.equal(Math.round(s.seconds), 240);
  assert.equal(totalSets(items), 5);
});

test('a locked phone: timers end on time, and only the running set counts', () => {
  let s = skipExercise(start(), items, T);
  s = tick(doSet(s, items, T), items, T + 10 * 60_000);
  assert.equal(at(s), '1/2 ready 1');
  assert.equal(Math.round(s.seconds), 600);
  // An hour away is not training time.
  assert.equal(Math.round(doSet(s, items, T + 70 * 60_000).seconds), 600);
});

test('pause stops the timer and the time; more rest works also while paused', () => {
  let s = doSet(start(), items, T);
  s = pause(s, T + 10_000);
  assert.equal(secondsLeft(s, T + 500_000), 50);
  assert.equal(tick(s, items, T + 500_000).phase, 'rest');
  s = moreRest(s, 15);
  s = resume(s, T + 500_000);
  assert.equal(secondsLeft(s, T + 500_000), 65);
  assert.equal(Math.round(s.seconds), 10);
  assert.equal(secondsLeft(moreRest(s, 15), T + 500_000), 80);
});

test('skipping and stopping never count sets that were not done', () => {
  const s = skipExercise(skipExercise(skipExercise(start(), items, T), items, T), items, T);
  assert.deepEqual([s.phase, s.setsDone], ['finished', 0]);
  assert.deepEqual([finishNow(doSet(start(), items, T), T).phase, finishNow(doSet(start(), items, T), T).setsDone], ['finished', 1]);
  assert.equal(at(doSet(doSet(start(), items, T), items, T)), '0/2 rest 1', 'pressing twice counts once');
});

test('a training can be continued only in the same, unchanged day', () => {
  const s = start();
  assert.equal(canContinue(s, 'p', day), true);
  assert.equal(canContinue(s, 'other', day), false);
  assert.equal(canContinue(null, 'p', day), false);
  assert.equal(canContinue(s, 'p', { ...day, items: items.slice(1) }), false);
  assert.equal(canContinue(s, 'p', { ...day, title: 'New name' }), true);
  assert.deepEqual([clock(0), clock(65), clock(600)], ['0:00', '1:05', '10:00']);
});
