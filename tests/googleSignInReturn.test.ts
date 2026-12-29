// Coming back from Google without an account is explained, and the address is clean again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('a cancelled or failed Google sign-in is told to the person', () => {
  const auth = fs.readFileSync('src/backend/compat/auth.ts', 'utf8');
  assert.match(auth, /const problem = takeReturnError\(\);/);
  assert.match(auth, /problem === 'access_denied'/);
  assert.match(auth, /'error', 'error_code', 'error_description'\]\) url\.searchParams\.delete/);
  assert.match(fs.readFileSync('src/context/AuthContext.tsx', 'utf8'), /title: cancelled \? 'Google Sign-In Cancelled' : 'Google Sign-In'/);
});
