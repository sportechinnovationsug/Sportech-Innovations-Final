import type { Course, CourseCategory, CourseModule, Sport } from '../types';
import { sportDisplayName } from './catalogueView';
import { placementLines } from './educationLevels';
import { buildIndex, namesThatFit, sameMeaning, searchFields, searchIndex, stems, type Idea, type SearchIndex } from './smartSearch';

/** What the search of courses looks at. How it works is in smartSearch.ts. */

const ACADEMY_WORDS: Record<string, string> = {
  'code-academy': 'code academy',
  'athlete-education': 'athlete academy',
  'coach-education': 'coaches academy coaching',
  'referees-academy': 'referees academy refereeing',
};

/** Words that every course has. */
const COURSE_WORDS = new Set('academy best class classes course courses good learn learning lesson lessons level levels need online programme programmes sportech study studying teach training uganda'.split(' '));

const modulesOf = (c: Course) => (c.modules || []).filter((m: CourseModule) => m?.title);
const MODULE = 2;
const EDUCATOR = 4;

export type CourseIndex = SearchIndex<Course>;

export const buildCourseIndex = (courses: Course[], sports: Sport[] = []): CourseIndex =>
  buildIndex(
    courses,
    searchFields<Course>(
      [10, (c) => c.title],
      [5, (c) => [c.category, c.subcategory, ...placementLines(c)]],
      [4, (c) => modulesOf(c).flatMap((m) => [m.title, m.code]), 'name'],
      [5, (c) => sportDisplayName(c.sportId, sports)],
      [4, (c) => c.instructorName],
      [2.5, (c) => [c.description, c.learningObjectives]],
      [2, (c) => [ACADEMY_WORDS[c.serviceId], c.level, c.duration, c.isFree ? 'free' : 'paid']]
    ),
    COURSE_WORDS
  );

export interface CourseHit {
  course: Course;
  score: number;
  /** Why this course is here, when its title does not show it. */
  reason?: string;
}

export interface CourseSearchResult {
  hits: CourseHit[];
  /** No course has all the words; these have most of them. */
  closest: boolean;
  /** The words as they should be, when the query has a typing mistake. */
  corrected?: string;
}

/** A paid course does not show what it teaches before a person enrols, so its module is not named. */
const reasonFor = (course: Course, ideas: Idea[], n: number): string | undefined => {
  const inModule = ideas.filter((i) => i.found.get(n)?.place === MODULE);
  if (inModule.length) {
    if (!course.isFree) return 'Taught in this course';
    const asked = inModule.flatMap((i) => stems((i.right || i.words).join(' ')));
    const same = inModule.flatMap(sameMeaning);
    const fits = (list: string[], title: string) => stems(title).filter((w) => list.some((q) => w === q || (q.length >= 3 && w.startsWith(q)))).length;
    const best = modulesOf(course)
      .map((m) => ({ title: m.title, points: fits(asked, m.title) * 10 + fits(same, m.title) }))
      .sort((a, b) => b.points - a.points)[0];
    return best?.points ? `Module: ${best.title}` : undefined;
  }
  return ideas.some((i) => i.found.get(n)?.place === EDUCATOR) ? `Taught by ${course.instructorName}` : undefined;
};

export function searchCourses(index: CourseIndex, query: string): CourseSearchResult {
  const { hits, closest, corrected, ideas } = searchIndex(index, query, { closest: true });
  return { hits: hits.map((h) => ({ course: h.item, score: h.score, reason: reasonFor(h.item, ideas, h.n) })), closest, corrected };
}

export const searchCategories = (categories: CourseCategory[], query: string): CourseCategory[] => namesThatFit(categories, (c) => c.name, query);

let latest: { courses: Course[]; sports: Sport[]; index: CourseIndex } | null = null;
const NO_SPORTS: Sport[] = [];
/** The index of these lists. All search bars on a page use the same one. */
export function courseIndexFor(courses: Course[], sports: Sport[] = NO_SPORTS): CourseIndex {
  if (!latest || latest.courses !== courses || latest.sports !== sports) latest = { courses, sports, index: buildCourseIndex(courses, sports) };
  return latest.index;
}
