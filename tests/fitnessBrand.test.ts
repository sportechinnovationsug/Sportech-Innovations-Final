/// <reference types="node" />
// Sportech Fitness, piece F1: name, logo and slogan. Nothing is public yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_BRANDING, SITE_BRANDING_KEYS, isValidBrandingKey, normalizeBrandingEntry } from '../src/utils/branding';

const read = (p: string) => fs.readFileSync(p, 'utf8');

test('Fitness has a brand like the other services', () => {
  assert.ok(isValidBrandingKey('sportech-fitness'));
  const brand = normalizeBrandingEntry('sportech-fitness', { slogan: 'New slogan' });
  assert.equal(brand.mainTitle, 'SPORTECH');
  assert.equal(brand.serviceText, 'FITNESS');
  assert.equal(brand.slogan, 'New slogan');
  assert.equal(brand.logoUrl, '/assets/sportech_fitness_logo.svg');
});

test('every brand has a logo file, and the names match the ones the server accepts', () => {
  for (const key of SITE_BRANDING_KEYS) assert.ok(fs.existsSync(`public${DEFAULT_BRANDING[key].logoUrl}`), key);
  const rule = read('supabase/migrations/20261227000043_fitness_brand.sql').match(/check \(id in \(([\s\S]*?)\)\)/)![1];
  assert.deepEqual([...rule.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort(), [...SITE_BRANDING_KEYS].sort());
});

test('the logo is a plain picture without scripts or outside links', () => {
  const svg = read('public/assets/sportech_fitness_logo.svg');
  assert.match(svg, /FITNESS/);
  assert.doesNotMatch(svg, /<script|href=|on\w+=|PODCAST|pod[A-Z]/);
});

test('until it opens, Fitness is offered only to the super admin and never to visitors', () => {
  assert.match(read('src/components/admin/LogosSlogansAdminTab.tsx'), /isSuperAdmin \? \[\{ id: 'sportech-fitness'/);
  assert.match(read('src/components/modals/BrandEditorModal.tsx'), /targetId === 'sportech-fitness'\) return false/);
  for (const f of ['src/App.tsx', 'src/components/TopNavbar.tsx', 'src/components/AuthModal.tsx', 'src/pages/SportechInnovationsPage.tsx', 'src/pages/SportechShopPage.tsx', 'src/pages/SportechTalksPage.tsx', 'public/sitemap.xml']) {
    assert.doesNotMatch(read(f), /sportech-fitness|Sportech Fitness/, f);
  }
});
