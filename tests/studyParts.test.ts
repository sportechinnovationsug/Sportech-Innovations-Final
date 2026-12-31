import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseModuleTasks, moduleTask, modulesWithParts, noteParts, noteSeconds, unitChecklist } from '../src/utils/studyParts';
import { placeProblem, type MaterialPlace } from '../src/components/educator/MaterialPlacePicker';
import type { Course, LearningMaterial, Lesson, Progress, Submission } from '../src/types';

const lesson = (x: Partial<Lesson>): Lesson => ({ id: 'l1', courseId: 'c', title: 'Part', description: '', content: '', contentType: 'article', sortOrder: 1, estimatedDuration: '', publicationStatus: 'published', ...x });
const mat = (x: Partial<LearningMaterial>): LearningMaterial => ({ id: 'm', courseId: 'c', title: 'M', description: '', type: 'document', content: '', totalPoints: 0, publicationStatus: 'published', createdAt: '', ...x });

test('the notes stand in the sub-topics, or in a topic that has none, with their numbers', () => {
  const l = lesson({ topics: [
    { id: 't1', title: 'One', content: '', subtopics: [{ id: 's1', title: 'A', content: 'text' }, { id: 's2', title: 'B', content: ' ' }, { id: 's3', title: 'C', content: 'text' }] },
    { id: 't2', title: 'Two', content: 'text' },
    { id: 't3', title: 'Empty', content: '' },
  ] });
  assert.deepEqual(noteParts(l, '1.2').map((p) => [p.id, p.number, p.topicId]), [['l1:s1', '1.2.1.1', 't1'], ['l1:s3', '1.2.1.3', 't1'], ['l1:t2', '1.2.2', 't2']]);
});

test('a sub-module with only titles is empty, and everything that is written in it counts', () => {
  assert.equal(unitChecklist(lesson({ topics: [{ id: 't', title: 'T', subtopics: [{ id: 's', title: 'S' }] }] }), []).isEmpty, true);
  assert.equal(unitChecklist(lesson({ links: [{ id: 'x', title: 'x', url: 'https://a.b' }] as never }), []).isEmpty, true, 'a link alone is extra reading');
  const full = unitChecklist(
    lesson({ content: 'intro', exercises: [{ id: 'e', title: 'E', instructions: 'do' }], quizQuestions: [{ id: 'q', question: 'Q', options: [], correctOptionIndex: 0 }], videos: [{ id: 'v', title: 'V', url: 'u' }] }),
    [mat({ id: 'doc' }), mat({ id: 'au', type: 'audio' }), mat({ id: 'test', type: 'test', isGradable: true })]
  );
  assert.deepEqual([full.readings, full.videos, full.audios, full.practice, full.assessments.map((a) => a.id), full.isEmpty], [['l1:text', 'doc'], ['v'], ['au'], ['l1:ex:e', 'l1:quiz'], ['test'], false]);
});

test('the shortest reading time follows the length', () => {
  assert.equal(noteSeconds('one two'), 10);
  assert.equal(noteSeconds('word '.repeat(400)), 60);
  assert.equal(noteSeconds('word '.repeat(90000)), 600);
});

const course = { id: 'c', modules: [{ id: 'one', title: 'One', year: 'Year 1', semester: 'Semester 1' }, { id: 'p', title: 'Project', year: 'Year 1', semester: 'Semester 1', direct: true }] } as unknown as Course;
const lessons = [lesson({ id: 'a', moduleId: 'one' }), lesson({ id: 'b', moduleId: 'one' }), lesson({ id: 'p1', moduleId: 'p' })];
const whole = mat({ id: 'mt', type: 'test', isGradable: true, moduleId: 'one' });
const done = (...ids: string[]) => ids.map((lessonId) => ({ lessonId, completionStatus: 'completed' }) as Progress);

test('the assessment of a whole module opens after its last sub-module, and counts for the end of the course', () => {
  const state = (progress: Progress[], submissions: Submission[] = []) => moduleTask('one', { courseId: 'c', lessons, progress, materials: [whole], submissions, userId: 'u' });
  assert.equal(state(done('a'))?.isOpen, false);
  assert.equal(state(done('a', 'b'))?.isOpen, true);
  assert.equal(state(done('a', 'b'))?.isDone, false);
  const sent = [{ materialId: 'mt', userId: 'u' } as Submission];
  assert.equal(state(done('a', 'b'), sent)?.isDone, true);
  assert.equal(moduleTask('p', { courseId: 'c', lessons, progress: [], materials: [whole], submissions: [] }), null);
  assert.deepEqual(courseModuleTasks(course, { courseId: 'c', lessons, materials: [whole], submissions: [], userId: 'u' }), { total: 1, done: 0 });
  assert.equal(unitChecklist(lessons[0], [whole].filter((m) => m.lessonId === 'a')).isEmpty, true, 'it is not inside a sub-module');
  assert.deepEqual(modulesWithParts(lessons, course).map((m) => m.module.id), ['one']);
});

test('the form asks for the right place', () => {
  const p = (x: Partial<MaterialPlace>): MaterialPlace => ({ covers: 'part', moduleId: '', lessonId: '', topicId: '', topicTitle: '', subtopicId: '', subtopicTitle: '', ...x });
  assert.match(placeProblem(p({}), false, 0, 0), /Choose the sub-module/);
  assert.match(placeProblem(p({ lessonId: 'a' }), false, 3, 0), /topic/);
  assert.match(placeProblem(p({ lessonId: 'a', topicId: 't' }), false, 3, 2), /sub-topic/);
  assert.equal(placeProblem(p({ lessonId: 'a', topicId: 't', subtopicId: 's' }), false, 3, 2), '');
  assert.equal(placeProblem(p({ lessonId: 'a' }), true, 3, 2), '', 'an assessment covers the whole sub-module');
  assert.match(placeProblem(p({ covers: 'module' }), true, 0, 0), /Choose the module/);
  assert.equal(placeProblem(p({ covers: 'module', moduleId: 'one' }), true, 0, 0), '');
});
