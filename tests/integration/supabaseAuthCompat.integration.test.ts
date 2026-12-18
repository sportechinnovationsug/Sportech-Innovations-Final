/**
 * Sign-in on the Supabase backend, exercised through the SAME functions the
 * app calls (src/backend/compat/auth + firestore), against a running stack.
 *
 *   SUPABASE_IT=1 npx tsx --test tests/integration/supabaseAuthCompat.integration.test.ts
 *
 * Needs a project where new e-mail sign-ups can sign in at once (local stack
 * default). Uses SUPABASE_IT_URL / _PUBLISHABLE_KEY / _SECRET_KEY if set.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const enabled = process.env.SUPABASE_IT === '1';

function keys(): { url: string; publishable: string; secret: string } {
  if (process.env.SUPABASE_IT_URL) {
    return {
      url: process.env.SUPABASE_IT_URL,
      publishable: process.env.SUPABASE_IT_PUBLISHABLE_KEY || '',
      secret: process.env.SUPABASE_IT_SECRET_KEY || '',
    };
  }
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' });
  const status = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  return { url: status.API_URL, publishable: status.PUBLISHABLE_KEY, secret: status.SECRET_KEY };
}

/** RFC 6238 code, as an authenticator app would show it. */
function totp(base32Secret: string, offsetSteps = 0): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of base32Secret.replace(/=+$/, '').toUpperCase()) {
    bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  }
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offsetSteps));
  const hmac = crypto.createHmac('sha1', key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, '0');
}

const codeOf = (e: unknown) => (e as { code?: string }).code;

test('sign-in on Supabase through the app functions', { skip: !enabled && 'set SUPABASE_IT=1 to run' }, async (t) => {
  const k = keys();
  process.env.VITE_BACKEND_PROVIDER = 'supabase';
  process.env.VITE_SUPABASE_URL = k.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = k.publishable;

  const A = await import('../../src/backend/compat/auth');
  const F = await import('../../src/backend/compat/firestore');
  const { initializeApp } = await import('../../src/backend/compat/app');
  const { auth, db } = await import('../../src/backend/compat/instances');
  const { createClient } = await import('@supabase/supabase-js');
  const admin = createClient(k.url, k.secret, { auth: { persistSession: false } });

  const suffix = Date.now().toString(36);
  const email = `it-auth-${suffix}@example.test`;
  const staffEmail = `it-staff-${suffix}@example.test`;
  let password = 'Learner-Passw0rd!' + suffix;
  const cleanupIds: string[] = [];
  t.after(async () => {
    await A.signOut(auth).catch(() => undefined);
    for (const id of cleanupIds) await admin.auth.admin.deleteUser(id).catch(() => undefined);
  });

  const seen: (string | null)[] = [];
  const stop = A.onAuthStateChanged(auth, (u) => seen.push(u ? u.uid : null));
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual(seen, [null], 'starts signed out');

  let uid = '';
  await t.test('create account (confirm e-mail first, then sign in)', async () => {
    A.setNextSignUpChoices({ name: 'Compat Learner', service: 'education', category: 'student', targetPlatform: 'education' });
    let cred: Awaited<ReturnType<typeof A.signInWithEmailAndPassword>>;
    try {
      cred = await A.createUserWithEmailAndPassword(auth, email, password);
    } catch (e) {
      // Project requires e-mail confirmation: the account exists but has no session yet.
      assert.equal(codeOf(e), 'auth/email-not-verified');
      assert.equal(auth.currentUser, null, 'not signed in before confirming');
      const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const pending = data.users.find((u) => u.email === email);
      assert.ok(pending, 'account was created');
      assert.equal(pending.email_confirmed_at ?? null, null, 'not confirmed yet');
      await admin.auth.admin.updateUserById(pending.id, { email_confirm: true });
      cred = await A.signInWithEmailAndPassword(auth, email, password);
    }
    assert.deepEqual(
      A.getSignUpChoices(cred.user)?.service,
      'education',
      'registration choices travel with the account',
    );
    uid = cred.user.uid;
    cleanupIds.push((cred.user as unknown as { authUserId: string }).authUserId);
    assert.match(uid, /^[0-9a-f-]{36}$/);
    assert.equal(auth.currentUser?.uid, uid);
    assert.equal(cred.user.email, email);
    assert.ok(cred.user.providerData.some((p) => p.providerId === 'password'));
    assert.equal(seen[seen.length - 1], uid, 'listener told about the sign-in');
    assert.ok((await cred.user.getIdToken()).split('.').length === 3, 'ID token is a JWT');
  });

  await t.test('same e-mail again -> auth/email-already-in-use', async () => {
    await assert.rejects(A.createUserWithEmailAndPassword(auth, email, password), (e) => codeOf(e) === 'auth/email-already-in-use');
  });

  await t.test('profile document is created and merged (setDoc / getDoc)', async () => {
    const ref = F.doc(db, 'users', uid);
    await F.setDoc(ref, { uid, email, displayName: 'IT Learner', role: 'learner', status: 'active', createdAt: new Date().toISOString() }, { merge: true });
    await F.setDoc(ref, { emailVerificationSentAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, { merge: true });
    const snap = await F.getDoc(ref);
    assert.ok(snap.exists());
    assert.equal(snap.data()?.role, 'learner');
    assert.equal(snap.data()?.displayName, 'IT Learner');
    assert.ok(snap.data()?.emailVerificationSentAt, 'merge kept new field');
    await assert.rejects(F.setDoc(ref, { role: 'admin' }, { merge: true }), (e) => codeOf(e) === 'permission-denied');
  });

  await t.test('display name update', async () => {
    await A.updateProfile(auth.currentUser!, { displayName: 'Renamed Learner' });
    assert.equal(auth.currentUser?.displayName, 'Renamed Learner');
  });

  await t.test('sign out, wrong password, sign in', async () => {
    await A.signOut(auth);
    assert.equal(auth.currentUser, null);
    assert.equal(seen[seen.length - 1], null);
    assert.equal((await F.getDoc(F.doc(db, 'users', uid))).exists(), false, 'profile hidden when signed out');
    await assert.rejects(A.signInWithEmailAndPassword(auth, email, 'Wrong-Passw0rd!'), (e) => codeOf(e) === 'auth/invalid-credential');
    const cred = await A.signInWithEmailAndPassword(auth, email, password);
    assert.equal(cred.user.uid, uid);
    assert.equal(seen[seen.length - 1], uid);
  });

  let factorId = '';
  await t.test('authenticator app: enrol, then sign-in needs the code', async () => {
    const user = auth.currentUser!;
    const session = await A.multiFactor(user).getSession();
    const secret = await A.TotpMultiFactorGenerator.generateSecret(session);
    assert.match(secret.generateQrCodeUrl(email, 'Sportech Innovations'), /^otpauth:\/\/totp\//);
    await A.multiFactor(user).enroll(A.TotpMultiFactorGenerator.assertionForEnrollment(secret, totp(secret.secretKey)), 'Phone');
    const factors = A.multiFactor(auth.currentUser!).enrolledFactors;
    assert.equal(factors.length, 1);
    factorId = factors[0].uid;

    await A.signOut(auth);
    let mfaErr: unknown;
    await A.signInWithEmailAndPassword(auth, email, password).catch((e) => (mfaErr = e));
    assert.equal(codeOf(mfaErr), 'auth/multi-factor-auth-required');
    assert.equal(auth.currentUser, null, 'not signed in until the code is given (as Firebase)');
    const resolver = A.getMultiFactorResolver(auth, mfaErr as never);
    assert.equal(resolver.hints.length, 1);
    await assert.rejects(
      resolver.resolveSignIn(A.TotpMultiFactorGenerator.assertionForSignIn(resolver.hints[0].uid, '000000')),
      (e) => codeOf(e) === 'auth/invalid-verification-code'
    );
    const cred: { user: { uid: string } } = await resolver.resolveSignIn(
      A.TotpMultiFactorGenerator.assertionForSignIn(resolver.hints[0].uid, totp((secret as unknown as { secretKey: string }).secretKey, 1))
    ).catch(async () =>
      resolver.resolveSignIn(A.TotpMultiFactorGenerator.assertionForSignIn(resolver.hints[0].uid, totp(secret.secretKey)))
    );
    assert.equal(cred.user.uid, uid);
    assert.equal((auth.currentUser as { uid?: string } | null)?.uid, uid);
  });

  await t.test('re-authenticate keeps the 2-step session', async () => {
    const user = auth.currentUser!;
    await A.reauthenticateWithCredential(user, A.EmailAuthProvider.credential(email, password));
    await assert.rejects(
      A.reauthenticateWithCredential(user, A.EmailAuthProvider.credential(email, 'Nope-Passw0rd!')),
      (e) => codeOf(e) === 'auth/invalid-credential'
    );
    assert.equal(auth.currentUser?.uid, uid, 'still signed in');
    await A.multiFactor(user).unenroll(factorId);
    assert.equal(A.multiFactor(auth.currentUser!).enrolledFactors.length, 0);
  });

  await t.test('change password', async () => {
    const next = 'Changed-Passw0rd!' + suffix;
    await A.updatePassword(auth.currentUser!, next);
    password = next;
    await A.signOut(auth);
    const cred = await A.signInWithEmailAndPassword(auth, email, password);
    assert.equal(cred.user.uid, uid);
  });

  await t.test('administrator-style account creation does not sign the admin out', async () => {
    const secondary = A.getAuth(initializeApp({}, 'SportechAdminProvisioning'));
    const cred = await A.createUserWithEmailAndPassword(secondary, staffEmail, 'Staff-Passw0rd!' + suffix);
    cleanupIds.push((cred.user as unknown as { authUserId: string }).authUserId);
    assert.notEqual(cred.user.uid, uid);
    await A.signOut(secondary);
    assert.equal(auth.currentUser?.uid, uid, 'main session untouched');
  });

  await t.test('public look-ups that Firestore allowed by id', async () => {
    const snap = await F.getDoc(F.doc(db, 'educator_usernames', 'no-such-educator'));
    assert.equal(snap.exists(), false);
  });

  await t.test('delete own account', async () => {
    await A.deleteUser(auth.currentUser!);
    assert.equal(auth.currentUser, null);
    await assert.rejects(A.signInWithEmailAndPassword(auth, email, password), (e) => codeOf(e) === 'auth/invalid-credential');
  });

  stop();
});
