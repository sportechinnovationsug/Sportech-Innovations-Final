/// <reference types="node" />
// Sportech Fitness, piece F13: the language a session is made in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NEW_EXERCISE, exerciseProblem, toColumns, type FitnessExercise } from '../src/services/fitness/fitnessExercisesService';
import { SESSION_LANGUAGES, languageText, toLanguage } from '../src/services/fitness/fitnessLanguages';
import { newItem, newProgramme, otherLanguages } from '../src/services/fitness/fitnessProgrammesService';

const ready = { ...NEW_EXERCISE, name: 'Squat', videoLink: 'https://youtu.be/dQw4w9WgXcQ', steps: ['Down'], safetyTips: ['Stop'], isShown: true };

test('a Luganda or Swahili video needs English captions before it is shown', () => {
  assert.equal(exerciseProblem(ready), '');
  for (const language of ['lg', 'sw'] as const) {
    assert.match(exerciseProblem({ ...ready, language }), /needs English captions/);
    assert.equal(exerciseProblem({ ...ready, language, isShown: false }), '');
    assert.equal(exerciseProblem({ ...ready, language, englishCaptions: true }), '');
  }
  assert.equal(toColumns({ ...ready, language: 'en', englishCaptions: true }).english_captions, false);
});

test('people read the language, and that there are captions', () => {
  assert.deepEqual([languageText('en'), languageText('lg'), languageText('sw')], ['English', 'Luganda, English captions', 'Swahili, English captions']);
  assert.deepEqual(['lg', 'sw', 'en', 'fr', null].map(toLanguage), ['lg', 'sw', 'en', 'en', 'en']);
});

test('a programme with videos in another language gives a hint', () => {
  const library = new Map([['a', { id: 'a', name: 'Squat', language: 'en' }], ['b', { id: 'b', name: 'Plank', language: 'lg' }]]) as unknown as Map<string, FitnessExercise>;
  const p = newProgramme();
  p.language = 'lg';
  p.plan[0].days[0].items = [newItem('a'), newItem('b'), newItem('a')];
  assert.equal(otherLanguages(p, library), 'This programme is in Luganda, but these videos are not: Squat (English).');
  p.plan[0].days[0].items = [newItem('b')];
  assert.equal(otherLanguages(p, library), '');
});

test('the app and the server know the same languages', () => {
  const sql = fs.readFileSync('supabase/migrations/20261228000053_fitness_languages.sql', 'utf8');
  for (const m of sql.matchAll(/check \(language in \(([^)]+)\)\)/g)) assert.deepEqual(m[1].match(/\w+/g), Object.keys(SESSION_LANGUAGES));
});
