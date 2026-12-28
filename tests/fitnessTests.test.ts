/// <reference types="node" />
// Sportech Fitness, piece F12: fitness tests and what the results mean.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NEW_TEST, testProblem, testToColumns, testToInput, type FitnessTest } from '../src/services/fitness/fitnessTestsService';
import { changeText, linePoints, numberOf, resultProblem, resultText, testProgress, timeOf, type TestMeasure, type TestResult } from '../src/services/fitness/testResults';

let n = 0;
const r = (value: number, measure: TestMeasure = 'times', testId: string | null = 'a', testName = 'Push-ups'): TestResult => ({ id: String((n += 1)), testId, testName, measure, value, doneAt: '2026-12-28T07:00:00Z' });

test('typed results are read with a point or a comma, and nothing else', () => {
  assert.deepEqual(['23', ' 2,15 ', '2.1', '0'].map(numberOf), [23, 2.15, 2.1, 0]);
  for (const wrong of ['', '-3', '1e3', '2.155', 'abc', '1 2', '123456', '.5']) assert.equal(numberOf(wrong), null, wrong);
  assert.deepEqual([timeOf('', '45'), timeOf('1', ''), timeOf('1', '5,5'), timeOf('', '75')], [45, 60, 65.5, 75]);
  for (const [m, s] of [['', ''], ['1.5', '0'], ['1', '60'], ['x', '5'], ['1', 'x']]) assert.equal(timeOf(m, s), null, `${m}:${s}`);
});

test('impossible results are refused, but zero push-ups is a result', () => {
  assert.equal(resultProblem('times', 0), '');
  for (const [m, v] of [['times', 2.5], ['times', 2001], ['hold', 0], ['race', 30000], ['distance', 0], ['times', null], ['hold', null], ['distance', null]] as const) assert.notEqual(resultProblem(m, v), '', `${m} ${v}`);
});

test('results and changes are written in plain words', () => {
  assert.deepEqual([resultText('times', 1), resultText('times', 23), resultText('hold', 45.5), resultText('hold', 60), resultText('race', 65.25), resultText('distance', 2.15), resultText('race', 59.999)], ['1 time', '23 times', '45.5 s', '1 min', '1 min 5.25 s', '2.15 m', '1 min']);
  assert.equal(changeText('times', 23, 19), '4 more than last time');
  assert.equal(changeText('race', 3.4, 3.7), '0.3 s faster than last time');
  assert.equal(changeText('hold', 40, 45), '5 s shorter than last time');
  assert.equal(changeText('distance', 2.25, 2.15), '0.1 m further than last time');
  assert.equal(changeText('distance', 2, 2), 'The same as last time');
});

test('first, best and latest are found for each test; in a race the shortest time is best', () => {
  const [race, push, gone] = testProgress([r(3.6, 'race', 'b', 'Sprint'), r(20), r(3.4, 'race', 'b', 'Sprint'), r(25), r(3.9, 'race', 'b', 'Sprint'), r(10), r(5, 'hold', null, 'Old')]);
  assert.deepEqual([race.first.value, race.best.value, race.latest.value], [3.9, 3.4, 3.6]);
  assert.deepEqual([push.first.value, push.best.value, push.latest.value], [10, 25, 20]);
  assert.deepEqual([gone.testId, gone.name, gone.results.length], [null, 'Old', 1]);
  assert.deepEqual(testProgress([]), []);
});

test('the line goes from old to new, and up is better, also for a race', () => {
  assert.deepEqual(linePoints([r(30), r(20), r(10)]).map((p) => [p.x, p.y]), [[0, 0], [0.5, 0.5], [1, 1]]);
  assert.deepEqual(linePoints([r(3, 'race'), r(4, 'race')]).map((p) => p.y), [0, 1]);
  assert.deepEqual(linePoints([r(5), r(5)]).map((p) => p.y), [0.5, 0.5]);
  assert.equal(linePoints(Array.from({ length: 30 }, (_, i) => r(i))).length, 12);
});

test('a test needs a video, a step and a safety tip before it is shown; a race has no time limit', () => {
  const draft = { ...NEW_TEST, name: 'Plank' };
  assert.equal(testProblem(draft), '');
  assert.match(testProblem({ ...draft, isShown: true }), /a video and a step and a safety tip/);
  assert.match(testProblem({ ...draft, timeLimit: '2' }), /between 5 and 3600/);
  assert.match(testProblem({ ...draft, videoLink: 'https://example.com' }), /not a YouTube/);
  assert.equal(testToColumns({ ...draft, measure: 'race', timeLimit: '60' }).time_limit, null);
  assert.equal(testToColumns({ ...draft, timeLimit: '' }).time_limit, null);
  const kept: FitnessTest = { id: 'x', name: 'Run', youtubeId: 'dQw4w9WgXcQ', steps: ['Run'], safetyTips: ['Stop'], measure: 'distance', timeLimit: 720, equipment: 'field', equipmentNote: 'Track', language: 'lg', englishCaptions: true, isShown: true };
  assert.deepEqual(testToColumns(testToInput(kept)), { name: 'Run', youtube_id: 'dQw4w9WgXcQ', steps: ['Run'], safety_tips: ['Stop'], measure: 'distance', time_limit: 720, equipment: 'field', equipment_note: 'Track', language: 'lg', english_captions: true, is_shown: true });
});
