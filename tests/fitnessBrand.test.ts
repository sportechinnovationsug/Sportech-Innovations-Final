/// <reference types="node" />
// Sportech Fitness, piece F1: name, logo and slogan. Own area in the admin; nothing is public yet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_BRANDING, SITE_BRANDING_KEYS, isValidBrandingKey, normalizeBrandingEntry } from '../src/utils/branding';
import { CORE_ADMIN_PLATFORM_IDS, hasPlatformAdminAccess } from '../src/utils/rbac';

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

test('Fitness has its own button and area in the admin, next to the other services', () => {
  assert.ok((CORE_ADMIN_PLATFORM_IDS as readonly string[]).includes('sportech-fitness'));
  const admin = read('src/pages/AdminPage.tsx');
  assert.match(admin, /id: 'sportech-fitness',\s*label: 'Sportech Fitness'/);
  assert.match(admin, /effectiveAdminPlatform === 'sportech-fitness' && activeTab === 'fitness-admin' && \(\s*<FitnessAdminTab/);
  for (const f of ['src/components/AuthModal.tsx', 'src/components/admin/AdminAccountsTab.tsx']) {
    assert.match(read(f), /id: 'sportech-fitness',\s*label: 'Sportech Fitness'/, f);
  }
  // It does not sit under Education.
  assert.doesNotMatch(read('src/components/admin/LogosSlogansAdminTab.tsx'), /sportech-fitness/);
});

test('a Fitness administrator gets Fitness and no other service', () => {
  const ctx = { uid: 'u', role: 'admin', email: 'fit@example.com', emailVerified: true, adminTier: 'admin', status: 'active', assignedPlatforms: ['sportech-fitness'] } as never;
  assert.equal(hasPlatformAdminAccess(ctx, 'sportech-fitness'), true);
  for (const other of ['sportech-innovations', 'sportech-education', 'sportech-podcast', 'sportech-shop']) {
    assert.equal(hasPlatformAdminAccess(ctx, other), false, other);
  }
});

test('visitors see nothing of Fitness until it opens', () => {
  for (const f of ['src/pages/SportechShopPage.tsx', 'src/components/Navbar.tsx', 'public/sitemap.xml', 'public/robots.txt', 'index.html']) {
    assert.doesNotMatch(read(f), /sportech-fitness|Sportech Fitness/, f);
  }
  // Piece F17b: the doors are there, and each of them asks who may open Fitness. The opening changes only this line and the database.
  assert.match(read('src/hooks/useCanOpenFitness.ts'), /export const FITNESS_IS_OPEN: boolean = false;/);
  for (const f of ['src/pages/SportechInnovationsPage.tsx', 'src/pages/SportechTalksPage.tsx', 'src/pages/MyAccountPage.tsx', 'src/components/Footer.tsx', 'src/components/TopNavbar.tsx', 'src/components/shop/ShopFooter.tsx', 'src/components/shop/ShopTopHeader.tsx', 'src/components/innovations/MembershipPortalView.tsx', 'src/components/common/AccountMenuParts.tsx', 'src/components/common/NotificationBell.tsx']) {
    assert.match(read(f), /= useCanOpenFitness\(\)/, f);
  }
  assert.match(read('src/App.tsx'), /const openFitness = \(place: FitnessPlace\) => \{\s*if \(!canOpenFitness\) return;/);
  assert.match(read('src/App.tsx'), /targetPlatform === 'sportech-fitness' && canOpenFitness/);
});
