// Course > module > sub-module > topic > sub-topic, with numbers (owner's wish, 30 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ModuleUnitOptions } from '../src/components/courses/ModuleUnitOptions';
import { courseTerms, groupUnitsByYearAndSemester, moduleHeadings, modulesLabel, moveModule, moveUnit, orderedModules, partNumber, partsLabel, unitNumber, unitsInOrder, wordFor } from '../src/utils/academicStructure';
import { formatUnitLabel } from '../src/utils/unitPricing';
import type { CourseModule, Lesson } from '../src/types';

const mod = (id: string, year: string, semester: string): CourseModule => ({ id, title: id, year, semester });
const unit = (id: string, moduleId?: string, semester = 'Semester 1') => ({ id, title: id, moduleId, year: 'Year 1', semester }) as Lesson;
const course = { modules: [mod('net', 'Year 1', 'Semester 2'), mod('lit', 'Year 1', 'Semester 1'), mod('web', 'Year 2', 'Semester 1'), mod('rep', 'Year 1', 'Semester 1')] };
const units = [unit('lit-1', 'lit'), unit('lit-2', 'lit'), unit('net-1', 'net', 'Semester 2'), unit('rep-1', 'rep')];

test('modules are numbered by year, then semester, then the order the administrator chose', () => {
  assert.deepEqual(orderedModules(course).map((m) => m.id), ['lit', 'rep', 'net', 'web']);
  assert.equal(unitNumber('lit-2', units, course), '1.2');
  assert.equal(unitNumber('rep-1', units, course), '2.1');
  assert.equal(unitNumber('net-1', units, course), '3.1');
  assert.equal(partNumber(partNumber('3.1', 1), 0), '3.1.2.1');
});

test('units are studied in the order of the numbers', () => {
  assert.deepEqual(unitsInOrder(units, course).map((u) => u.id), ['lit-1', 'lit-2', 'rep-1', 'net-1']);
});

test('an empty module shows only to the administrator', () => {
  const count = (o?: { emptyModules: boolean }) => groupUnitsByYearAndSemester(units, course, o).flatMap((y) => y.semesters.flatMap((s) => s.modules)).length;
  assert.equal(count(), 3);
  assert.equal(count({ emptyModules: true }), 4);
});

test('a course without modules looks as before', () => {
  const [year] = groupUnitsByYearAndSemester([unit('a'), unit('b', undefined, 'Semester 2')], {});
  assert.deepEqual(year.semesters.map((s) => s.units.map((u) => u.number)), [['1'], ['2']]);
  assert.equal(unitNumber('b', [unit('a'), unit('b')], {}), '2');
  assert.equal(partNumber('', 0), '1');
});

test('a unit whose module is gone is still shown', () => {
  const groups = groupUnitsByYearAndSemester([unit('x', 'deleted')], course).flatMap((y) => y.semesters.flatMap((s) => s.modules));
  assert.equal(groups[0].module, null);
  assert.equal(groups[0].units[0].unit.id, 'x');
});

test('moving stays inside the semester and inside the module', () => {
  assert.deepEqual(moveModule(course, 'rep', -1).map((m) => m.id), ['rep', 'lit', 'net', 'web']);
  assert.deepEqual(moveModule(course, 'rep', 1).map((m) => m.id), ['lit', 'rep', 'net', 'web']);
  assert.deepEqual(moveUnit(units, course, 'lit-1', 1).map((u) => u.id), ['lit-2', 'lit-1', 'rep-1', 'net-1']);
  assert.deepEqual(moveUnit(units, course, 'lit-2', 1).map((u) => u.id), ['lit-1', 'lit-2', 'rep-1', 'net-1']);
});

test('a unit can be saved without an educator, and a failed save keeps the window open', () => {
  const modal = fs.readFileSync('src/components/admin/CourseUnitContentModal.tsx', 'utf8');
  assert.doesNotMatch(modal, /must be assigned to an instructor/);
  assert.doesNotMatch(modal, /Comprehensive instructional text/);
  assert.match(modal, /is not saved yet/);
  assert.match(fs.readFileSync('src/pages/AdminPage.tsx', 'utf8'), /so nothing that was typed is lost\.\s+throw err;/);
});

test('a module can hold its topics directly', () => {
  const mixed = { modules: [mod('lit', 'Year 1', 'Semester 1'), { ...mod('project', 'Year 1', 'Semester 1'), direct: true }] };
  const list = [unit('lit-1', 'lit'), unit('lit-2', 'lit'), unit('plan', 'project')];
  assert.equal(unitNumber('plan', list, mixed), '2');
  assert.equal(partNumber(unitNumber('plan', list, mixed), 0), '2.1');
  assert.equal(modulesLabel(list, mixed), '2 modules');
  assert.equal(partsLabel(3, mixed), '3 sub-modules');
  assert.equal(partsLabel(1, { modules: [{ ...mod('a', 'Year 1', 'Semester 1'), direct: true }] }), '1 module');
  // With two of them inside, they are sub-modules after all: no two things may have the same number.
  const two = [...list, unit('plan-2', 'project')];
  assert.deepEqual([unitNumber('plan', two, mixed), unitNumber('plan-2', two, mixed)], ['2.1', '2.2']);
});

test('labels use the number of the course', () => {
  assert.equal(formatUnitLabel(4, 'Plan', '2'), 'Module 2: Plan');
  assert.equal(formatUnitLabel(4, 'Networks', '2.1'), '2.1 Networks');
  assert.equal(formatUnitLabel(4, 'Loose', '–'), 'Loose');
  assert.equal(formatUnitLabel(4, 'Old'), 'Module 5: Old');
});

test('no screen says "unit" to people any more', () => {
  const files = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const found = files('src').filter((f) => f.endsWith('.tsx') && !/shop/i.test(f)).flatMap((f) => fs.readFileSync(f, 'utf8').split('\n').filter((l) => />[^<>{}=]*\b[Uu]nits?\b[^<>{}=]*</.test(l)).map((l) => `${f}: ${l.trim()}`));
  assert.deepEqual(found, []);
});

test('the label of a course covers all its modules', () => {
  assert.equal(courseTerms(course), 'Year 1 to Year 2');
  assert.equal(courseTerms({ year: 'Year 1', semester: 'Semester 1', modules: course.modules.slice(0, 2) }), 'Year 1');
  assert.equal(courseTerms({ modules: [mod('a', 'Year 2', 'Semester 1')] }), 'Year 2, Semester 1');
  assert.equal(courseTerms({ year: 'Year 1', semester: 'Semester 2' }), 'Year 1, Semester 2');
  assert.equal(courseTerms({}), '');
});

test('a plain list shows the name of each module once, above its first sub-module', () => {
  assert.deepEqual(moduleHeadings(units, course), { 'lit-1': 'Module 1: lit', 'rep-1': 'Module 2: rep', 'net-1': 'Module 3: net' });
  // A module with topics only names itself in its own row.
  assert.equal(moduleHeadings([unit('plan', 'project')], { modules: [{ ...mod('project', 'Year 1', 'Semester 1'), direct: true }] }).plan, '');
  assert.equal(moduleHeadings([...units, unit('loose')], course).loose, 'Not in a module');
  // A course without modules looks as before.
  assert.deepEqual(Object.values(moduleHeadings([unit('a'), unit('b')], {})).filter(Boolean), []);
  assert.deepEqual([wordFor('1.2'), wordFor('4')], ['sub-module', 'module']);
});

test('drop-down lists put sub-modules under the name of their module', () => {
  const html = (c: object, list: Lesson[]) => renderToStaticMarkup(createElement('select', null, createElement(ModuleUnitOptions, { units: list, course: c })));
  const out = html(course, units);
  assert.match(out, /<optgroup label="Module 1: lit"><option value="lit-1">1\.1 lit-1<\/option><option value="lit-2">1\.2 lit-2<\/option><\/optgroup>/);
  assert.equal(out.match(/<option /g)?.length, units.length);
  assert.doesNotMatch(html({}, [unit('a')]), /optgroup/);
  for (const f of ['educator/LearningMaterialModal', 'educator/CourseSuggestionsTab', 'live/LiveLectureClassroomModal', 'admin/LiveLecturesTab', 'admin/CourseInteractionsTab'])
    assert.match(fs.readFileSync(`src/components/${f}.tsx`, 'utf8'), /<ModuleUnitOptions /, f);
});
