/// <reference types="node" />
// Task 10.7: draft courses are hidden, and empty pages speak to visitors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8');

test('courses are loaded again after signing in or out, because drafts are only sent to staff', () => {
  const app = read('src/App.tsx');
  assert.match(app, /'sportech_courses_changed', handleCoursesChanged\);\s+\};\s+\/\/[^\n]*\s+\}, \[user\?\.uid\]\);/);
});

test('empty pages do not tell visitors about the admin pages', () => {
  assert.doesNotMatch(read('src/components/shop/ShopHomeLandingView.tsx'), /Admin Console/);
  assert.match(read('src/components/shop/ShopHomeLandingView.tsx'), /Products are coming soon/);
  assert.match(read('src/components/courses/CourseCategoriesCarousel.tsx'), /isAdmin\s+\? 'No course categories[^']+'\s+: 'Course categories are coming soon\.'/);
});
