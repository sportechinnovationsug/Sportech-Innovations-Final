// Fix N13 (final verification audit): a real sitemap for search engines.
// It names the public site address, so it must change with the domain (task 10.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PUBLIC_SITE_ORIGIN } from '../src/utils/siteOrigin';

const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

test('the sitemap lists the home page, the four services and the four academies', () => {
  assert.equal(locs.length, 9);
  assert.ok(locs.includes(`${PUBLIC_SITE_ORIGIN}/`));
  for (const s of ['sportech-education', 'sportech-podcast', 'sportech-shop', 'sportech-fitness']) {
    assert.ok(locs.includes(`${PUBLIC_SITE_ORIGIN}/?section=${s}`), s);
  }
  for (const a of ['code-academy', 'athlete-education', 'coach-education', 'referees-academy']) {
    assert.ok(locs.includes(`${PUBLIC_SITE_ORIGIN}/?section=sportech-education&service=${a}`), a);
  }
});

test('every sitemap address and the robots.txt Sitemap line use the public site address', () => {
  for (const loc of locs) assert.ok(loc.startsWith(PUBLIC_SITE_ORIGIN + '/'), loc);
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.doesNotMatch(sitemap.replace(/&amp;/g, ''), /&/, 'ampersands are escaped');
  assert.ok(robots.includes(`Sitemap: ${PUBLIC_SITE_ORIGIN}/sitemap.xml`));
  assert.match(robots, /Disallow: \/api\//);
});
