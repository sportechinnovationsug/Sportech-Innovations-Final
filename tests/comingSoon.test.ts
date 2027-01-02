import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isComingSoon, readyFirst } from '../src/utils/comingSoon.ts';

test('only a course that the database calls not ready is coming soon', () => {
  assert.equal(isComingSoon({ lessonsReady: false }), true);
  assert.equal(isComingSoon({ lessonsReady: true }), false);
  assert.equal(isComingSoon({}), false, 'an older copy of a course says nothing');
  assert.equal(isComingSoon(null), false);
});

test('open courses come first, and the order stays otherwise', () => {
  const list = [{ id: 'a', lessonsReady: false }, { id: 'b', lessonsReady: true }, { id: 'c', lessonsReady: false }, { id: 'd' }];
  assert.deepEqual(readyFirst(list).map((c) => c.id), ['b', 'd', 'a', 'c']);
});

test('every place that shows a course says it, and the database refuses a start', () => {
  for (const f of ['components/courses/AcademyCourseCard', 'components/courses/CourseHorizontalCarousel', 'components/courses/CourseSearchBox', 'components/TopNavbar', 'pages/CoursesCataloguePage', 'pages/CourseDetailPage', 'pages/AdminPage'])
    assert.match(readFileSync(`src/${f}.tsx`, 'utf8'), /isComingSoon\(/, f);
  const sql = readFileSync('supabase/migrations/20270102000091_coming_soon.sql', 'utf8');
  for (const f of ['enrolment_self_insert_ok', 'guard_enrolment_update', 'payment_start']) assert.ok(sql.includes(f), f);
});
