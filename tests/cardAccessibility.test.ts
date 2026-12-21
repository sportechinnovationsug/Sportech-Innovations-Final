/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Task 9.8d: cards and slides open through a real button named by their visible title,
// with no buttons nested inside a "button" card, and small controls have 24px tap areas.
const root = process.cwd();
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');

function listTsx(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listTsx(rel));
    else if (rel.endsWith('.tsx')) out.push(rel);
  }
  return out;
}

const CARDS = [
  'src/components/courses/AcademyCourseCard.tsx',
  'src/components/courses/CourseHorizontalCarousel.tsx',
  'src/pages/CoursesCataloguePage.tsx',
  'src/components/shop/ShopProductCard.tsx',
  'src/components/shop/ShopDealsSection.tsx',
  'src/pages/SportechTalksPage.tsx',
  'src/components/innovations/ServiceHighlightCarousel.tsx',
  'src/components/shop/ShopHomeLandingView.tsx',
];

describe('cards, carousels and tap targets (task 9.8d)', () => {
  it('has no fake role="button" cards in the public site', () => {
    const offenders = listTsx('src')
      .filter((f) => !f.includes(`${path.sep}admin${path.sep}`) && !f.endsWith('AdminPage.tsx'))
      .filter((f) => read(f).includes('role="button"'));
    assert.deepEqual(offenders, []);
  });

  it('opens each card or slide from a real button on its title', () => {
    for (const f of CARDS) {
      const s = read(f);
      assert.match(s, /<button[\s\S]{0,200}data-card-target/, `${f}: title button missing`);
    }
  });

  it('defines the stretched-title pattern once, in the shared card styles', () => {
    const s = read('src/components/common/cardStyles.ts');
    assert.match(s, /export const cardStretchedButton =[\s\S]*after:absolute after:inset-0/);
    assert.match(s, /export const cardInteractiveWithin =[\s\S]*has-\[\[data-card-target\]:focus-visible\]/);
    assert.match(s, /export const cardOverlayAbove = 'relative z-\[2\]'/);
  });

  it('gives carousel dots and footer legal links a 24px tap area', () => {
    assert.match(read('src/components/innovations/VisualCarousel.tsx'), /h-6 min-w-6/);
    const footer = read('src/components/common/FooterPrimitives.tsx');
    assert.equal((footer.match(/min-h-6 inline-flex items-center/g) || []).length, 7);
  });
});
