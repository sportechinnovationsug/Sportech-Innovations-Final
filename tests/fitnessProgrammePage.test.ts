/// <reference types="node" />
// Sportech Fitness, piece F8: the page of one programme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { programmeEquipment, programmeInAddress, toProgrammePage } from '../src/services/fitness/fitnessListService';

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

test('only a real programme id in the address is used', () => {
  const id = '0b1c2d3e-0000-4000-8000-00000000000a';
  assert.equal(programmeInAddress(`?section=sportech-fitness&programme=${id}`), id);
  for (const wrong of ['', '?programme=', '?programme=1', `?programme=${id}'--`]) assert.equal(programmeInAddress(wrong), null, wrong);
});

test('leaving Fitness also takes the programme out of the address', () => {
  assert.equal(fs.readFileSync('src/App.tsx', 'utf8').match(/searchParams\.delete\('programme'\)/g)?.length, 2);
});
