import type { Course, CourseModule, LearningMaterial, Lesson, Progress, Submission } from '../types';
import { resolveTopicSubtopics } from './curriculumQuality';
import { noteWords } from './noteText';
import { orderedModules, partNumber } from './academicStructure';
import { isModuleProject, moduleProject } from './moduleProjects';

/**
 * What a learner finishes before a sub-module is complete (owner's wish, 31 Dec 2026).
 *
 * The notes stand at the lowest place: in the sub-topics, or in the topic when it has none. Every note is read to its
 * end. Readings, videos, audio, exercises, quizzes and assessments of the sub-module count too. Links and books are extra.
 * An assessment of a whole module is not in this list: it stands beside the sub-modules and opens after the last one.
 */
export interface NotePart {
  /** Saved in the progress of the learner when it is read. */
  id: string;
  /** "1.1.2.1", or an empty text for the text of the sub-module itself. */
  number: string;
  title: string;
  text: string;
  /** The topic in which it stands. Nothing for the text of the sub-module itself. */
  topicId?: string;
}

const filled = (text?: string) => Boolean(text && text.trim());

export const textPartId = (lesson: Pick<Lesson, 'id'>) => `${lesson.id}:text`;
export const topicPartId = (lesson: Pick<Lesson, 'id'>, topicId: string) => `${lesson.id}:${topicId}`;
export const quizPartId = (lesson: Pick<Lesson, 'id'>) => `${lesson.id}:quiz`;
export const exercisePartId = (lesson: Pick<Lesson, 'id'>, exerciseId: string) => `${lesson.id}:ex:${exerciseId}`;

/** The notes that are written, in the order in which they are read. */
export function noteParts(lesson: Lesson, number = ''): NotePart[] {
  const parts: NotePart[] = [];
  if (filled(lesson.content)) parts.push({ id: textPartId(lesson), number: '', title: lesson.title, text: lesson.content });
  (lesson.topics || []).forEach((topic, i) => {
    const topicNumber = partNumber(number, i);
    if (filled(topic.content)) parts.push({ id: topicPartId(lesson, topic.id), number: topicNumber, title: topic.title, text: topic.content!, topicId: topic.id });
    resolveTopicSubtopics(topic).forEach((sub, n) => {
      if (filled(sub.content)) parts.push({ id: topicPartId(lesson, sub.id), number: partNumber(topicNumber, n), title: sub.title, text: sub.content!, topicId: topic.id });
    });
  });
  return parts;
}

/** The shortest time for a note, in seconds: as fast as a very quick reader (400 words a minute), and at least 10 seconds. */
export function noteSeconds(text: string): number {
  const words = noteWords(text);
  return Math.min(600, Math.max(10, Math.round((words / 400) * 60)));
}

export const isAssessment = (m: Pick<LearningMaterial, 'type' | 'isGradable'>): boolean =>
  m.isGradable === true || ['assignment', 'quiz', 'test', 'project', 'question'].includes(m.type);

/** The assessments of one whole module. Its project stands on its own (moduleProjects.ts). */
export const moduleAssessments = (materials: LearningMaterial[], courseId: string, moduleId: string | undefined): LearningMaterial[] =>
  moduleId ? materials.filter((m) => m.courseId === courseId && m.moduleId === moduleId && !m.lessonId && !isModuleProject(m)) : [];

/** The modules of a course that can have an assessment of their own: those with sub-modules. */
export const modulesWithParts = (lessons: Lesson[], course: Partial<Pick<Course, 'modules'>> | null | undefined): { module: CourseModule; number: string }[] =>
  orderedModules(course)
    .map((module, i) => ({ module, number: String(i + 1) }))
    .filter(({ module }) => !module.direct && lessons.some((l) => l.moduleId === module.id));

const handedIn = (m: LearningMaterial, submissions: Submission[], userId?: string) =>
  submissions.some((s) => s.materialId === m.id && (!userId || s.userId === userId));

export interface ModuleTask {
  tasks: LearningMaterial[];
  handedIn: number;
  /** Every sub-module of the module is complete. */
  isOpen: boolean;
  isDone: boolean;
}

/** Where a learner stands with the assessment of a whole module. Nothing when the module has none. */
export function moduleTask(moduleId: string | undefined, input: { courseId: string; lessons: Lesson[]; progress: Progress[]; materials: LearningMaterial[]; submissions: Submission[]; userId?: string }): ModuleTask | null {
  const tasks = moduleAssessments(input.materials, input.courseId, moduleId);
  const parts = input.lessons.filter((l) => l.moduleId === moduleId);
  if (!tasks.length || !parts.length) return null;
  const done = tasks.filter((t) => handedIn(t, input.submissions, input.userId)).length;
  return {
    tasks,
    handedIn: done,
    isOpen: parts.every((l) => input.progress.some((p) => p.lessonId === l.id && p.completionStatus === 'completed')),
    isDone: done >= tasks.length,
  };
}

/** The module assessments and the project of each module, and how many are handed in. They count for the end of the course. */
export function courseModuleTasks(course: Course | null | undefined, input: { courseId: string; lessons: Lesson[]; materials: LearningMaterial[]; submissions: Submission[]; userId?: string }): { total: number; done: number } {
  const modules = orderedModules(course).filter((m) => input.lessons.some((l) => l.moduleId === m.id));
  const tasks = modules.flatMap((m) => moduleAssessments(input.materials, input.courseId, m.id));
  const projects = modules.map((m) => moduleProject(m.id, input)).filter((p) => p !== null);
  return { total: tasks.length + projects.length, done: tasks.filter((t) => handedIn(t, input.submissions, input.userId)).length + projects.filter((p) => p.isDone).length };
}

export interface UnitChecklist {
  /** Notes and readings. */
  readings: string[];
  videos: string[];
  audios: string[];
  /** Exercises and the quiz that are written in the sub-module. */
  practice: string[];
  assessments: LearningMaterial[];
  isEmpty: boolean;
}

/** Everything to finish in one sub-module. `materials` are only those of this sub-module. */
export function unitChecklist(lesson: Lesson, materials: LearningMaterial[]): UnitChecklist {
  const assessments = materials.filter(isAssessment);
  const rest = materials.filter((m) => !isAssessment(m));
  const list = {
    readings: [
      ...noteParts(lesson).map((p) => p.id),
      ...rest.filter((m) => m.type !== 'video' && m.type !== 'audio').map((m) => m.id),
      ...(lesson.resources || []).map((r) => r.id),
    ],
    videos: [...rest.filter((m) => m.type === 'video').map((m) => m.id), ...(lesson.videos || []).map((v) => v.id || v.url)],
    audios: rest.filter((m) => m.type === 'audio').map((m) => m.id),
    practice: [...(lesson.exercises || []).map((e) => exercisePartId(lesson, e.id)), ...((lesson.quizQuestions || []).length ? [quizPartId(lesson)] : [])],
    assessments,
  };
  return { ...list, isEmpty: Object.values(list).every((x) => x.length === 0) };
}

/** Everything in the module is finished: all its parts, its own assessment and its project if it has them. Then the learner may ask for its certificate. */
export function isModuleFinished(moduleId: string | undefined, input: Parameters<typeof moduleTask>[1]): boolean {
  const parts = input.lessons.filter((l) => moduleId && l.moduleId === moduleId);
  const task = moduleTask(moduleId, input);
  const project = moduleProject(moduleId, input);
  return parts.length > 0 && parts.every((l) => input.progress.some((p) => p.lessonId === l.id && p.completionStatus === 'completed')) && (!task || task.isDone) && (!project || project.isDone);
}
