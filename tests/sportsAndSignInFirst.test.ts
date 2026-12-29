// "Not a sport" for courses, and the sign-in form first behind Join (owner's wishes, 30 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalogueSportOptions, courseSportLabel, NO_SPORT_ID, sportDisplayName } from '../src/utils/catalogueView';
import { formatSportDisciplineLabel } from '../src/utils/certificateConfig';

const sports = [{ id: 'rugby', name: 'Rugby' }];

test('a course without a sport shows no sport to learners or on a certificate', () => {
  assert.equal(sportDisplayName(NO_SPORT_ID, sports), '');
  assert.equal(formatSportDisciplineLabel(NO_SPORT_ID), null);
  assert.equal(courseSportLabel(NO_SPORT_ID, sports), 'Not a sport');
  assert.equal(courseSportLabel('rugby', sports), 'Rugby');
  assert.equal(courseSportLabel('all-sports', sports), 'All Sports');
  assert.equal(courseSportLabel(undefined, sports), 'All Sports');
});

test('the filter offers "Not a sport" last, and only when a course needs it', () => {
  assert.deepEqual(catalogueSportOptions([{ sportId: 'rugby' }], sports), sports);
  assert.deepEqual(catalogueSportOptions([{ sportId: NO_SPORT_ID }], sports), [...sports, { id: NO_SPORT_ID, name: 'Not a sport' }]);
});

test('Join and Get started open the sign-in form; "Create free account" still opens the other one', () => {
  const read = (f: string) => fs.readFileSync(f, 'utf8');
  assert.doesNotMatch(read('src/components/TopNavbar.tsx'), /openAuthModal\('signup'\)/);
  assert.match(read('src/components/fitness/FitnessTopBar.tsx'), /onJoin\('signin'\)/);
  assert.match(read('src/pages/HomePage.tsx'), /openAuthModal\('signin', selectedService, 'learner'\)/);
  assert.match(read('src/components/fitness/FitnessJoinCard.tsx'), /onJoin\('signup'\)/);
});
