import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { AWARD_CLASSES, GRADES, gpaLabel, gradeLetter } from '../src/utils/gradeScale';

const sql = readFileSync(new URL('../supabase/migrations/20261231000073_grading.sql', import.meta.url), 'utf8');

test('the screens and the database use the same grades, points and classes', () => {
  for (const g of GRADES.filter((x) => x.grade !== 'F')) {
    assert.ok(sql.includes(`when round(p_pct) >= ${g.from} then '${g.grade}'`), g.grade);
    assert.ok(sql.includes(`when '${g.grade}' then ${g.points.toFixed(1)}`), `${g.grade} points`);
  }
  for (const c of AWARD_CLASSES) assert.ok(sql.includes(`when p_gpa >= ${c.from.toFixed(2)} then '${c.name}'`), c.name);
});

test('the grades leave no gap and follow each other', () => {
  GRADES.slice(1).forEach((g, i) => assert.equal(g.to, GRADES[i].from - 1, g.grade));
  assert.deepEqual([100, 89.5, 79.4, 74, 50, 49.4, 0].map(gradeLetter), ['A+', 'A+', 'B+', 'B', 'D', 'F', 'F']);
  assert.equal(gpaLabel(3.9137), '3.91 of 5.00');
});

test('no screen has grades of its own', () => {
  const src = new URL('../src/', import.meta.url);
  for (const f of readdirSync(src, { recursive: true }).map(String).filter((x) => /\.tsx?$/.test(x) && !x.endsWith('gradeScale.ts'))) {
    assert.doesNotMatch(readFileSync(new URL(f, src), 'utf8'), />= ?\d+\)? ?(\?|return|\) return) ?'[A-D]'|(of|\/) 4\.00/, f);
  }
});
