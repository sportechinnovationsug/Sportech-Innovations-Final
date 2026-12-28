// The texts name the same password length as the rule (12 characters).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PASSWORD_MIN_LENGTH } from '../src/utils/authSecurity';

test('no text asks for a shorter password than the rule', () => {
  assert.equal(PASSWORD_MIN_LENGTH, 12);
  for (const f of ['src/components/innovations/MembershipPortalView.tsx', 'src/utils/safeHelpers.ts']) {
    const text = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(text, /(minimum|at least) ([0-9]|1[01]) char/i, f);
    assert.match(text, /at least 12 characters/, f);
  }
});
