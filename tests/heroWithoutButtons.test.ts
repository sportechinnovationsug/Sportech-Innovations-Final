// Owner's wish (29 Dec 2026): no service buttons on the opening picture; the cards and the menu lead to the services.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('the opening picture has no buttons, and every service still has its card', () => {
  const page = fs.readFileSync('src/pages/SportechInnovationsPage.tsx', 'utf8');
  const hero = page.slice(page.indexOf('<HeroVisualCarousel'));
  assert.doesNotMatch(hero.slice(0, hero.indexOf('/>')), /actions=|<button/);
  for (const go of ['handleEnterEducationClean', 'handleEnterPodcastClean', 'handleEnterShopClean', 'handleEnterFitnessClean']) assert.match(page, new RegExp(`onOpen: ${go}`), go);
});
