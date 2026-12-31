import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marksByTerm, nextSteps, type CourseMarks, type ModuleMark } from '../src/services/marksService';

const base: ModuleMark = { id: 'm1', number: '1', title: 'One', term: 'Year 1, Semester 1', marking: 'parts', state: 'going', letter: 'P', waits: 0, again: 0, todo: {}, finalReady: true, marks: { soFar: 11, needed: 16, isOpen: false } };

test('the next steps of a module, in plain sentences', () => {
  assert.deepEqual(nextSteps({ ...base, waits: 1, todo: { quiz: 3, assignment: 1, project: 1 } }), [
    'Still to do: 3 quizzes, 1 assignment and 1 project.', 'One piece of work is being marked.', 'The final assessment opens with 16 marks. You have 11.']);
  assert.deepEqual(nextSteps({ ...base, finalReady: false }), ['The final assessment is not ready yet.']);
  assert.deepEqual(nextSteps({ ...base, marks: { ...base.marks!, isOpen: true } }), ['You can take the final assessment now.']);
  assert.deepEqual(nextSteps({ ...base, state: 'retake', marks: { ...base.marks!, isOpen: true } }), ['You can take the final assessment again.']);
  assert.deepEqual(nextSteps({ ...base, state: 'retake', marks: { ...base.marks!, isOpen: true }, finalBlock: 'Talk first.' }), ['Talk first.']);
  assert.deepEqual(nextSteps({ ...base, state: 'passed' }), [], 'a passed module needs nothing');
  assert.equal(nextSteps({ ...base, marking: 'training', marks: undefined, state: 'retake' }).length, 1);
  assert.deepEqual(nextSteps({ ...base, marking: 'training', marks: undefined, todo: { project: 1 } }), ['Still to do: your industrial training.']);
  assert.match(nextSteps({ ...base, state: 'closed', todo: {} })[0], /not yours yet/);
});

test('modules stand under their semester, with its GPA', () => {
  const marks: CourseMarks = { scheme: 'full', marked: 1, terms: [{ term: 'Year 1, Semester 1', gpa: 4.5 }], modules: [base, { ...base, id: 'm2', number: '2' }, { ...base, id: 'm3', number: '3', term: 'Year 1, Semester 2' }] };
  assert.deepEqual(marksByTerm(marks).map((g) => [g.term, g.gpa, g.modules.length]), [['Year 1, Semester 1', 4.5, 2], ['Year 1, Semester 2', undefined, 1]]);
});
