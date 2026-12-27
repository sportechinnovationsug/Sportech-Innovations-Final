/// <reference types="node" />
// Task 10.5a: the age question.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isAdult, toBirthDate } from '../src/utils/age';

const at = (iso: string) => new Date(iso);

test('the 18th birthday is the first adult day, in Ugandan time', () => {
  assert.equal(isAdult('2008-12-27', at('2026-12-27T10:00:00Z')), true);
  assert.equal(isAdult('2008-12-28', at('2026-12-27T10:00:00Z')), false);
  assert.equal(isAdult('2008-12-28', at('2026-12-27T21:30:00Z')), true, 'already 28 December in Kampala');
  assert.equal(isAdult('2008-02-29', at('2026-02-28T10:00:00Z')), false);
  assert.equal(isAdult('2008-02-29', at('2026-03-01T10:00:00Z')), true);
  assert.equal(isAdult('2016-01-01', at('2026-12-27T10:00:00Z')), false);
});

test('only possible dates are accepted', () => {
  const now = at('2026-12-27T10:00:00Z');
  assert.equal(toBirthDate('5', '3', '1990', now), '1990-03-05');
  for (const [d, m, y] of [['31', '2', '1990'], ['29', '2', '2007'], ['28', '12', '2026'], ['1', '1', '1880'], ['', '1', '1990'], ['1', '', '1990'], ['1', '1', '']]) {
    assert.equal(toBirthDate(d, m, y, now), null, `${d}/${m}/${y}`);
  }
});

test('the date of birth is never saved or sent with the account', () => {
  const auth = fs.readFileSync('src/context/AuthContext.tsx', 'utf8');
  const fn = auth.slice(auth.indexOf('const signUpWithEmail = async'), auth.indexOf('const result = await withTimeout(', auth.indexOf('setNextSignUpChoices({')));
  assert.match(fn, /const adult = [^;]*isAdult\(birthDate!\)/);
  assert.match(fn, /if \(!adult && !parentApproved\)[\s\S]*auth\/under-age/);
  assert.ok(fn.indexOf('auth/under-age') < fn.indexOf('notifyServerSecurityCheck'), 'checked before anything is sent');
  assert.match(fn, /\.\.\.\(adult \? \{ adult: 'yes' \} : \{\}\)/, 'a child is never marked as an adult');
  assert.doesNotMatch(fn.slice(fn.indexOf('setNextSignUpChoices')), /birthDate/);
  assert.doesNotMatch(fs.readFileSync('src/backend/compat/auth.ts', 'utf8'), /birth(Date|_date)/i);
  assert.match(fs.readFileSync('src/App.tsx', 'utf8'), /<AgeGate \/>/);
});

test('an under-18 answer is not remembered for the next person, and a wrong date can be corrected', () => {
  const modal = fs.readFileSync('src/components/AuthModal.tsx', 'utf8');
  const gate = fs.readFileSync('src/components/common/AgeGate.tsx', 'utf8');
  for (const code of [modal, gate, fs.readFileSync('src/utils/age.ts', 'utf8')]) {
    assert.doesNotMatch(code, /sportech-age-answer|answeredUnderAge|rememberUnderAge/);
  }
  assert.match(modal, /useState<'form' \| 'check' \| 'under'>\('form'\)/, 'the normal form comes first');
  assert.equal(modal.match(/restartAgeQuestion\(\);/g)?.length, 2, 'started again when the window opens and when the page changes');
  assert.match(modal, /if \(!isAdult\(birthDate\) && !childPath\) \{[^}]*setAgeStep\('check'\);\s+return;/);
  assert.match(gate, /!isAdult\(birthDate\)\) \{[^}]*setStep\('check'\)/, 'nothing is deleted or signed out before the person confirms');
});
