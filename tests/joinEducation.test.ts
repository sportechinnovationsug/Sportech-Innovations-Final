import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inEducation } from '../src/utils/standalonePlatforms.ts';

test('only somebody who joined another service alone is asked to join Education', () => {
  assert.equal(inEducation({ role: 'learner', registeredPlatforms: ['sportech-podcast'], registeredServices: [] }), false);
  assert.equal(inEducation({ role: 'learner' }), false);
  assert.equal(inEducation({ role: 'learner', registeredPlatforms: ['sportech-podcast', 'sportech-education'] }), true);
  assert.equal(inEducation({ role: 'learner', registeredServices: ['coach-education'] }), true, 'members from before');
  assert.equal(inEducation({ role: 'admin' }), true);
  assert.equal(inEducation({ role: 'educator' }), true);
  assert.equal(inEducation(null), true, 'the profile is still loading');
});

test('every way to start a course passes the question', () => {
  const page = readFileSync('src/pages/CourseDetailPage.tsx', 'utf8');
  assert.equal(page.match(/setOrderModalOpen\(true\)/g)?.length, 1);
  assert.match(page, /asMember\(\(\) => setOrderModalOpen\(true\)\)/);
  assert.match(page, /asMember\(\(\) => void payOnlineNow\(\)\)/);
});

test('the contents of a free course need an enrolment in the database', () => {
  const sql = readFileSync('supabase/migrations/20270102000090_join_education.sql', 'utf8');
  const rule = sql.slice(sql.indexOf('can_read_course_content'), sql.indexOf('$$;'));
  assert.doesNotMatch(rule, /and \(\s*private\.course_is_free/);
});
