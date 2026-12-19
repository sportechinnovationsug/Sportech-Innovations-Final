import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidUpdatesEmail,
  updatesServiceForPlatform,
  updatesSignupsToCsv,
} from '../src/services/updatesSignupsService';

test('updates sign-ups: email check, platform mapping and a safe spreadsheet', () => {
  assert.equal(isValidUpdatesEmail('fan@example.com'), true);
  assert.equal(isValidUpdatesEmail('not-an-email'), false);
  assert.equal(isValidUpdatesEmail('a@b.c'), false);

  assert.equal(updatesServiceForPlatform('sportech-shop'), 'shop');
  assert.equal(updatesServiceForPlatform('sportech-podcast'), 'podcast');
  assert.equal(updatesServiceForPlatform('sportech-education'), 'education');
  assert.equal(updatesServiceForPlatform('sportech-innovations'), 'innovations');
  assert.equal(updatesServiceForPlatform('something-else'), null);

  const csv = updatesSignupsToCsv([
    { id: '1', email: '=cmd@example.com', service: 'shop', isMember: true, createdAt: '2026-12-19T09:05:00' },
  ]);
  const [head, row] = csv.split('\r\n');
  assert.equal(head, '"Email","Service","Signed up","Sportech member"');
  assert.equal(row, `"'=cmd@example.com","Sportech Shop","2026-12-19 09:05","Yes"`);
});
