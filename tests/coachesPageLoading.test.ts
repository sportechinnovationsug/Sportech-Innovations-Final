import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SportIcon } from '../src/components/SportIcon';
import fs from 'node:fs';

test('Dance has its own icon, and an unknown sport keeps the medal', () => {
  const icon = (sportId: string) => renderToStaticMarkup(React.createElement(SportIcon, { sportId }));
  assert.match(icon('dance'), /aria-label="Dance"/);
  assert.match(icon('chess'), /aria-label="Sport"/);
});

test('the Coaches page is told when the sports are still on their way', () => {
  assert.match(fs.readFileSync('src/App.tsx', 'utf8'), /<CoachEducationPage\s+loading=\{loading\}/);
});
