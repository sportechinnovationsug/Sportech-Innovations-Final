/// <reference types="node" />
// Sportech Fitness, piece F4: the exercise library.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  EXERCISE_BODY_PARTS, EXERCISE_EQUIPMENT, EXERCISE_LEVELS, EXERCISE_LIMITS, NEW_EXERCISE, NO_FILTER, exerciseProblem,
  filterExercises, toColumns, toInput, type FitnessExercise,
} from '../src/services/fitness/fitnessExercisesService';

const full = { ...NEW_EXERCISE, name: ' Squat ', videoLink: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5', steps: ['Down', ' ', 'Up '], safetyTips: ['Back straight'], isShown: true };

test('a new exercise needs only a name; a shown one also a video, a step and a safety tip', () => {
  assert.match(exerciseProblem(NEW_EXERCISE), /name/);
  assert.equal(exerciseProblem({ ...NEW_EXERCISE, name: 'Squat' }), '');
  assert.match(exerciseProblem({ ...NEW_EXERCISE, name: 'Squat', isShown: true }), /a video and a step and a safety tip/);
  assert.equal(exerciseProblem(full), '');
});

test('every usual YouTube link works, other links are refused', () => {
  for (const link of ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'https://youtube.com/shorts/dQw4w9WgXcQ', 'https://m.youtube.com/watch?v=dQw4w9WgXcQ']) {
    assert.equal(exerciseProblem({ ...full, videoLink: link }), '', link);
    assert.equal(toColumns({ ...full, videoLink: link }).youtube_id, 'dQw4w9WgXcQ', link);
  }
  for (const link of ['https://example.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'hello']) assert.match(exerciseProblem({ ...full, videoLink: link }), /not a YouTube/, link);
});

test('empty lines are left out when saving, and an opened exercise saves back the same', () => {
  const row = toColumns({ ...full, equipmentNote: 'ball' });
  assert.deepEqual([row.name, row.steps, row.equipment_note], ['Squat', ['Down', 'Up'], null]);
  const saved: FitnessExercise = { id: '1', name: 'Squat', youtubeId: 'dQw4w9WgXcQ', picture: null, steps: ['Down', 'Up'], safetyTips: [], level: 'beginner', bodyPart: 'legs', equipment: 'field', equipmentNote: 'ball', language: 'en', englishCaptions: false, isShown: false };
  assert.deepEqual(toColumns(toInput(saved)), { name: 'Squat', youtube_id: 'dQw4w9WgXcQ', picture: null, steps: ['Down', 'Up'], safety_tips: [], level: 'beginner', body_part: 'legs', equipment: 'field', equipment_note: 'ball', language: 'en', english_captions: false, is_shown: false });
  assert.deepEqual(filterExercises([saved], NO_FILTER), [saved]);
  assert.equal(filterExercises([saved], { ...NO_FILTER, search: 'squ', level: 'beginner', shown: 'hidden' }).length, 1);
  assert.equal(filterExercises([saved], { ...NO_FILTER, shown: 'shown' }).length, 0);
});

test('the choices and limits are the same in the app and in the data rules', () => {
  const sql = fs.readFileSync('supabase/migrations/20261227000045_fitness_exercises.sql', 'utf8');
  const list = (column: string) => [...sql.match(new RegExp(`check \\(${column} in \\(([^)]*)\\)`))![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(list('level'), Object.keys(EXERCISE_LEVELS));
  assert.deepEqual(list('body_part'), Object.keys(EXERCISE_BODY_PARTS));
  assert.deepEqual(list('equipment'), Object.keys(EXERCISE_EQUIPMENT));
  assert.ok(sql.includes(`short_texts(steps, ${EXERCISE_LIMITS.steps}, ${EXERCISE_LIMITS.line})`));
  assert.ok(sql.includes(`short_texts(safety_tips, ${EXERCISE_LIMITS.safetyTips}, ${EXERCISE_LIMITS.line})`));
  assert.ok(sql.includes(`char_length(picture) <= ${EXERCISE_LIMITS.picture}`));
});
