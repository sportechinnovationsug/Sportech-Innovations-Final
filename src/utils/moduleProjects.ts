import type { LearningMaterial, ProjectMarkingSheet, Submission } from '../types';

/**
 * The project of a module (owner's rule, 31 Dec 2026): in every course the educator or an administrator enters five
 * projects for each module, about real work that fits the module, and the learner chooses one. The database keeps to the
 * same number (choose_project, guard_module_project).
 */
export const PROJECTS_PER_MODULE = 5;
export const PROJECT_MARKS = 20;

/** What every project tells the learner. It is kept as one text with headings, so it reads well everywhere. */
export interface ProjectText {
  situation: string;
  make: string;
  handIn: string;
}
export const PROJECT_PARTS: { key: keyof ProjectText; heading: string; hint: string }[] = [
  { key: 'situation', heading: 'The situation', hint: 'Who needs this, and what is their problem? Use a real place of work, such as a shop, a school or a sports club.' },
  { key: 'make', heading: 'What to make', hint: 'The things the learner makes. Begin each one on a new line with "- ".' },
  { key: 'handIn', heading: 'What to hand in', hint: 'The files, and a short report. Begin each one on a new line with "- ".' },
];

export const projectContent = (p: ProjectText): string => PROJECT_PARTS.map((x) => `### ${x.heading}\n${p[x.key].trim()}`).join('\n\n');

/** The three parts of a text. A text that was not written in the form goes to the first part, so nothing is lost. */
export function readProject(content: string | undefined): ProjectText {
  const out: ProjectText = { situation: '', make: '', handIn: '' };
  let at: keyof ProjectText = 'situation';
  for (const line of (content || '').split('\n')) {
    const part = PROJECT_PARTS.find((p) => line.trim() === `### ${p.heading}`);
    if (part) at = part.key;
    else out[at] += `${line}\n`;
  }
  PROJECT_PARTS.forEach((p) => (out[p.key] = out[p.key].trim()));
  return out;
}

export type MarkingKey = keyof ProjectMarkingSheet['lines'];
interface MarkingLine {
  key: MarkingKey;
  label: string;
  marks: number;
  name: string;
  full: string;
  half: string;
  none: string;
  /** Who gives these marks, when it is not always the educator. */
  by?: string;
}

/** How the 20 marks are given. The learner sees `label` before choosing; the educator sees the rest while marking. The database has the same lines (private.marking_line). */
export const PROJECT_MARKING: MarkingLine[] = [
  { key: 'plan', label: 'You understood the need and made a plan', marks: 3, name: 'Need and plan', full: 'A real need, described after talking to the person who has it, with clear steps', half: 'The need is general; the plan has gaps', none: 'No need or plan' },
  { key: 'skills', label: 'You used the skills of this module well', marks: 7, name: 'Skills of the module', full: 'The right tools from the module, used correctly throughout', half: 'Tools used with several mistakes or only at a basic level', none: 'Tools missing or wrong' },
  { key: 'work', label: 'The finished work is complete and tidy', marks: 4, name: 'Finished work', full: 'Complete, tidy and ready to use', half: 'Usable after corrections', none: 'Cannot be used' },
  { key: 'proof', label: 'You show that it is your own work', marks: 2, name: 'Proof of own work', full: 'Photos, drafts or screenshots of the steps, and sources named', half: 'Some proof', none: 'None' },
  { key: 'report', label: 'Your report is clear', marks: 2, name: 'Written report', full: 'Clear, one or two pages, with what was learned', half: 'Unclear or incomplete', none: 'None' },
  { key: 'talk', label: 'You explain it in a 3-minute video or call', marks: 2, name: 'Explanation', full: 'Explains the work and answers two questions', half: 'Explains only part of it', none: 'Cannot explain it' },
];
export const LATE_MARKS = 2;

const WORKPLACE = 'From your supervisor at the workplace';
const EDUCATOR = 'From your educator at Sportech';
/**
 * Industrial training: 100 marks, as Ugandan institutions give them. The seven lines are those of the national syllabus.
 * The workplace gives 40 marks on its signed form; the educator gives 45 after the logbook, the form and two talks, and 15 for the report.
 */
export const TRAINING_MARKING: MarkingLine[] = [
  { key: 'attendance', by: WORKPLACE, label: 'You are there every working day', marks: 10, name: 'Attendance', full: 'Every day, or excused in time', half: 'Several days missing without a good reason', none: 'Hardly ever there, or no signed form' },
  { key: 'time', by: WORKPLACE, label: 'You come on time and finish on the agreed day', marks: 10, name: 'Time management', full: 'Always on time, tasks ready when agreed', half: 'Often late', none: 'No care about time, or no signed form' },
  { key: 'discipline', by: WORKPLACE, label: 'You follow the rules and work safely', marks: 10, name: 'Discipline and safety', full: 'Follows rules, uses tools with care, protects people and data', half: 'Had to be reminded', none: 'Dangerous or dishonest, or no signed form' },
  { key: 'initiative', by: WORKPLACE, label: 'You see what is needed and bring your own ideas', marks: 10, name: 'Initiative and innovation', full: 'The chosen improvement is done and used', half: 'Good questions, but no idea carried out', none: 'Waits for orders, or no signed form' },
  { key: 'performance', by: EDUCATOR, label: 'Your logbook shows good work with others, every week', marks: 25, name: 'Work performance and involvement', full: 'Complete signed logbook, good work, and the supervisor confirms it', half: 'Logbook with gaps, or works only when told', none: 'No signed logbook' },
  { key: 'skills', by: EDUCATOR, label: 'You can do your tasks alone, and explain them', marks: 20, name: 'Practical skills', full: 'At least five kinds of tasks alone, one shown and explained', half: 'Needs help with most, or explains only a part', none: 'Cannot show or explain a task' },
  { key: 'report', by: EDUCATOR, label: 'Your report is complete and clear', marks: 15, name: 'Written report', full: 'All chapters, with numbers, pictures and recommendations', half: 'Parts are missing or unclear', none: 'No report' },
];

/** The sheet, more than once as large for a project of 100 marks. */
export const markingLines = (maxScore: number, kind: ProjectMarkingSheet['kind'] = 'project') =>
  kind === 'training' ? TRAINING_MARKING.map((l) => ({ ...l, marks: (l.marks * maxScore) / 100 })) : PROJECT_MARKING.map((l) => ({ ...l, marks: (l.marks * maxScore) / PROJECT_MARKS }));

/** The sum of a sheet, as the database adds it up (private.marking_total). */
export function markingTotal(sheet: ProjectMarkingSheet, maxScore: number): number {
  const sum = markingLines(maxScore, sheet.kind).reduce((n, l) => n + (sheet.lines[l.key]?.marks ?? 0), 0);
  return Math.max(0, sum - (sheet.late ? (LATE_MARKS * maxScore) / PROJECT_MARKS : 0));
}

/** The first thing that is wrong with a sheet, in plain words. Empty when it is right. */
export function markingProblem(sheet: ProjectMarkingSheet, maxScore: number, mustBeComplete: boolean): string {
  for (const l of markingLines(maxScore, sheet.kind)) {
    const m = sheet.lines[l.key]?.marks;
    if (m === undefined) {
      if (mustBeComplete) return `Give marks for “${l.name}”. Use 0 when there is nothing.`;
    } else if (!Number.isFinite(m) || m < 0 || m > l.marks) return `“${l.name}” can have 0 to ${l.marks} marks.`;
    else if (m * 2 !== Math.floor(m * 2)) return `“${l.name}”: use whole or half marks, such as 2 or 2.5.`;
  }
  return '';
}

export const isModuleProject = (m: Pick<LearningMaterial, 'type' | 'moduleId'>): boolean => m.type === 'project' && Boolean(m.moduleId);

/** All projects of a module, the oldest first. A refused one is not counted. */
export const projectsOf = (materials: LearningMaterial[], courseId: string, moduleId: string | undefined): LearningMaterial[] =>
  moduleId
    ? materials
        .filter((m) => isModuleProject(m) && m.courseId === courseId && m.moduleId === moduleId && m.approvalStatus !== 'rejected')
        .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || '') || a.id.localeCompare(b.id))
    : [];

/** Learners can choose from it. */
export const isOpenProject = (m: LearningMaterial): boolean => m.publicationStatus === 'published' && (!m.approvalStatus || m.approvalStatus === 'approved');

export interface ModuleProject {
  projects: LearningMaterial[];
  chosen?: LearningMaterial;
  submission?: Submission;
  isDone: boolean;
}

/** Where a learner stands with the project of a module. Nothing until all five projects are there. */
export function moduleProject(moduleId: string | undefined, input: { courseId: string; materials: LearningMaterial[]; submissions: Submission[]; choices?: string[]; userId?: string }): ModuleProject | null {
  const projects = projectsOf(input.materials, input.courseId, moduleId).filter(isOpenProject);
  if (projects.length < PROJECTS_PER_MODULE) return null;
  const submission = input.submissions.find((s) => projects.some((p) => p.id === s.materialId) && (!input.userId || s.userId === input.userId));
  const chosen = projects.find((p) => p.id === submission?.materialId) || projects.find((p) => input.choices?.includes(p.id));
  return { projects, chosen, submission, isDone: Boolean(submission) };
}
