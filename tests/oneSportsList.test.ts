// "Our Sports Offer" is the one list of sports for every service (owner's wish, 30 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { podcastSportOptions } from '../src/utils/talkHelpers';
import { shopSports } from '../src/utils/shopSports';

const read = (f: string) => fs.readFileSync(f, 'utf8');
const ours = ['Football', 'Athletics', 'Netball', 'Boxing', 'Tennis', 'Chess'].map((name) => ({ id: name.toLowerCase(), name }));

test('the Podcast lists our sports first, then its other topics, each once', () => {
  const list = podcastSportOptions(ours);
  assert.deepEqual(list.slice(0, 6), ours.map((s) => s.name));
  assert.equal(list.filter((n) => n === 'Tennis').length, 1);
  assert.equal(list.at(-1), 'Multi-Sport / General');
});

test('the Shop keeps its own groups and adds every sport that has none', () => {
  const ids = shopSports(ours).map((s) => s.id);
  assert.deepEqual(ids, ['football', 'running', 'basketball', 'gym', 'combat', 'rugby', 'tennis', 'cycling', 'netball', 'chess', 'other']);
  assert.equal(shopSports([]).length, 9);
});

test('no screen keeps a sports list of its own', () => {
  assert.doesNotMatch(read('src/components/Footer.tsx'), /name: 'Football'/);
  assert.match(read('src/App.tsx'), /<Footer\s+sports=\{sports\}/);
  assert.doesNotMatch(read('src/components/shop/ShopContactUsView.tsx'), /<option value="Football">/);
  const service = read('src/services/educationService.ts');
  assert.equal(service.match(/^ {6}sportsChanged\(\);$/gm)?.length, 3);
});
