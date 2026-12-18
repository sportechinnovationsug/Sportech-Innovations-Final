import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const CAROUSEL_PATH = path.resolve(
  process.cwd(),
  'src/components/innovations/ServiceHighlightCarousel.tsx'
);
const INNOVATIONS_PAGE_PATH = path.resolve(
  process.cwd(),
  'src/pages/SportechInnovationsPage.tsx'
);

test('ServiceHighlightCarousel implements sliding stepped coverflow deck layout matching Sportech Shop', () => {
  const source = fs.readFileSync(CAROUSEL_PATH, 'utf8');

  // Supports opt-in layoutMode defaulting to marquee so Education & Shop carousels remain untouched
  assert.match(source, /layoutMode\?: 'marquee' \| 'deck'/);
  assert.match(source, /layoutMode = 'marquee'/);

  // Uses stable keys and GPU transforms so side cards physically slide to center on click
  assert.match(source, /key=\{card\.id\}/);
  assert.match(
    source,
    /translate3d\(calc\(-50% \+ \$\{xShiftExpr\}\), -50%, 0\) scale\(\$\{scale\}\)/
  );
  assert.match(source, /if \(isCenter\) \{\s*triggerCard\(\);\s*\} else \{\s*setActiveDeckIndex\(itemIndex\);\s*\}/);

  // Includes responsive mobile sliding track and dark contrast gradient scrim
  assert.match(source, /translate3d\(-\$\{safeCenter \* 100\}%, 0, 0\)/);
  assert.match(source, /from-slate-950\/95 via-slate-950\/48 to-slate-950\/10/);
});

test('SportechInnovationsPage renders the Sportech Podcast section in deck format on the landing page', () => {
  const source = fs.readFileSync(INNOVATIONS_PAGE_PATH, 'utf8');

  assert.match(source, /id="innovations-services"/);
  assert.match(source, /const isPodcastGroup =/);
  assert.match(source, /group\.ctaAction === 'enter_podcast'/);
  assert.match(source, /layoutMode=\{isPodcastGroup \? 'deck' : 'marquee'\}/);
});
