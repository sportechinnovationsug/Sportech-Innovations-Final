import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TopicTasks, taskState } from '../src/components/education/TopicTasks';
import type { LearningMaterial, Submission, UnitExercise } from '../src/types';

const task = (part: Partial<LearningMaterial>) => ({ id: 'a', courseId: 'c', title: 'Work', description: '', content: '', totalPoints: 20, publicationStatus: 'published', createdAt: '', ...part }) as LearningMaterial;
const sent = (part: Partial<Submission>) => ({ id: 's', materialId: 'a', userId: 'u', score: 7, maxScore: 10, status: 'pending', ...part }) as Submission;

test('a learner reads in plain words where a task stands', () => {
  assert.equal(taskState(undefined), null);
  assert.deepEqual(taskState(sent({})), { text: 'Handed in', isDone: true });
  assert.deepEqual(taskState(sent({ status: 'graded' })), { text: 'Marked: 7 of 10', isDone: true });
  assert.equal(taskState(sent({ status: 'graded', gradeApprovalStatus: 'pending_approval' }))?.text, 'Handed in', 'no marks before they are approved');
  assert.equal(taskState(sent({ status: 'revision_requested' }))?.isDone, false);
});

test('the quiz of a topic stands before its assignment, and exercises before both', () => {
  const html = renderToStaticMarkup(React.createElement(TopicTasks, {
    exercises: [{ id: 'e', title: 'Find the parts', instructions: '1. Look.' }] as UnitExercise[],
    tasks: [task({ id: 'a', type: 'assignment', title: 'The assignment' }), task({ id: 'q', type: 'quiz', title: 'The quiz', totalPoints: 10, quizData: { questions: [{ id: '1', question: 'Q', options: ['A'], points: 1 }] as never } })],
    submissions: [], isStaff: false, isExerciseDone: () => true, doneButton: () => null, onOpen: () => {}, onMedia: () => {},
  }));
  const at = ['Practise what you read', 'Find the parts', 'Done', 'Show what you know', 'The quiz', '1 question, 10 marks', 'The assignment'].map((t) => html.indexOf(t));
  assert.ok(at.every((n, i) => n >= 0 && (!i || n > at[i - 1])), at.join());
});

test('the window of a quiz stays open with the result, also when it was opened from the dashboard', () => {
  const page = readFileSync(new URL('../src/pages/LearnerDashboardPage.tsx', import.meta.url), 'utf8');
  assert.match(page, /if \(activeMaterialToSubmit\.type !== 'quiz'\) setActiveMaterialToSubmit\(null\)/);
});
