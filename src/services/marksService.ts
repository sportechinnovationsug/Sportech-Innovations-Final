import { callFunction } from '../backend/supabase/repository';

/** The marks of the signed-in learner in one course (20261231000078_my_marks.sql). Only approved marks are in them. */
export type TodoKind = 'quiz' | 'assignment' | 'exercise' | 'project';

export interface ModuleMark {
  /** Nothing for a part that stands in no module. */
  id?: string;
  number: string;
  title: string;
  code?: string;
  /** "Year 1, Semester 1" */
  term?: string;
  marking: 'parts' | 'whole' | 'training' | 'average';
  state: 'passed' | 'retake' | 'going' | 'empty' | 'closed';
  percent?: number;
  letter: string;
  gradePoint?: number;
  retaken?: boolean;
  waits: number;
  /** Work that an educator sent back. */
  again: number;
  todo: Partial<Record<TodoKind, number>>;
  marks?: {
    lines?: Partial<Record<'quiz' | 'assignment' | 'exercise', { marks: number; of: number }>>;
    coursework?: number;
    project?: number;
    final?: number;
    soFar: number;
    needed: number;
    isOpen: boolean;
  };
  finalReady?: boolean;
  finalBlock?: string;
}

export interface CourseMarks {
  scheme: 'average' | 'full';
  percent?: number;
  gpa?: number;
  standing?: string;
  /** How many modules have a result. */
  marked: number;
  terms: { term: string; gpa: number }[];
  modules: ModuleMark[];
}

export const marksService = {
  mine: (courseId: string) => callFunction<CourseMarks | null>('my_marks', { p_course_id: courseId }),
};

const WORDS: Record<TodoKind, [string, string]> = { quiz: ['quiz', 'quizzes'], assignment: ['assignment', 'assignments'], exercise: ['exercise', 'exercises'], project: ['project', 'projects'] };
const listed = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);

/** What the learner can do next in a module, in short sentences. */
export function nextSteps(m: ModuleMark): string[] {
  if (m.state === 'closed') return ['This module is not yours yet. Pay for it to begin.'];
  if (m.state === 'empty') return ['There is no work with marks in this module yet.'];
  const steps: string[] = [];
  if (m.again) steps.push(m.again === 1 ? 'One piece of work came back to you. Improve it and hand it in again.' : `${m.again} pieces of work came back to you. Improve them and hand them in again.`);
  const todo = (['quiz', 'assignment', 'exercise', 'project'] as TodoKind[]).filter((k) => m.todo[k]).map((k) => k === 'project' && m.marking === 'training' ? 'your industrial training' : `${m.todo[k]} ${WORDS[k][m.todo[k] === 1 ? 0 : 1]}`);
  if (todo.length) steps.push(`Still to do: ${listed(todo)}.`);
  if (m.waits) steps.push(m.waits === 1 ? 'One piece of work is being marked.' : `${m.waits} pieces of work are being marked.`);
  if (m.marking === 'parts' && m.marks && m.state !== 'passed') {
    if (!m.finalReady) steps.push('The final assessment is not ready yet.');
    else if (!m.marks.isOpen) steps.push(`The final assessment opens with ${m.marks.needed} marks. You have ${m.marks.soFar}.`);
    else if (m.finalBlock) steps.push(m.finalBlock);
    else steps.push(m.state === 'retake' ? 'You can take the final assessment again.' : 'You can take the final assessment now.');
  } else if (m.state === 'retake') steps.push('You need 50% to pass. Talk with your educator about the retake.');
  return steps;
}

/** The modules in groups of one semester, in the order of the course. */
export function marksByTerm(marks: CourseMarks): { term: string; gpa?: number; modules: ModuleMark[] }[] {
  const groups: { term: string; gpa?: number; modules: ModuleMark[] }[] = [];
  for (const m of marks.modules) {
    const term = m.term || '';
    let group = groups.find((g) => g.term === term);
    if (!group) groups.push((group = { term, gpa: marks.terms.find((t) => t.term === term)?.gpa, modules: [] }));
    group.modules.push(m);
  }
  return groups;
}
