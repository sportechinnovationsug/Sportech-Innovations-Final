/// <reference types="node" />
// Sportech Fitness, piece F9: the health questions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HEALTH_QUESTIONS, HEALTH_VERSION, healthResult, noHealthAnswers } from '../src/services/fitness/fitnessHealthService';

const all = (value: boolean) => HEALTH_QUESTIONS.map(() => value as boolean | null);

test('every question must be answered, and one "yes" is enough to ask a doctor', () => {
  assert.equal(HEALTH_QUESTIONS.length, 7);
  assert.equal(healthResult(noHealthAnswers()), 'unfinished');
  assert.equal(healthResult([true, ...all(false).slice(2), null]), 'unfinished');
  assert.equal(healthResult(all(false).slice(1)), 'unfinished');
  assert.equal(healthResult(all(false)), 'ready');
  HEALTH_QUESTIONS.forEach((_, i) => assert.equal(healthResult(all(false).map((a, k) => (k === i ? true : a))), 'doctor'));
});

test('the answers never leave the window', () => {
  const service = fs.readFileSync('src/services/fitness/fitnessHealthService.ts', 'utf8');
  assert.match(service, /rpc\('finish_fitness_health', \{ p_version: HEALTH_VERSION \}\)/);
  const dialog = fs.readFileSync('src/components/fitness/FitnessHealthDialog.tsx', 'utf8');
  assert.match(dialog, /fitnessHealthService\.finish\(\)/);
  assert.doesNotMatch(dialog, /localStorage|sessionStorage|safeStorage|console\.|rpc\(/);
});

test('the app and the data rules have the same version of the questions', () => {
  const sql = fs.readFileSync('supabase/migrations/20261228000050_fitness_health_check.sql', 'utf8');
  assert.match(sql, new RegExp(`fitness_health_version\\(\\)[\\s\\S]{0,80}select ${HEALTH_VERSION};`));
});
