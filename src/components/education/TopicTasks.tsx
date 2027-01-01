import React, { useState } from 'react';
import { BookOpen, Check, CheckCircle2, ChevronDown, FileCheck, HelpCircle } from 'lucide-react';
import { useReadingLook } from '../../hooks/useReadingLook';
import type { LearningMaterial, Submission, UnitExercise } from '../../types';
import { isGradeApprovedForLearner, isGradeRevisionApproved } from '../../utils/approvalHelpers';
import { safeFormatDate } from '../../utils/safeHelpers';
import { NoteText } from './NoteText';

/** The text of a task, with its steps and tables, in the letters and colours that the reader chose for the notes. */
export const TaskText: React.FC<{ text?: string }> = ({ text }) => {
  const [look] = useReadingLook();
  return text?.trim() ? <NoteText text={text} look={look} /> : null;
};

const KIND: Record<string, string> = { quiz: 'Quiz', test: 'Test', project: 'Project', assignment: 'Assignment', question: 'Question' };

/** Where a learner stands with one task, in plain words. */
export function taskState(sub: Submission | undefined): { text: string; isDone: boolean } | null {
  if (!sub) return null;
  if (isGradeApprovedForLearner(sub)) return { text: `Marked: ${sub.score} of ${sub.maxScore}`, isDone: true };
  if (isGradeRevisionApproved(sub)) return { text: 'Your educator asked for changes', isDone: false };
  return { text: 'Handed in', isDone: true };
}

const Mark: React.FC<{ text: string; isDone: boolean }> = ({ text, isDone }) => (
  <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[13px] font-semibold ${isDone ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-[#E2E2DC] bg-white text-[#5E6168]'}`}>
    {isDone && <Check className="h-3 w-3" aria-hidden="true" />}
    {text}
  </span>
);

const Row: React.FC<{ id: string; kind: string; title: string; about: string; mark: React.ReactNode; children: React.ReactNode }> = ({ id, kind, title, about, mark, children }) => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <li className="rounded-[14px] border border-[#E2E2DC] bg-white">
      <button type="button" aria-expanded={isOpen} aria-controls={`task-${id}`} onClick={() => setIsOpen(!isOpen)} className="flex min-h-[56px] w-full cursor-pointer items-start gap-3 rounded-[14px] p-3.5 text-left hover:bg-[#F7F7F3]">
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block text-[13px] font-semibold text-[#245BFF]">{kind}</span>
          <span className="block text-[15px] font-bold leading-snug text-black wrap-break-word">{title}</span>
          <span className="flex flex-wrap items-center gap-2 text-[14px] text-[#5E6168]">{about}{mark}</span>
        </span>
        <ChevronDown className={`mt-1 h-5 w-5 shrink-0 text-[#5E6168] transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {isOpen && <div id={`task-${id}`} className="space-y-4 border-t border-[#E2E2DC] p-3.5">{children}</div>}
    </li>
  );
};

/** The exercises of one topic, and its quiz and assignments. They stand under the notes of the topic. */
export const TopicTasks: React.FC<{
  exercises: UnitExercise[];
  tasks: LearningMaterial[];
  submissions: Submission[];
  userId?: string;
  isStaff: boolean;
  isExerciseDone: (exercise: UnitExercise) => boolean;
  /** The button "I have done this exercise", or nothing for staff. */
  doneButton: (exercise: UnitExercise) => React.ReactNode;
  onOpen: (task: LearningMaterial) => void;
  onMedia: (task: LearningMaterial) => void;
}> = ({ exercises, tasks, submissions, userId, isStaff, isExerciseDone, doneButton, onOpen, onMedia }) => {
  const order = ['quiz', 'test', 'question', 'assignment', 'project'];
  const sorted = [...tasks].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  return (
    <div className="space-y-5 border-t border-[#E2E2DC] pt-4">
      {exercises.length > 0 && (
        <section className="space-y-2.5">
          <h6 className="text-[16px] font-bold text-black">Practise what you read</h6>
          <ul className="space-y-2.5">
            {exercises.map((ex) => (
              <Row key={ex.id} id={ex.id} kind="Exercise" title={ex.title} about={ex.expectedDuration || ''} mark={!isStaff && isExerciseDone(ex) ? <Mark text="Done" isDone /> : null}>
                <TaskText text={ex.instructions} />
                {doneButton(ex)}
              </Row>
            ))}
          </ul>
        </section>
      )}
      {sorted.length > 0 && (
        <section className="space-y-2.5">
          <h6 className="text-[16px] font-bold text-black">Show what you know</h6>
          <ul className="space-y-2.5">
            {sorted.map((task) => {
              const isQuiz = task.type === 'quiz';
              const sub = submissions.find((s) => s.materialId === task.id && (!userId || s.userId === userId));
              const state = taskState(sub);
              const questions = task.quizData?.questions?.length || 0;
              const about = [questions ? `${questions} question${questions === 1 ? '' : 's'}` : '', task.isGradable === false ? '' : `${task.totalPoints || 100} marks`, task.dueDate ? `due ${safeFormatDate(task.dueDate, 'en-GB')}` : ''].filter(Boolean).join(', ');
              return (
                <Row key={task.id} id={task.id} kind={KIND[task.type] || 'Task'} title={task.title} about={about} mark={!isStaff && state ? <Mark {...state} /> : null}>
                  <TaskText text={task.content || task.description} />
                  <div className="flex flex-wrap gap-2.5">
                    {!isStaff && (
                      <button
                        type="button"
                        onClick={() => onOpen(task)}
                        className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] px-4 text-[15px] font-semibold ${sub ? 'border border-[#E2E2DC] bg-white text-black hover:bg-[#F3F3EF]' : 'bg-[#245BFF] text-white hover:bg-[#1A46D6]'}`}
                      >
                        {sub ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : isQuiz ? <HelpCircle className="h-4 w-4" aria-hidden="true" /> : <FileCheck className="h-4 w-4" aria-hidden="true" />}
                        {isQuiz ? (sub ? 'Open the quiz again' : 'Take Quiz') : sub ? 'View or hand in again' : 'Submit Task'}
                      </button>
                    )}
                    {task.mediaUrl && (
                      <button type="button" onClick={() => onMedia(task)} className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-[#E2E2DC] bg-white px-4 text-[15px] font-semibold text-black hover:bg-[#F3F3EF]">
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                        Open the file
                      </button>
                    )}
                  </div>
                  {isStaff && <p className="text-[14px] text-[#5E6168]">{isQuiz ? 'Learners take this quiz here. The app marks it.' : 'Learners hand in their work here. You mark it in the Grading Console.'}</p>}
                </Row>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
};
