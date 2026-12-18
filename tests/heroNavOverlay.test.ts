import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const readSrc = (relPath: string) =>
  fs.readFileSync(path.resolve(process.cwd(), relPath), 'utf8');

test('Standalone portals keep floating h-0 overflow-visible nav wrappers over hero images', () => {
  const innovations = readSrc('src/pages/SportechInnovationsPage.tsx');
  const talks = readSrc('src/pages/SportechTalksPage.tsx');

  // The Innovations home takes its floating wrapper from the shared top bar styles (task 3.3d)
  assert.match(innovations, /topBarWrapper\(true\)/);
  assert.match(innovations, /topBarInset\(true\)/);
  assert.match(
    readSrc('src/components/common/topBarStyles.ts'),
    /sticky top-0 z-50 \$\{overlayHero \? 'h-0 overflow-visible ' : ''\}w-full max-w-full pointer-events-none/
  );
  // Podcast takes its floating wrapper from the shared top bar styles (task 3.3c)
  assert.match(talks, /topBarWrapper\(true\)/);
  assert.match(talks, /topBarInset\(true\)/);
});

test('TopNavbar and ShopTopHeader support overlayHero h-0 overflow-visible floating mode', () => {
  const topNavbar = readSrc('src/components/TopNavbar.tsx');
  const shopHeader = readSrc('src/components/shop/ShopTopHeader.tsx');

  // TopNavbar takes the floating-mode classes from the shared top bar styles (task 3.3)
  const topBarStyles = readSrc('src/components/common/topBarStyles.ts');
  assert.match(topNavbar, /overlayHero\?: boolean/);
  assert.match(topNavbar, /topBarWrapper\(overlayHero\)/);
  assert.match(topNavbar, /topBarInset\(overlayHero\)/);
  assert.match(topBarStyles, /overlayHero \? 'h-0 overflow-visible ' : ''/);
  assert.match(topBarStyles, /overlayHero \? '' : ' pb-1\.5'/);

  assert.match(shopHeader, /overlayHero\?: boolean/);
  assert.match(shopHeader, /topBarWrapper\(overlayHero\)/);
  assert.match(shopHeader, /topBarInset\(overlayHero\)/);
});

test('App.tsx enables overlayHero on all Education starting-image views and floats the back control', () => {
  const appSource = readSrc('src/App.tsx');

  assert.match(appSource, /const isEducationHeroView =/);
  for (const viewKey of [
    "currentView === 'home'",
    "currentView === 'gateway'",
    "currentView === 'about'",
    "currentView === 'contact'",
    "currentView === 'referees-academy'",
    "currentView === 'platform-home'",
  ]) {
    assert.ok(
      appSource.includes(viewKey),
      `Expected hero view condition ${viewKey} in App.tsx`
    );
  }
  assert.match(appSource, /overlayHero=\{shouldOverlayEducationHero\}/);
  assert.match(
    appSource,
    /shouldOverlayEducationHero\s*\?\s*'absolute inset-x-0 top-\[62px\] sm:top-\[76px\] lg:top-\[82px\] 3xl:top-\[88px\] z-30 pointer-events-none'/
  );
});

test('SportechShopPage floats ShopTopHeader over the home hero image and places ShopTopBanner below hero', () => {
  const shopPage = readSrc('src/pages/SportechShopPage.tsx');
  const shopLanding = readSrc('src/components/shop/ShopHomeLandingView.tsx');

  assert.match(shopPage, /overlayHero=\{activeScreen === 'home'\}/);
  assert.match(shopPage, /activeScreen !== 'home' && \(\s*<ShopTopBanner/);
  assert.match(shopPage, /belowHeroSlot=\{\s*<ShopTopBanner/);
  assert.match(shopLanding, /belowHeroSlot\?: React\.ReactNode/);
  assert.match(shopLanding, /\{belowHeroSlot\}/);
});

test('PageHeroBanner section variant reserves top clearance beneath floating pill navbars', () => {
  const heroBanner = readSrc('src/components/common/PageHeroBanner.tsx');

  assert.match(heroBanner, /pt-28 pb-12 sm:pt-32 sm:pb-16 lg:pt-36 lg:pb-20/);
});
