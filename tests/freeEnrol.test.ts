import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('a free course has its own window without order or price words; a paid course keeps the order window', () => {
  const page = readFileSync('src/pages/CourseDetailPage.tsx', 'utf8');
  assert.match(page, /\{orderModalOpen && isFreeCourse && user && [^]*?<FreeEnrolDialog/);
  assert.match(page, /\{!isFreeCourse && user && [^]*?<CourseUnitOrderModal/);
  const free = readFileSync('src/components/education/FreeEnrolDialog.tsx', 'utf8');
  for (const word of ['% of fee', 'Order Summary', 'UGX 0']) assert.ok(!free.includes(word), word);
  assert.match(free, /mode: 'full'/);
  assert.match(free, /not ready yet/, 'an empty course says so');
});
