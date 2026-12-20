/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Task 9.8c: page structure for keyboard and screen-reader users.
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

describe('page structure (task 9.8c)', () => {
  it('has exactly one <main> region, in the app shell, as the skip target', () => {
    const withMain = listTsx('src').filter((f) => /<main\s+(id|className)=/.test(read(f)));
    assert.deepEqual(withMain, [path.join('src', 'App.tsx')]);
    assert.match(read('src/App.tsx'), /<main id="main-content" tabIndex=\{-1\}/);
  });

  it('renders the "Skip to main content" link first in the app shell', () => {
    const app = read('src/App.tsx');
    const skip = app.indexOf('<SkipToContentLink />');
    assert.ok(skip > 0, 'skip link missing');
    assert.ok(skip < app.indexOf('<PaymentReturnNotice />'), 'skip link must come first');
    const link = read('src/components/common/SkipToContentLink.tsx');
    assert.match(link, />\s*Skip to main content\s*</);
    assert.match(link, /sr-only focus:not-sr-only/);
    assert.match(link, /querySelectorAll<HTMLElement>\('h1'\)/);
  });

  it('gives account menus a spoken name that includes the visible name', () => {
    for (const f of [
      'src/components/TopNavbar.tsx',
      'src/components/shop/ShopTopHeader.tsx',
      'src/pages/SportechTalksPage.tsx',
      'src/pages/SportechInnovationsPage.tsx',
    ]) {
      const s = read(f);
      assert.ok(!s.includes('aria-label="Account menu"'), `${f}: aria-label hides the visible name`);
      assert.match(s, /<span className="sr-only">Account menu<\/span>/, f);
      assert.match(s, /<div className=\{topBarAvatar\} aria-hidden="true">/, f);
    }
  });

  it('uses level-2 headings for footer column titles', () => {
    for (const f of [
      'src/components/Footer.tsx',
      'src/components/shop/ShopFooter.tsx',
      'src/components/common/FooterPrimitives.tsx',
    ]) {
      assert.ok(!/<h[4-6][\s>]/.test(read(f)), `${f}: footer heading skips levels`);
    }
  });
});
