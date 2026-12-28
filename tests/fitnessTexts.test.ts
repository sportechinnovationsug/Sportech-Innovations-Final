/// <reference types="node" />
// Sportech Fitness, piece F13a: Luganda and Swahili.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EXERCISE_EQUIPMENT, EXERCISE_LEVELS } from '../src/services/fitness/fitnessExercisesService';
import { HEALTH_QUESTIONS } from '../src/services/fitness/fitnessHealthService';
import { PROGRAMME_AUDIENCES, PROGRAMME_GOALS } from '../src/services/fitness/fitnessProgrammesService';
import { SAFETY_CHECKED, SAFETY_TEXTS, SCREEN_TEXTS, isKnown, sayEnglish, sayIn } from '../src/services/fitness/fitnessTexts';
import { changeText, resultProblem, resultText } from '../src/services/fitness/testResults';

const marks = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort().join();

test('every text has both languages, once, with the same places to fill in', () => {
  const all = [...SCREEN_TEXTS, ...SAFETY_TEXTS];
  assert.equal(new Set(all.map((t) => t[0])).size, all.length);
  for (const [en, lg, sw] of all) {
    assert.ok(lg.trim() && sw.trim(), en);
    assert.equal(marks(lg), marks(en), en);
    assert.equal(marks(sw), marks(en), en);
  }
});

test('every text on the Fitness screens is in the list', () => {
  const files = [...fs.readdirSync('src/components/fitness').map((f) => `src/components/fitness/${f}`), 'src/pages/SportechFitnessPage.tsx'].filter((f) => f.endsWith('.tsx'));
  const missing: string[] = [];
  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    const found = [...code.matchAll(/<T k="([^"]+)"/g), ...code.matchAll(/\b(?:say|s|x|two)\('((?:[^'\\]|\\.)+)'/g)].map((m) => m[1]);
    // Choices such as k={done ? 'Finished' : 'Open'}.
    for (const m of code.matchAll(/<T k=\{([^}]*)\}/g)) found.push(...[...m[1].matchAll(/[?:|] '([^']+)'/g)].map((x) => x[1]));
    missing.push(...found.filter((t) => !isKnown(t)).map((t) => `${file}: ${t}`));
  }
  assert.deepEqual(missing, []);
});

test('levels, goals, groups, equipment, health questions and messages are in the list', () => {
  const lists = [EXERCISE_LEVELS, PROGRAMME_GOALS, PROGRAMME_AUDIENCES, EXERCISE_EQUIPMENT].flatMap((l) => Object.values(l) as string[]);
  const messages = (['times', 'hold', 'distance'] as const).flatMap((m) => [resultProblem(m, null), resultProblem(m, 99999)]);
  const errors = ['fitnessListService', 'fitnessTrainingService', 'fitnessHealthService'].flatMap((f) =>
    [...fs.readFileSync(`src/services/fitness/${f}.ts`, 'utf8').matchAll(/'([A-Z][^']+\.)'/g)].map((m) => m[1]));
  for (const text of [...lists, ...HEALTH_QUESTIONS, ...messages, ...errors]) if (text !== 'Your finished days could not be loaded.') assert.ok(isKnown(text), text);
});

test('health and safety texts stay English until they are checked', () => {
  for (const lang of ['lg', 'sw'] as const) {
    const say = sayIn(lang);
    if (!SAFETY_CHECKED[lang]) for (const [en] of SAFETY_TEXTS) assert.equal(say(en), en);
    assert.notEqual(say('Start training'), 'Start training');
    assert.equal(say('A text without a translation'), 'A text without a translation');
  }
});

test('numbers are filled in, also in results', () => {
  assert.equal(sayEnglish('Week {w}, day {d}', { w: 2, d: 3 }), 'Week 2, day 3');
  assert.equal(sayIn('sw')('Week {w}, day {d}', { w: 2, d: 3 }), 'Wiki 2, siku 3');
  assert.equal(resultText('times', 23, sayIn('lg')), 'Emirundi 23');
  assert.equal(changeText('race', 3.4, 3.7, sayIn('sw')), '0.3 s haraka zaidi ya mara iliyopita');
});
