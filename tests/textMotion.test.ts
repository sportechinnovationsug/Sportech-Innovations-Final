// How text appears: once, smoothly, and never in the way of reading or working.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startTextMotion, TEXT_MS, TITLE_MS } from '../src/utils/textMotion';

const code = fs.readFileSync('src/utils/textMotion.ts', 'utf8');

test('it is short, plays once and leaves nothing behind', () => {
  assert.ok(TITLE_MS <= 800 && TEXT_MS <= TITLE_MS);
  assert.match(code, /fill: 'backwards'/);
  assert.doesNotMatch(code, /iterations|\.style\.|classList|setAttribute/);
});

test('an old browser simply shows the text', () => {
  const stop = startTextMotion({} as HTMLElement);
  assert.equal(typeof stop, 'function');
  stop();
});

test('reduced motion, windows, forms and working pages are left alone', () => {
  assert.match(code, /prefers-reduced-motion: reduce/);
  for (const part of ['[role="dialog"]', '[aria-live]', 'form', 'footer', 'nav']) assert.ok(code.includes(part), part);
  assert.match(fs.readFileSync('src/App.tsx', 'utf8'), /WORKING_VIEWS = new Set\(\['admin', 'learner-dashboard', 'my-account', 'verify-certificate'\]\)/);
});

test('nothing is tied to the scroll any more', () => {
  assert.doesNotMatch(fs.readFileSync('src/index.css', 'utf8'), /animation-timeline|scroll-ink/);
});
