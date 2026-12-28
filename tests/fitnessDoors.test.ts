// Fitness piece F17b: joining, sharing and the general Help answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { firstStandaloneName, isStandalonePlatform, standalonePlatformName } from '../src/utils/standalonePlatforms';
import { buildFitnessSharePayload, getShareBrandTheme } from '../src/utils/shareHelpers';
import { HELP_ARTICLES, findArticle, readArticle } from '../src/help/helpContent';
import { faqGroups } from '../src/help/helpFaqs';
import { placeInAddress } from '../src/services/fitness/fitnessAddress';

test('Podcast, Shop and Fitness are joined without an academy; Education is not one of them', () => {
  for (const p of ['sportech-podcast', 'sportech-shop', 'sportech-fitness']) assert.ok(isStandalonePlatform(p), p);
  for (const p of ['sportech-education', 'code-academy', 'toString', '', undefined, null]) assert.equal(isStandalonePlatform(p), false, String(p));
  assert.equal(standalonePlatformName('sportech-fitness'), 'Sportech Fitness');
  assert.equal(standalonePlatformName('sportech-education'), '');
  assert.equal(firstStandaloneName(['sportech-education', 'sportech-shop', 'sportech-podcast']), 'Sportech Podcast', 'the same order as before');
  assert.equal(firstStandaloneName(['sportech-education']), '');
  assert.equal(firstStandaloneName(undefined), '');
  for (const f of ['src/context/AuthContext.tsx', 'src/components/AuthModal.tsx']) {
    assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /'sportech-podcast' (\|\||&&) \w+ [!=]== 'sportech-shop'/, `${f}: use isStandalonePlatform`);
  }
});

test('a shared programme opens that programme', () => {
  const id = 'bbbbbbbb-0000-4000-8000-000000000001';
  const p = buildFitnessSharePayload({ id, name: 'Strong legs', summary: 'Text', facts: '4 weeks' });
  assert.deepEqual(placeInAddress(new URL(p.url).search), { kind: 'programme', id });
  assert.equal(new URL(p.url).searchParams.get('section'), 'sportech-fitness');
  assert.match(p.defaultCaption, /Strong legs/);
  assert.equal(getShareBrandTheme(p).brandName, 'Sportech Fitness');
  assert.deepEqual(placeInAddress(new URL(buildFitnessSharePayload().url).search), { kind: 'home' });
});

test('the general answers name Fitness only for people who can open it', () => {
  const all = (show: boolean) => JSON.stringify([HELP_ARTICLES.filter((a) => a.topic !== 'fitness').map((a) => readArticle(a, show)), faqGroups(show).filter((g) => g.id !== 'fitness')]);
  assert.doesNotMatch(all(false), /fitness/i);
  assert.match(all(true), /It has four services/);
  assert.doesNotMatch(all(true), /three services/);
  for (const a of HELP_ARTICLES.map((x) => readArticle(x, true))) {
    assert.equal(JSON.stringify(a).split('**').length % 2, 1, a.id);
    for (const r of a.related || []) assert.ok(findArticle(r), `${a.id} -> ${r}`);
  }
});
