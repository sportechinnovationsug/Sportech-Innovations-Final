// The app follows the password settings of Supabase Auth (leaked-password protection, current password).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AuthApiError, AuthWeakPasswordError } from '@supabase/supabase-js';
import { toAppError } from '../src/backend/supabase/errors';
import { getReadableErrorMessage } from '../src/firebase/errors';
import { savePassword } from '../src/backend/compat/auth';

test('a stolen password gets its own message, not the one about length', () => {
  const leaked = toAppError(new AuthWeakPasswordError('Password is known to be weak and easy to guess', 422, ['pwned']));
  assert.equal(leaked.code, 'auth/leaked-password');
  assert.match(getReadableErrorMessage(leaked), /stolen from other websites/);
  const short = toAppError(new AuthWeakPasswordError('Password should be at least 12 characters', 422, ['length']));
  assert.equal(short.code, 'auth/weak-password');
  assert.match(getReadableErrorMessage(short), /at least 12 characters/);
  assert.match(getReadableErrorMessage(toAppError(new AuthApiError('New password should be different', 422, 'same_password'))), /different one/);
});

test('the current password is sent only when the server asks for it', async () => {
  const run = async (answers: (Error | null)[], current?: string) => {
    const sent: unknown[] = [];
    const client = { auth: { updateUser: async (a: unknown) => { sent.push(a); return { data: {}, error: answers[sent.length - 1] ?? null }; } } };
    const failed = await savePassword(client as never, 'New#Password123', current).then(() => null, (e: { code: string }) => e.code);
    return { sent, failed };
  };
  assert.deepEqual(await run([null], 'old'), { sent: [{ password: 'New#Password123' }], failed: null });
  const asks = new AuthApiError('Current password required when setting new password.', 400, 'validation_failed');
  assert.deepEqual((await run([asks, null], 'old')).sent[1], { password: 'New#Password123', current_password: 'old' });
  const leaked = await run([new AuthWeakPasswordError('weak', 422, ['pwned'])], 'old');
  assert.equal(leaked.sent.length, 1);
  assert.equal(leaked.failed, 'auth/leaked-password');
});
