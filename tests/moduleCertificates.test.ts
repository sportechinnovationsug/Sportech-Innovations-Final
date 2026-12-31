import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ACADEMY_CERTIFICATE_THEMES, certificateWords, isValidCertificateIdFormat } from '../src/utils/certificateConfig';
import { isModuleFinished } from '../src/utils/studyParts';
import type { LearningMaterial, Lesson, Progress, Submission } from '../src/types';

const theme = ACADEMY_CERTIFICATE_THEMES['code-academy'];

test('the certificate of a module says that it is one module, not the course', () => {
  const w = certificateWords(theme, 'ICT Diploma', { moduleTitle: 'Communication Skills', moduleCode: 'TDCH 111', moduleTerm: 'Year 1, Semester 1' });
  assert.equal(w.heading, 'Certificate of Module Completion');
  assert.equal(w.title, 'Communication Skills');
  assert.equal(w.partOf, 'TDCH 111, Year 1, Semester 1\nOne module of the course: ICT Diploma');
  assert.equal(certificateWords(theme, 'ICT Diploma', { moduleTitle: 'M' }).partOf, 'One module of the course: ICT Diploma');
  const course = certificateWords(theme, 'ICT Diploma', null);
  assert.deepEqual([course.title, course.partOf], ['ICT Diploma', '']);
});

test('the number that the database makes is a valid certificate number', () => {
  assert.ok(isValidCertificateIdFormat('SPT-COD-M0A1B2C-0123456789AB'));
});

test('a module is finished when all its parts are complete and its assessment is handed in', () => {
  const lessons = ['a', 'b'].map((id) => ({ id, moduleId: 'one' }) as Lesson);
  const done = (...ids: string[]) => ids.map((lessonId) => ({ lessonId, completionStatus: 'completed' }) as Progress);
  const base = { courseId: 'c', lessons, materials: [] as LearningMaterial[], submissions: [] as Submission[], userId: 'u' };
  assert.equal(isModuleFinished('one', { ...base, progress: done('a') }), false);
  assert.equal(isModuleFinished('one', { ...base, progress: done('a', 'b') }), true);
  const materials = [{ id: 't', courseId: 'c', moduleId: 'one', type: 'test', isGradable: true } as LearningMaterial];
  assert.equal(isModuleFinished('one', { ...base, materials, progress: done('a', 'b') }), false);
  assert.equal(isModuleFinished('one', { ...base, materials, progress: done('a', 'b'), submissions: [{ materialId: 't', userId: 'u' } as Submission] }), true);
  assert.equal(isModuleFinished(undefined, { ...base, progress: [] }), false);
});

test('a transcript lists all parts of a long course, and is offered only when the course is finished', () => {
  assert.match(readFileSync('src/utils/transcriptConfig.ts', 'utf8'), /units\.slice\(0, 400\)/);
  const page = readFileSync('src/pages/LearnerDashboardPage.tsx', 'utf8');
  assert.doesNotMatch(page, /Partial transcript/);
  assert.match(page, /draft\.transcriptType !== 'full'/);
});
