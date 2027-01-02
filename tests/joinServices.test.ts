import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isMemberOf, joinWords } from '../src/utils/joinPlaces.ts';

const podcast = { role: 'learner', registeredPlatforms: ['sportech-podcast'], registeredServices: [] };
const coder = { role: 'learner', registeredPlatforms: ['sportech-education'], registeredServices: ['code-academy'] };

test('a member is not asked; anybody else is asked for each service and academy', () => {
  assert.equal(isMemberOf(podcast, 'sportech-podcast'), true);
  for (const p of ['sportech-shop', 'sportech-fitness', 'code-academy'] as const) assert.equal(isMemberOf(podcast, p), false, p);
  assert.equal(isMemberOf(coder, 'code-academy'), true);
  assert.equal(isMemberOf(coder, 'coach-education'), false, 'within Education too');
  assert.equal(isMemberOf({ role: 'learner', targetService: 'coach-education' }, 'coach-education'), true);
  for (const role of ['admin', 'educator']) assert.equal(isMemberOf({ role }, 'sportech-shop'), true);
  assert.equal(isMemberOf(null, 'sportech-shop'), true, 'the profile is still loading');
});

test('the question names what the person joins', () => {
  assert.equal(joinWords(podcast, 'code-academy').title, 'Join Sportech Education to start this course');
  assert.match(joinWords(podcast, 'code-academy').text, /Code Academy/);
  assert.equal(joinWords(coder, 'coach-education').title, 'Join Coaches Academy to start this course');
  assert.match(joinWords(coder, 'sportech-shop').title, /^Join Sportech Shop/);
});

test('every first step passes the question', () => {
  const read = (f: string) => readFileSync(f, 'utf8');
  const course = read('src/pages/CourseDetailPage.tsx');
  assert.equal(course.match(/setOrderModalOpen\(true\)/g)?.length, 1);
  assert.match(course, /joinFirst\(\(\) => setOrderModalOpen\(true\)\)/);
  assert.match(course, /joinFirst\(\(\) => void payOnlineNow\(\)\)/);
  const shop = read('src/pages/SportechShopPage.tsx');
  assert.equal(shop.match(/setIsCheckoutOpen\(true\)/g)?.length, shop.match(/joinFirst\(\(\) => setIsCheckoutOpen\(true\)\)/g)?.length);
  for (const f of ['FitnessProgrammeView', 'FitnessHealthCard', 'FitnessBuy', 'FitnessTestView']) assert.match(read(`src/components/fitness/${f}.tsx`), /joinFirst\(\(\) =>/, f);
  assert.match(read('src/pages/SportechTalksPage.tsx'), /if \(canPlay\) return joinFirst\(step\)/);
});

test('signing in does not send a member of another service away', () => {
  assert.doesNotMatch(readFileSync('src/context/AuthContext.tsx', 'utf8'), /app-not-registered/);
});

test('the contents of a free course need an enrolment in the database', () => {
  const sql = readFileSync('supabase/migrations/20270102000090_join_services.sql', 'utf8');
  const rule = sql.slice(sql.indexOf('can_read_course_content'), sql.indexOf('$$;'));
  assert.doesNotMatch(rule, /and \(\s*private\.course_is_free/);
});
