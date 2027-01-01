import { callFunction } from '../backend/supabase/repository';

/** The final assessment of a module. The rules are in the database (20261231000077_final_assessment.sql, and by year in 20270101000081_final_years.sql). */
export const FINAL_MARKS = 60;
export const FINAL_MINUTES = 120;
export const FINAL_BANK = { a: 40, b: 8 };
export const FINAL_PAPER = { a: 20, b: 4 };
export const GATE_OF = 40;

export interface FinalQuestion {
  id: string;
  section: 'A' | 'B';
  question: string;
  options?: string[];
}
export type FinalAnswers = Record<string, number | string>;

export interface FinalPaper {
  id: string;
  moduleId: string;
  attempt: number;
  state: 'open' | 'handed_in' | 'approved' | 'void';
  startedAt: string;
  endsAt: string;
  handedInAt?: string;
  secondsLeft?: number;
  questions?: FinalQuestion[];
  answers?: FinalAnswers;
  /** The questions whose answers the learner explains afterwards. */
  talk?: string[];
  talkLink?: string;
  comment?: string;
  marks?: number;
  marksA?: number;
  lines?: { question: string; marks: number; comment?: string }[];
}

export interface ModuleFinal {
  moduleId: string;
  /** Why no new paper can start. Nothing when it can. */
  block?: string;
  papers: FinalPaper[];
  result: {
    lines?: Partial<Record<'quiz' | 'assignment' | 'exercise', { marks: number; of: number }>>;
    coursework?: number;
    project?: number;
    final?: number;
    soFar: number;
    needed: number;
    isOpen: boolean;
    waits: boolean;
    percent?: number;
  };
}

export interface BankQuestion extends FinalQuestion {
  correct?: number;
  /** Section A: why the answer is right. Section B: the marking guide. */
  note?: string;
  isApproved: boolean;
  canChange: boolean;
}

export interface QuestionCount { a: number; b: number; waiting: number }
/** The questions of one module: the examination year in use, and how many every year has. */
export interface ModuleYears { inUse?: number | null; years: (QuestionCount & { year: number })[] }

/** The examination year that it is now in Uganda. */
export const thisExamYear = (now = new Date()): number => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Kampala', year: 'numeric' }).format(now));
export const countOfYear = (m: ModuleYears | undefined, year: number): QuestionCount => m?.years.find((y) => y.year === year) || { a: 0, b: 0, waiting: 0 };
export const isFullYear = (c: QuestionCount): boolean => c.a >= FINAL_BANK.a && c.b >= FINAL_BANK.b;
/** The years to choose from, newest first: those with questions, the one in use, this year and next year. */
export const examYears = (m: ModuleYears | undefined, now = thisExamYear()): number[] =>
  [...new Set([now + 1, now, ...(m?.inUse ? [m.inUse] : []), ...(m?.years || []).map((y) => y.year)])].sort((x, y) => y - x);

export interface StaffPaper {
  id: string;
  learnerName: string;
  courseId: string;
  courseTitle: string;
  moduleTitle?: string;
  /** The examination year of its questions. */
  examYear?: number;
  attempt: number;
  state: 'handed_in' | 'marked' | 'approved' | 'void';
  handedInAt?: string;
  marksA?: number;
  marks?: number;
  talkOk?: boolean;
  markedByName?: string;
  adminNote?: string;
  needsMeeting?: boolean;
}
export type FinalLines = Record<string, { marks?: number; comment?: string }>;
export interface StaffPaperFull extends StaffPaper {
  questions: (FinalQuestion & { correct?: number; note?: string })[];
  answers: FinalAnswers;
  talk: string[];
  talkLink?: string;
  lines?: FinalLines;
  comment?: string;
  canApprove: boolean;
}

export const finalsService = {
  mine: async (courseId: string) => (await callFunction<ModuleFinal[] | null>('my_finals', { p_course_id: courseId })) || [],
  start: (courseId: string, moduleId: string) => callFunction<FinalPaper>('start_final', { p_course_id: courseId, p_module_id: moduleId }),
  save: (id: string, answers: FinalAnswers, done = false) => callFunction<FinalPaper>('save_final', { p_id: id, p_answers: answers, p_done: done }),
  sendTalk: (id: string, link: string) => callFunction<void>('send_final_talk', { p_id: id, p_link: link }),

  questions: async (courseId: string, moduleId: string, year: number) => (await callFunction<BankQuestion[] | null>('final_questions', { p_course_id: courseId, p_module_id: moduleId, p_year: year })) || [],
  counts: async (courseId: string) => (await callFunction<Record<string, ModuleYears> | null>('final_question_counts', { p_course_id: courseId })) || {},
  saveQuestion: (courseId: string, moduleId: string, year: number, q: Partial<BankQuestion>) =>
    callFunction<string>('save_final_question', { p_course_id: courseId, p_module_id: moduleId, p_question: { id: q.id || '', year, section: q.section, question: q.question, options: q.options, correct: q.correct, note: q.note || '' } }),
  deleteQuestion: (id: string) => callFunction<void>('delete_final_question', { p_id: id }),
  approveQuestions: (courseId: string, moduleId: string, year: number) => callFunction<number>('approve_final_questions', { p_course_id: courseId, p_module_id: moduleId, p_year: year }),
  copyYear: (courseId: string, moduleId: string, from: number, to: number) => callFunction<number>('copy_final_year', { p_course_id: courseId, p_module_id: moduleId, p_from: from, p_to: to }),
  useYear: (courseId: string, moduleId: string, year: number) => callFunction<void>('use_final_year', { p_course_id: courseId, p_module_id: moduleId, p_year: year }),

  papers: async () => (await callFunction<StaffPaper[] | null>('final_papers')) || [],
  paper: (id: string) => callFunction<StaffPaperFull>('final_paper', { p_id: id }),
  mark: (id: string, lines: FinalLines, talkOk: boolean, comment: string) => callFunction<void>('mark_final', { p_id: id, p_lines: lines, p_talk_ok: talkOk, p_comment: comment }),
  approve: (id: string, ok: boolean, note = '') => callFunction<void>('approve_final', { p_id: id, p_ok: ok, p_note: note }),
  permit: (id: string) => callFunction<void>('permit_final', { p_id: id }),
};

/** "1:59:58" */
export const clock = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export const isAnswered = (q: FinalQuestion, answers: FinalAnswers): boolean => (q.section === 'A' ? typeof answers[q.id] === 'number' : Boolean(String(answers[q.id] ?? '').trim()));
