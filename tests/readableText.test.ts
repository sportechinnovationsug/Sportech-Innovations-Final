import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(tsx|ts)$/.test(e.name) ? [join(dir, e.name)] : []));

test('no title or word is cut off: text wraps, and a long text gets "Read more" (owner, 31 Dec 2026)', () => {
  const cut: string[] = [];
  for (const file of files('src')) {
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      // A web address in a box to copy may run out of its box.
      if (/\b(truncate|text-ellipsis|line-clamp-\d)\b/.test(line) && !/bg-transparent text-xs font-mono/.test(line)) cut.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(cut, [], 'use wrap-break-word for a title and <ReadMore> for a long text');
  assert.doesNotMatch(readFileSync('src/index.css', 'utf8'), /line-clamp:\s*\d/, 'headings are never limited to a number of lines');
});

test('card rows flow slowly in both directions and wait while somebody uses them (owner, 2 Jan 2027)', () => {
  const row = readFileSync('src/components/common/cardRow.tsx', 'utf8');
  assert.match(row, /snap-mandatory/);
  assert.match(row, /prefers-reduced-motion/);
  assert.match(row, /requestAnimationFrame\(flow\)/);
  const speed = Number(row.match(/FLOW_SPEED = (\d+)/)?.[1]);
  assert.ok(speed >= 15 && speed <= 30, 'slow enough to read');
  assert.match(readFileSync('src/components/courses/CourseCategoriesCarousel.tsx', 'utf8'), /reverse: true/, 'the categories flow from left to right');
  for (const f of ['courses/CourseHorizontalCarousel', 'courses/CourseCategoriesCarousel', 'innovations/ServiceHighlightCarousel', 'shop/ShopDealsSection']) {
    const code = readFileSync(`src/components/${f}.tsx`, 'utf8');
    assert.match(code, /cardRowCard/, f);
    assert.doesNotMatch(code, /requestAnimationFrame/, `${f} uses the shared row`);
  }
});
