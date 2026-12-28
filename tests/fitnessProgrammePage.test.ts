/// <reference types="node" />
// Sportech Fitness, piece F8: the page of one programme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FITNESS_PARAMS, addressOf, placeInAddress } from '../src/services/fitness/fitnessAddress';
import { programmeEquipment, toProgrammePage } from '../src/services/fitness/fitnessListService';

const raw = {
  id: 'p', name: 'Fit', summary: 'Text', level: 'beginner', goal: 'general', audience: 'everyone', checked_by: 'Tom', full: false, open_day: 'd1', plan: [],
  exercises: {
    a: { name: 'Squat', equipment: 'none', equipment_note: null, youtube_id: 'dQw4w9WgXcQ', steps: ['Down'], safety_tips: ['Stop'] },
    b: { name: 'Rope', equipment: 'simple', equipment_note: 'Rope, 4 cones' },
    c: { name: 'Run', equipment: 'field', equipment_note: '4 Cones,  ball ' },
  },
};

test('a programme is read safely, also with locked exercises', () => {
  const page = toProgrammePage(raw)!;
  assert.deepEqual([page.exercises.b.youtubeId, page.exercises.b.steps, page.exercises.b.safetyTips], [null, [], []]);
  assert.deepEqual(page.needs, ['Rope', '4 cones', 'ball']);
  assert.equal(programmeEquipment(page), 'field');
  assert.equal(page.full, false);
  assert.equal(toProgrammePage(null), null);
});

test('every place in Fitness has its own address, and only a real id is used', () => {
  const id = '0b1c2d3e-0000-4000-8000-00000000000a';
  const base = 'https://example.com/?section=sportech-fitness';
  for (const place of [{ kind: 'home' }, { kind: 'my' }, { kind: 'tests' }, { kind: 'programme', id }, { kind: 'test', id }] as const) {
    assert.deepEqual(placeInAddress(new URL(addressOf(place, `${base}&programme=${id}&test=${id}&fitness=my`)).search), place);
  }
  assert.equal(addressOf({ kind: 'home' }, `${base}&fitness=my`), base);
  for (const wrong of ['', '?programme=', '?programme=1', `?programme=${id}'--`, '?fitness=other']) assert.deepEqual(placeInAddress(wrong), { kind: 'home' }, wrong);
});

test('leaving Fitness also takes its places out of the address', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  assert.equal(app.match(/FITNESS_PARAMS\.forEach\(\(p\) => url\.searchParams\.delete\(p\)\)/g)?.length, 2);
  assert.deepEqual([...FITNESS_PARAMS], ['programme', 'test', 'fitness']);
});
