import type { LearningMaterial, Submission } from '../types';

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

/** How the 20 marks are given. The learner sees this before choosing. */
export const PROJECT_MARKING: { label: string; marks: number }[] = [
  { label: 'You understood the need and made a plan', marks: 3 },
  { label: 'You used the skills of this module well', marks: 7 },
  { label: 'The finished work is complete and tidy', marks: 4 },
  { label: 'You show that it is your own work', marks: 2 },
  { label: 'Your report is clear', marks: 2 },
  { label: 'You explain it in a 3-minute video or call', marks: 2 },
];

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
