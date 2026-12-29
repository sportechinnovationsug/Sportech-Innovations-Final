// The title of the logo pop-up stands on dark blue: headings are black unless they say otherwise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('the title of the logo pop-up is white', () => {
  assert.match(fs.readFileSync('src/components/modals/BrandEditorModal.tsx', 'utf8'), /<h2 className="[^"]*text-white[^"]*">\s*Edit Top-Left Logo/);
});
