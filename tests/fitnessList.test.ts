/// <reference types="node" />
// Sportech Fitness, piece F7: the list of programmes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { priceText, NO_CARD_FILTER, filterCards, isFiltering, type ProgrammeCard } from '../src/services/fitness/fitnessListService';

const card = (name: string, part: Partial<ProgrammeCard> = {}): ProgrammeCard => ({
  id: name, name, summary: '', picture: null, youtubeId: null, level: 'beginner', goal: 'general', audience: 'everyone', equipment: 'none', weeks: 4, trainingDays: 12, language: 'en', priceUgx: 0, mine: false, ...part,
});
const all = [
  card('Home start', { summary: 'Easy training at home.' }),
  card('Strong legs', { goal: 'strength', equipment: 'simple', audience: 'athletes' }),
  card('Match speed', { goal: 'speed', level: 'advanced', equipment: 'field', audience: 'teams', language: 'lg' }),
];
const names = (part: object) => filterCards(all, { ...NO_CARD_FILTER, ...part }).map((p) => p.name);

test('search looks at the name and the text, in any order of words', () => {
  assert.deepEqual(names({}), ['Home start', 'Strong legs', 'Match speed']);
  assert.deepEqual(names({ search: ' HOME easy ' }), ['Home start']);
  assert.deepEqual(names({ search: 'nothing' }), []);
  assert.equal(isFiltering(NO_CARD_FILTER), false);
  assert.equal(isFiltering({ ...NO_CARD_FILTER, search: ' ' }), false);
  assert.equal(isFiltering({ ...NO_CARD_FILTER, goal: 'speed' }), true);
});

test('people choose the language of the session', () => {
  assert.deepEqual(names({ language: 'lg' }), ['Match speed']);
  assert.deepEqual(names({ language: 'sw' }), []);
  assert.deepEqual(names({ language: 'en', goal: 'strength' }), ['Strong legs']);
});

test('filters are kind: what needs less equipment, or is for everyone, also fits', () => {
  assert.deepEqual(names({ equipment: 'none' }), ['Home start']);
  assert.deepEqual(names({ equipment: 'simple' }), ['Home start', 'Strong legs']);
  assert.deepEqual(names({ equipment: 'field' }), ['Home start', 'Strong legs', 'Match speed']);
  assert.deepEqual(names({ audience: 'teams' }), ['Home start', 'Match speed']);
  assert.deepEqual(names({ level: 'advanced', goal: 'speed' }), ['Match speed']);
});

test('until Fitness opens, the list is empty for everyone but its administrators', () => {
  const sql = fs.readFileSync('supabase/migrations/20261228000048_fitness_programme_list.sql', 'utf8');
  assert.match(sql, /can_see_fitness\(\)[\s\S]{0,120}select private\.is_fitness_admin\(\)/);
  assert.match(sql, /where p\.is_shown and p\.status = 'approved' and \(select private\.can_see_fitness\(\)\)/);
});

test('a card says what the programme costs', () => {
  assert.equal(priceText({ priceUgx: 0, mine: false }), 'Free');
  assert.match(priceText({ priceUgx: 20000, mine: false }), /20,000/);
  assert.equal(priceText({ priceUgx: 20000, mine: true }), 'Yours');
});
