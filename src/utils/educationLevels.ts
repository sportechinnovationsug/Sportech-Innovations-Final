import type { Course, CourseCategory, CourseSubcategory } from '../types';

/**
 * The course subcategories say who a course is for (owner's list, 30 Dec 2026).
 * Two are special: a course for all levels is found under every subcategory of its category,
 * and an informal course also shows its level (Beginner, Intermediate or Advanced).
 * The ids stay the same when an administrator changes a name.
 */
export const ALL_LEVELS_ID = 'level-all';
export const INFORMAL_ID = 'level-informal';

export const EDUCATION_LEVELS: ReadonlyArray<{ id: string; name: string }> = [
  { id: ALL_LEVELS_ID, name: 'All Education Levels' },
  { id: 'level-lower-primary', name: 'Lower Primary (P1–P3)' },
  { id: 'level-upper-primary', name: 'Upper Primary (P4–P7)' },
  { id: 'level-lower-secondary', name: 'Lower Secondary, O-Level (S1–S2)' },
  { id: 'level-upper-secondary', name: 'Upper Secondary, O-Level (S3–S4)' },
  { id: 'level-advanced-secondary', name: 'Advanced Secondary, A-Level (S5–S6)' },
  { id: 'level-polytechnic-certificate', name: 'Polytechnic Certificate' },
  { id: 'level-certificate', name: 'Certificate' },
  { id: 'level-diploma', name: 'Diploma' },
  { id: 'level-degree', name: 'Degree' },
  { id: INFORMAL_ID, name: 'Informal Learning' },
];

const same = (a?: string | null, b?: string | null) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();
const nameOf = (id: string) => EDUCATION_LEVELS.find((l) => l.id === id)!.name;

type Placed = Pick<Course, 'subcategory' | 'subcategoryId'>;
export const isForAllLevels = (c: Partial<Placed>) => c.subcategoryId === ALL_LEVELS_ID || same(c.subcategory, nameOf(ALL_LEVELS_ID));
export const isInformal = (c: Partial<Placed>) => c.subcategoryId === INFORMAL_ID || same(c.subcategory, nameOf(INFORMAL_ID));
export const isEducationLevel = (c: Partial<Placed>) =>
  Boolean(c.subcategoryId?.startsWith('level-')) || EDUCATION_LEVELS.some((l) => same(l.name, c.subcategory));

export const levelSubcategory = (level: { id: string; name: string }, sortOrder: number): CourseSubcategory => ({
  id: level.id,
  name: level.name,
  slug: level.id.replace('level-', ''),
  sortOrder,
});

/** The levels of the list that a category does not have yet. */
export const missingLevels = (subs: Pick<CourseSubcategory, 'id' | 'name'>[] = []) =>
  EDUCATION_LEVELS.filter((l) => !subs.some((s) => s.id === l.id || same(s.name, l.name)));

/** Adds levels to a category in the order of the list, in front of its own other subcategories. */
export const withLevels = (subs: CourseSubcategory[] = [], ids: string[]): CourseSubcategory[] => {
  const added = missingLevels(subs).filter((l) => ids.includes(l.id)).map((l) => levelSubcategory(l, 0));
  const rank = (s: CourseSubcategory) => {
    const at = EDUCATION_LEVELS.findIndex((l) => l.id === s.id || same(l.name, s.name));
    return at < 0 ? EDUCATION_LEVELS.length : at;
  };
  return [...subs, ...added].sort((a, b) => rank(a) - rank(b)).map((s, i) => ({ ...s, sortOrder: i + 1 }));
};

/** Is this course found under this subcategory? A course for all levels is, when its category has the subcategory. */
export const courseInSubcategory = (
  course: Placed & Pick<Course, 'category'>,
  subcategory: string,
  categories: Pick<CourseCategory, 'name' | 'subcategories'>[]
): boolean => {
  if (same(course.subcategory, subcategory)) return true;
  if (!isForAllLevels(course)) return false;
  return categories.some((c) => same(c.name, course.category) && (c.subcategories || []).some((s) => same(s.name, subcategory)));
};

/** "Informal Learning · Beginner", or the name of the subcategory. */
export const subcategoryLabel = (c: Partial<Placed & Pick<Course, 'level'>>): string => {
  if (!c.subcategory) return '';
  return isInformal(c) && c.level && c.level !== 'All Levels' ? `${c.subcategory} · ${c.level}` : c.subcategory;
};

/** A certificate never names a level: "Degree" there would read as a degree that was awarded. */
export const certificateSubcategory = (c: Partial<Placed>): string | undefined => (isEducationLevel(c) ? undefined : c.subcategory);

/** Subcategory names for a filter: the levels in their own order first, "all levels" left out. */
export const subcategoryFilterOptions = (names: string[]): string[] => {
  const rank = (n: string) => {
    const at = EDUCATION_LEVELS.findIndex((l) => same(l.name, n));
    return at < 0 ? EDUCATION_LEVELS.length : at;
  };
  return names.filter((n) => !isForAllLevels({ subcategory: n })).sort((a, b) => rank(a) - rank(b));
};

/** How many courses use this subcategory of this category. */
export const coursesUsing = (sub: Pick<CourseSubcategory, 'id' | 'name'>, categoryName: string, courses: Course[]): number =>
  courses.filter((c) => same(c.category, categoryName) && (c.subcategoryId === sub.id || same(c.subcategory, sub.name))).length;

/** The courses that must follow when a category or one of its subcategories gets a new name. */
export const coursesToRename = (before: CourseCategory, after: CourseCategory, courses: Course[]): Course[] =>
  courses.flatMap((c) => {
    if (!same(c.category, before.name)) return [];
    const old = (before.subcategories || []).find((s) => s.id === c.subcategoryId || same(s.name, c.subcategory));
    const now = old && (after.subcategories || []).find((s) => s.id === old.id);
    const next = { ...c, category: after.name, ...(now ? { subcategory: now.name, subcategoryId: now.id } : {}) };
    return next.category === c.category && next.subcategory === c.subcategory ? [] : [next];
  });
