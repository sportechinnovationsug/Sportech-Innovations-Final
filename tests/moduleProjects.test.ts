import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PROJECT_MARKING, PROJECT_MARKS, PROJECTS_PER_MODULE, moduleProject, projectContent, projectsOf, readProject } from '../src/utils/moduleProjects';
import { courseModuleTasks, isModuleFinished, moduleTask } from '../src/utils/studyParts';
import type { Course, LearningMaterial, Lesson, Progress, Submission } from '../src/types';

const mat = (id: string, more: Partial<LearningMaterial> = {}) =>
  ({ id, courseId: 'c', moduleId: 'm', type: 'project', title: id, content: '', publicationStatus: 'published', approvalStatus: 'approved', isGradable: true, createdAt: `2026-01-0${id.at(-1)}`, ...more }) as LearningMaterial;
const five = [3, 1, 2, 5, 4].map((n) => mat(`p${n}`));
const lessons = [{ id: 'l', courseId: 'c', moduleId: 'm' }] as Lesson[];
const progress = [{ lessonId: 'l', completionStatus: 'completed' }] as Progress[];
const sub = (id: string) => ({ id: `s${id}`, materialId: id, userId: 'u' }) as Submission;
const course = { id: 'c', modules: [{ id: 'm', title: 'M', year: 'Year 1', semester: 'Semester 1' }] } as unknown as Course;
const input = { courseId: 'c', lessons, progress, materials: five, submissions: [] as Submission[], userId: 'u' };

test('the three parts of a project come back as they were typed', () => {
  const p = { situation: 'A shop needs records.', make: '- **Spreadsheet:** a list\n- A chart', handIn: '- One link' };
  assert.deepEqual(readProject(projectContent(p)), p);
  assert.equal(readProject('Only a text').situation, 'Only a text');
});

test('learners choose only when all five projects are there', () => {
  assert.equal(moduleProject('m', { ...input, materials: five.slice(1) }), null);
  assert.equal(moduleProject('m', { ...input, materials: [...five.slice(1), mat('p3', { publicationStatus: 'draft', approvalStatus: 'pending_approval' })] }), null);
  const p = moduleProject('m', { ...input, choices: ['p2'] })!;
  assert.deepEqual(p.projects.map((x) => x.id), ['p1', 'p2', 'p3', 'p4', 'p5']);
  assert.equal(p.chosen?.id, 'p2');
  assert.equal(p.isDone, false);
  assert.equal(moduleProject('m', { ...input, submissions: [sub('p4')], choices: ['p2'] })!.chosen?.id, 'p4', 'what was handed in counts');
  assert.equal(projectsOf([...five, mat('p6', { approvalStatus: 'rejected' })], 'c', 'm').length, 5);
});

test('one project of the five is one task, and it is needed to finish the module', () => {
  assert.equal(moduleTask('m', input), null, 'a project is not in the module assessment');
  assert.deepEqual(courseModuleTasks(course, input), { total: 1, done: 0 });
  assert.equal(isModuleFinished('m', input), false);
  assert.deepEqual(courseModuleTasks(course, { ...input, submissions: [sub('p4')] }), { total: 1, done: 1 });
  assert.equal(isModuleFinished('m', { ...input, submissions: [sub('p4')] }), true);
  assert.equal(isModuleFinished('m', { ...input, materials: five.slice(1) }), true, 'projects that are not ready stop nobody');
});

test('the marks add up, and the database uses the same number of projects', () => {
  assert.equal(PROJECT_MARKING.reduce((n, m) => n + m.marks, 0), PROJECT_MARKS);
  const sql = readFileSync(new URL('../supabase/migrations/20261231000074_module_projects.sql', import.meta.url), 'utf8');
  assert.equal(PROJECTS_PER_MODULE, 5);
  assert.ok(sql.includes('m.id <> new.id) >= 5') && sql.includes('m.module_id) < 5'));
});
