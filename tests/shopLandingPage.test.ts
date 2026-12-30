import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_HOME_CONTENT } from '../src/services/shop/shopSiteContent';

const SHOP_LANDING_PATH = path.resolve(process.cwd(), 'src/components/shop/ShopHomeLandingView.tsx');
const SHOP_PAGE_PATH = path.resolve(process.cwd(), 'src/pages/SportechShopPage.tsx');

test('DEFAULT_HOME_CONTENT provides complete Sportech Shop landing defaults', () => {
  assert.equal(DEFAULT_HOME_CONTENT.hero.kicker, 'SPORTECH SHOP');
  assert.equal(DEFAULT_HOME_CONTENT.hero.title, 'Sportech Shop');
  assert.ok(DEFAULT_HOME_CONTENT.hero.subtitle.trim().length > 20);
  assert.ok(DEFAULT_HOME_CONTENT.disciplinesSection.disciplines.length >= 6);
  assert.equal(DEFAULT_HOME_CONTENT.whyChooseSection.pillars.length, 3);
  assert.ok(DEFAULT_HOME_CONTENT.supportCallout.title.trim().length > 10);
});

test('ShopHomeLandingView renders ecosystem-consistent PageHeroBanner and landing sections', () => {
  const source = fs.readFileSync(SHOP_LANDING_PATH, 'utf8');
  assert.match(source, /<PageHeroBanner/);
  assert.match(source, /<SportechShopLogo/);
  assert.match(source, /<ShopHeroSlider/);
  assert.match(source, /<ShopDealsSection/);
  assert.match(source, /<ShopProductCard/);
  assert.match(source, /referrerPolicy="no-referrer"/);
  assert.doesNotMatch(source, /hero_warm_white_1792918137515\.jpg/);
  assert.doesNotMatch(source, /https?:\/\/images\.unsplash\.com/i);
});

test('SportechShopPage keeps all screens and wires segment/screen landing callbacks', () => {
  const source = fs.readFileSync(SHOP_PAGE_PATH, 'utf8');
  for (const screen of [
    "activeScreen === 'home'",
    "activeScreen === 'dashboard'",
    "activeScreen === 'disciplines'",
    "activeScreen === 'catalog'",
    "activeScreen === 'schedule'",
    "activeScreen === 'about'",
    "activeScreen === 'contact'",
  ]) {
    assert.ok(source.includes(screen), `Expected screen branch ${screen} in SportechShopPage`);
  }
  // Help moved to the shared Help Centre (task 10.7a); tracking an order opens "My orders".
  assert.match(source, /if \(helpTab === 'track'\) setActiveScreen\('schedule'\);/);
  assert.match(source, /openHelp\(SHOP_HELP_PAGES/);
  assert.match(source, /onSelectSegment=/);
  assert.match(source, /onNavigateToScreen=/);
});

test('ShopHomeLandingView formats Equipment Ranges as 5-card sliding coverflow and Shop by Sport Discipline as LTR catalog carousel', () => {
  const source = fs.readFileSync(SHOP_LANDING_PATH, 'utf8');
  assert.match(source, /key=\{segment\.id\}/);
  assert.match(source, /translate3d\(calc\(-50% \+ \$\{xShiftExpr\}\), -50%, 0\) scale\(\$\{scale\}\)/);
  assert.match(source, /const showcaseRanges = SEGMENTS_LIST/);
  assert.match(source, /partner-marquee-viewport/);
  assert.match(source, /partner-marquee-track-ltr/);
  assert.match(source, /useShopSports\(\)/);
  assert.match(source, /Explore range/);
});

