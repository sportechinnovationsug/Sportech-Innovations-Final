/// <reference types="node" />
// Sportech Fitness, piece F14: under 18.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHILD_HEALTH_QUESTIONS, HEALTH_QUESTIONS, healthResult, noHealthAnswers } from '../src/services/fitness/fitnessHealthService';

const read = (f: string) => fs.readFileSync(f, 'utf8');

test('a parent gets the same questions, about the child', () => {
  assert.equal(CHILD_HEALTH_QUESTIONS.length, HEALTH_QUESTIONS.length);
  for (const [i, word] of ['heart', 'chest', 'dizzy', 'asthma', 'injury', 'pregnant', 'doctor'].entries()) {
    assert.ok(HEALTH_QUESTIONS[i].includes(word) && CHILD_HEALTH_QUESTIONS[i].includes(word), word);
    assert.match(CHILD_HEALTH_QUESTIONS[i], /your child/);
  }
  assert.equal(healthResult(noHealthAnswers()), 'unfinished');
});

test('no answer about a child leaves the phone', () => {
  const service = read('src/services/fitness/fitnessHealthService.ts');
  assert.match(service, /rpc\('finish_child_fitness_health', \{ p_id: id, p_version: HEALTH_VERSION \}\)/);
});

test('the child reads the names that the parent really sees', () => {
  const child = read('src/components/fitness/FitnessHealthDialog.tsx');
  for (const name of ['My children', 'Fitness health questions']) assert.ok(child.includes(`<strong>${name}</strong>`), name);
  assert.ok(read('src/components/common/MyChildrenPanel.tsx').includes('>My children</h2>'));
  assert.ok(read('src/components/fitness/ChildFitnessPart.tsx').includes("'Fitness health questions'"));
});
