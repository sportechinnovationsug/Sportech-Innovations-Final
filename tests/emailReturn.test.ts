// The confirmation email brings a new Fitness member back to the place where they joined.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { addressAfterEmail, emailReturnPath } from '../src/utils/emailReturn';

const id = 'bbbbbbbb-0000-4000-8000-000000000001';
const site = 'https://example.org';

test('every Fitness place survives the way through the email', () => {
  for (const place of ['', `&programme=${id}`, `&test=${id}`, '&fitness=my', '&fitness=tests']) {
    const path = emailReturnPath(`?section=sportech-fitness${place}`);
    assert.doesNotMatch(path, /[?#&]/);
    const back = new URL(addressAfterEmail(`${site}${path}?token_hash=abc&type=email`)!);
    assert.equal(back.origin + back.pathname, `${site}/`);
    assert.equal(back.searchParams.get('token_hash'), 'abc');
    assert.equal(back.searchParams.get('type'), 'email');
    const want = new URLSearchParams(`section=sportech-fitness${place}`);
    want.forEach((value, key) => assert.equal(back.searchParams.get(key), value, `${place}: ${key}`));
  }
});

test('other pages stay as they were, and a changed link leads nowhere else', () => {
  assert.equal(emailReturnPath('?section=sportech-shop'), '/');
  assert.equal(emailReturnPath(''), '/');
  assert.equal(addressAfterEmail(`${site}/?token_hash=abc&type=email`), null);
  assert.equal(addressAfterEmail(`${site}/back/fitnessx`), null);
  for (const bad of ['/back/fitness/programme/evil', '/back/fitness//evil.com', '/back/fitness/my/x/y', '/back/fitness/%2F%2Fevil.com']) {
    const back = new URL(addressAfterEmail(site + bad)!);
    assert.equal(back.origin + back.pathname, `${site}/`);
    assert.equal(back.searchParams.get('programme'), null);
  }
});

test('the address is put right before the app starts; password links are not changed', () => {
  assert.match(fs.readFileSync('src/main.tsx', 'utf8'), /^import '\.\/utils\/emailReturnStart';/);
  const auth = fs.readFileSync('src/backend/compat/auth.ts', 'utf8');
  assert.equal(auth.match(/emailRedirectTo: confirmUrl\(/g)?.length, 3);
  assert.match(auth, /resetPasswordForEmail\(email, \{ redirectTo: redirectUrl\(settings\) \}\)/);
});
