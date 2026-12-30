import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Course, CourseCategory } from '../src/types';
import {
  EDUCATION_LEVELS, certificateSubcategory, courseInSubcategory, coursesToRename, coursesUsing, missingLevels, subcategoryFilterOptions,
  subcategoryLabel, withLevels,
} from '../src/utils/educationLevels';

const ids = EDUCATION_LEVELS.map((l) => l.id);
const science = { id: 'cat-science', name: 'Science', slug: 's', description: '', subcategories: withLevels([], ids) } as CourseCategory;
const officiating = { id: 'cat-officiating', name: 'Officiating', slug: 'o', description: '', subcategories: withLevels([], ['level-all', 'level-certificate']) } as CourseCategory;
const cats = [science, officiating];
const course = (part: Partial<Course>) => ({ id: 'c', title: 'T', category: 'Science', level: 'Beginner', ...part }) as Course;

test('a course for all levels is found under every subcategory its own category has', () => {
  const all = course({ subcategory: 'All Education Levels', subcategoryId: 'level-all' });
  for (const l of EDUCATION_LEVELS) assert.equal(courseInSubcategory(all, l.name, cats), true, l.name);
  const refs = { ...all, category: 'Officiating' };
  assert.equal(courseInSubcategory(refs, 'Certificate', cats), true);
  assert.equal(courseInSubcategory(refs, 'Lower Primary (P1–P3)', cats), false);
  const diploma = course({ subcategory: 'Diploma', subcategoryId: 'level-diploma' });
  assert.equal(courseInSubcategory(diploma, 'Diploma', cats), true);
  assert.equal(courseInSubcategory(diploma, 'Degree', cats), false);
  // The id counts, so another name for "all" keeps working.
  assert.equal(courseInSubcategory(course({ subcategory: 'Everyone', subcategoryId: 'level-all' }), 'Degree', cats), true);
});

test('only an informal course shows its level next to the subcategory', () => {
  assert.equal(subcategoryLabel(course({ subcategory: 'Informal Learning', level: 'Advanced' })), 'Informal Learning · Advanced');
  assert.equal(subcategoryLabel(course({ subcategory: 'Diploma', level: 'Advanced' })), 'Diploma');
  assert.equal(subcategoryLabel(course({})), '');
});

test('a certificate never names an education level', () => {
  for (const l of EDUCATION_LEVELS) assert.equal(certificateSubcategory({ subcategory: l.name }), undefined, l.name);
  assert.equal(certificateSubcategory({ subcategory: 'Match Data Systems' }), 'Match Data Systems');
  for (const f of ['src/components/education/CertificateAwardView.tsx', 'src/components/education/CertificateVerificationPage.tsx', 'src/utils/certificatePdf.ts']) {
    assert.match(fs.readFileSync(f, 'utf8'), /certificateSubcategory\((course|cert)\)/, f);
  }
});

test('levels are added once, in the order of the list, and own subcategories stay', () => {
  const own = { id: 'sub_x', name: 'Robotics', slug: 'robotics' };
  const subs = withLevels([own], ['level-degree', 'level-all']);
  assert.deepEqual(subs.map((s) => s.name), ['All Education Levels', 'Degree', 'Robotics']);
  assert.deepEqual(subs.map((s) => s.sortOrder), [1, 2, 3]);
  assert.equal(withLevels(subs, ['level-degree']).length, 3);
  assert.equal(missingLevels(subs).length, 9);
  assert.deepEqual(subcategoryFilterOptions(['Robotics', 'Degree', 'All Education Levels', 'Certificate']), ['Certificate', 'Degree', 'Robotics']);
});

test('courses follow a new name, and a subcategory in use is known', () => {
  const list = [course({ id: '1', subcategory: 'Diploma', subcategoryId: 'level-diploma' }), course({ id: '2', category: 'Officiating' }), course({ id: '3', subcategory: 'Degree' })];
  const after = { ...science, subcategories: science.subcategories!.map((s) => (s.id === 'level-diploma' ? { ...s, name: 'National Diploma' } : s)) };
  assert.deepEqual(coursesToRename(science, after, list).map((c) => [c.id, c.subcategory]), [['1', 'National Diploma']]);
  assert.deepEqual(coursesToRename(science, { ...science, name: 'Sciences' }, list).map((c) => [c.id, c.category]), [['1', 'Sciences'], ['3', 'Sciences']]);
  assert.equal(coursesUsing({ id: 'level-diploma', name: 'Diploma' }, 'Science', list), 1);
  assert.equal(coursesUsing({ id: 'level-certificate', name: 'Certificate' }, 'Science', list), 0);
});
