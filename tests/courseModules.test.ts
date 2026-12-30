// Course > module > sub-module > topic > sub-topic, with numbers (owner's wish, 30 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { groupUnitsByYearAndSemester, moveModule, moveUnit, orderedModules, partNumber, unitNumber, unitsInOrder } from '../src/utils/academicStructure';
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
