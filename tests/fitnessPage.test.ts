/// <reference types="node" />
// Sportech Fitness, piece F2: the home page and its editor. Administrators only until it opens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_FITNESS_PAGE, FITNESS_LIMITS, FITNESS_MAX_OFFERS, normalizeFitnessPage } from '../src/services/fitness/fitnessPageService';

const read = (p: string) => fs.readFileSync(p, 'utf8');

test('the standard page is complete and fits its own limits', () => {
  assert.deepEqual(normalizeFitnessPage(undefined), DEFAULT_FITNESS_PAGE);
  assert.deepEqual(normalizeFitnessPage(DEFAULT_FITNESS_PAGE), DEFAULT_FITNESS_PAGE);
  assert.ok(fs.existsSync(`public${DEFAULT_FITNESS_PAGE.heroImageUrl}`));
});

test('own texts, an empty picture and an empty list of cards are kept', () => {
  const page = normalizeFitnessPage({ headline: 'Move', heroImageUrl: '', noticeText: '', offers: [] });
  assert.equal(page.headline, 'Move');
  assert.equal(page.heroImageUrl, '');
  assert.equal(page.noticeText, '');
  assert.deepEqual(page.offers, []);
});

test('wrong values are repaired', () => {
  const page = normalizeFitnessPage({
    headline: '   ',
    heroImageUrl: 'javascript:alert(1)',
    subtitle: 'x'.repeat(5000),
    offers: [null, { title: '' }, { title: 'Good', icon: 'nothing', text: 7 }, ...Array.from({ length: 20 }, (_, i) => ({ id: `o${i}`, title: `T${i}`, icon: 'live', text: '' }))],
  });
  assert.equal(page.headline, DEFAULT_FITNESS_PAGE.headline);
  assert.equal(page.heroImageUrl, DEFAULT_FITNESS_PAGE.heroImageUrl);
  assert.equal(page.subtitle.length, FITNESS_LIMITS.subtitle);
  assert.equal(page.offers.length, FITNESS_MAX_OFFERS);
  assert.deepEqual([page.offers[0].title, page.offers[0].icon, page.offers[0].text], ['Good', 'programme', '']);
});

test('only Fitness administrators can open the page; everyone else goes to the start page', () => {
  const app = read('src/App.tsx');
  assert.match(app, /canOpenFitness = useCanOpenFitness\(\)/);
  assert.match(read('src/hooks/useCanOpenFitness.ts'), /return hasPlatformAdminAccess\([\s\S]*'sportech-fitness'\s*\)/);
  assert.match(app, /currentView === 'sportech-fitness' && canOpenFitness && \(\s*<SportechFitnessPage/);
  assert.match(app, /currentView !== 'sportech-fitness' \|\| authLoading \|\| canOpenFitness\) return;/);
  const sql = read('supabase/migrations/20261227000044_fitness_page.sql');
  assert.match(sql, /using \(page_id <> 'fitness' or \(select private\.is_fitness_admin\(\)\)\)/);
});
