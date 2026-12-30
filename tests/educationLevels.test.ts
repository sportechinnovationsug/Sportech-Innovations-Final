import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Course, CourseCategory } from '../src/types';
import {
  EDUCATION_LEVELS, certificateSubcategory, courseInSubcategory, coursesToRename, coursesUsing, missingLevels, subcategoryFilterOptions,
  courseCategories, coursePlacements, levelTabs, placementFields, placementLines, placementSummary, subcategoryLabels, toggleSubcategory, withLevels,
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
  assert.deepEqual(subcategoryLabels(course({ subcategory: 'Informal Learning', level: 'Advanced' })), ['Informal Learning · Advanced']);
  assert.deepEqual(subcategoryLabels(course({ subcategory: 'Diploma', level: 'Advanced' })), ['Diploma']);
  assert.deepEqual(subcategoryLabels(course({})), []);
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

const primary = { id: 'level-lower-primary', name: 'Lower Primary (P1–P3)' };
const degree = { id: 'level-degree', name: 'Degree' };
const everyone = { id: 'level-all', name: 'All Education Levels' };

test('a course can be in more than one category, with more than one subcategory in each', () => {
  const fields = placementFields([{ category: 'Science', subcategories: [primary, degree] }, { category: 'Officiating', subcategories: [everyone] }, { category: '', subcategories: [] }]);
  assert.deepEqual([fields.category, fields.subcategory, fields.subcategoryId, fields.placements.length], ['Science', primary.name, primary.id, 2]);
  const c = course(fields);
  assert.deepEqual(courseCategories(c), ['Science', 'Officiating']);
  assert.equal(courseInSubcategory(c, 'Degree', cats, 'Science'), true);
  assert.equal(courseInSubcategory(c, 'Certificate', cats, 'Science'), false);
  assert.equal(courseInSubcategory(c, 'Certificate', cats, 'Officiating'), true);
  assert.equal(courseInSubcategory(c, 'Certificate', cats), true);
  assert.deepEqual(placementLines(c), ['Science › Lower Primary (P1–P3), Degree', 'Officiating › All Education Levels']);
  assert.equal(placementSummary(c), 'Science › Lower Primary (P1–P3) +2 more');
  assert.equal(coursesUsing(degree, 'Science', [c]), 1);
  assert.equal(coursesUsing(everyone, 'Science', [c]), 0);
  const [renamed] = coursesToRename(officiating, { ...officiating, name: 'Refereeing' }, [c]);
  assert.deepEqual([renamed.category, courseCategories(renamed)], ['Science', ['Science', 'Refereeing']]);
});

test('an older course keeps its one category', () => {
  assert.deepEqual(coursePlacements({ category: 'Science', subcategory: 'Degree', subcategoryId: 'level-degree' }), [{ category: 'Science', subcategories: [degree] }]);
  assert.deepEqual(coursePlacements({ category: 'Science', placements: [] }), [{ category: 'Science', subcategories: [] }]);
  assert.deepEqual(coursePlacements({}), []);
});

test('"All Education Levels" stands alone', () => {
  assert.deepEqual(toggleSubcategory([primary, degree], everyone), [everyone]);
  assert.deepEqual(toggleSubcategory([everyone], degree), [degree]);
  assert.deepEqual(toggleSubcategory([primary, degree], degree), [primary]);
});

test('level buttons count each course once, and stay away when they would change nothing', () => {
  const list = [
    course({ id: '1', ...placementFields([{ category: 'Science', subcategories: [degree, primary] }]) }),
    course({ id: '2', ...placementFields([{ category: 'Science', subcategories: [everyone] }]) }),
    course({ id: '3', ...placementFields([{ category: 'Science', subcategories: [degree] }]) }),
    course({ id: '4', ...placementFields([{ category: 'Science', subcategories: [] }]) }),
  ];
  assert.deepEqual(levelTabs(list, science), [{ name: primary.name, count: 2 }, { name: 'Degree', count: 3 }]);
  assert.deepEqual(levelTabs([list[1]], science), []);
  assert.deepEqual(levelTabs([list[0]], science), []);
});
