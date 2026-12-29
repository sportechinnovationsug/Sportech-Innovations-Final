// Scroll styling of text: only a bonus, never in the way of reading or working.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync('src/index.css', 'utf8');

test('the text stands still without browser support and for people who want less motion', () => {
  const start = css.indexOf('@supports (animation-timeline: view())');
  assert.ok(start > 0);
  assert.match(css.slice(start, start + 200), /@media screen and \(prefers-reduced-motion: no-preference\) and \(forced-colors: none\)/);
  assert.ok(!css.slice(0, start).includes('scroll-ink linear'));
});

test('no text is ever hidden: ink stays at 55% or more, and nothing fades out', () => {
  assert.match(css, /color-mix\(in srgb, currentColor 55%, transparent\)/);
  for (const name of ['scroll-ink', 'scroll-catch-up', 'hero-leave']) {
    const at = css.indexOf(`@keyframes ${name}`);
    assert.ok(at > 0, name);
    assert.doesNotMatch(css.slice(at, at + 160).split('\n}\n')[0], /opacity|display|visibility/, name);
  }
});

test('windows, forms, footers and working pages are left alone', () => {
  assert.match(css, /\[role="dialog"\] \*, form \*, footer \*/);
  assert.match(fs.readFileSync('src/App.tsx', 'utf8'), /WORKING_VIEWS = new Set\(\['admin', 'learner-dashboard', 'my-account', 'verify-certificate'\]\)/);
});
