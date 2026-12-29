// A course category belongs to one, some or all academies.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACADEMY_IDS, academyScope, categoryAcademies, categoryInAcademy } from '../src/utils/categoryAcademies';

test('old categories keep their meaning', () => {
  assert.deepEqual(categoryAcademies({}), ACADEMY_IDS);
  assert.deepEqual(categoryAcademies({ serviceId: 'all' }), ACADEMY_IDS);
  assert.deepEqual(categoryAcademies({ serviceId: 'coach-education' }), ['coach-education']);
  assert.deepEqual(categoryAcademies({ serviceId: 'all', serviceIds: [] }), ACADEMY_IDS);
});

test('a category of three academies is not in the fourth', () => {
  const coaching = academyScope(['referees-academy', 'code-academy', 'coach-education']);
  assert.deepEqual(coaching, { serviceId: 'all', serviceIds: ['code-academy', 'coach-education', 'referees-academy'] });
  assert.equal(categoryInAcademy(coaching, 'coach-education'), true);
  assert.equal(categoryInAcademy(coaching, 'athlete-education'), false);
});

test('one and all are saved as before, and unknown names are left out', () => {
  assert.deepEqual(academyScope(['athlete-education']), { serviceId: 'athlete-education', serviceIds: [] });
  assert.deepEqual(academyScope([...ACADEMY_IDS]), { serviceId: 'all', serviceIds: [] });
  assert.deepEqual(categoryAcademies({ serviceId: 'all', serviceIds: ['nowhere'] as never }), ACADEMY_IDS);
});
