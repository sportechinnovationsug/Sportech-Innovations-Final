// The Fitness admin screens look and work like the other admin areas (owner's wish, 30 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const dir = 'src/components/admin/';
const read = (f: string) => fs.readFileSync(`${dir}${f}`, 'utf8');

test('every Fitness admin screen uses the shared admin look', () => {
  const files = fs.readdirSync(dir).filter((f) => /^Fitness.*\.tsx$/.test(f) && f !== 'FitnessAdminTab.tsx');
  assert.equal(files.length, 13);
  for (const f of files) {
    assert.match(read(f), /from '\.\/fitnessAdminUi'/, f);
    assert.doesNotMatch(read(f), /common\/formStyles|btn-primary|#[0-9A-Fa-f]{6}/, f);
  }
});

test('adding and editing happen in a window that asks before unsaved changes are lost', () => {
  for (const f of ['FitnessExerciseForm', 'FitnessTestForm', 'FitnessProgrammeForm']) {
    assert.match(read(`${f}.tsx`), /<AdminWindow [^>]*onClose=\{leave\}/, f);
    assert.match(read(`${f}.tsx`), /<AdminLeave open=\{leaving\}/, f);
  }
});
