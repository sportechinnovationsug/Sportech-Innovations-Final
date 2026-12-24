// Fix N10 (final verification audit): the footer "Sportech Innovations" logo button
// must have a spoken name that contains its visible text (WCAG 2.5.3). When an
// uploaded logo shows its slogan, the slogan is visible text, so it is part of the name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/components/SportechInnovationsLogo.tsx', import.meta.url), 'utf8');

test('the logo adds its visible slogan to the spoken name', () => {
  assert.match(src, /const spokenLabel = shouldRenderSlogan && slogan\?\.trim\(\) \? `\$\{label\}\. \$\{slogan\.trim\(\)\}` : label;/);
});

test('both the clickable and the plain footer logo use that spoken name', () => {
  const tail = src.slice(src.lastIndexOf('if (onClick) {'));
  assert.equal((tail.match(/aria-label=\{spokenLabel\}/g) || []).length, 2);
  assert.equal((tail.match(/aria-label=\{label\}/g) || []).length, 0);
});
