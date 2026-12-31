import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isModuleFinished } from '../src/utils/studyParts';
import type { LearningMaterial, Lesson, Progress, Submission } from '../src/types';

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
