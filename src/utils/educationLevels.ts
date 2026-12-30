import type { Course, CourseCategory, CoursePlacement, CourseSubcategory } from '../types';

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

type Sub = { id?: string; name?: string };
const isAll = (s: Sub) => s.id === ALL_LEVELS_ID || same(s.name, nameOf(ALL_LEVELS_ID));
const isInformalSub = (s: Sub) => s.id === INFORMAL_ID || same(s.name, nameOf(INFORMAL_ID));

type Placed = Partial<Pick<Course, 'category' | 'subcategory' | 'subcategoryId' | 'placements'>>;

/** The categories of a course with their subcategories. Older courses have one of each, in their own fields. */
export const coursePlacements = (c: Placed): CoursePlacement[] => {
  const list = (Array.isArray(c.placements) ? c.placements : [])
    .filter((p) => p?.category?.trim())
    .map((p) => ({ category: p.category, subcategories: (Array.isArray(p.subcategories) ? p.subcategories : []).filter((s) => s?.name?.trim()) }));
  if (list.length > 0) return list;
  if (!c.category?.trim()) return [];
  return [{ category: c.category, subcategories: c.subcategory?.trim() ? [{ id: c.subcategoryId || '', name: c.subcategory }] : [] }];
};

/** The fields to save. The first category and subcategory are the main ones. */
export const placementFields = (placements: CoursePlacement[]) => {
  const list = coursePlacements({ placements });
  const main = list[0]?.subcategories[0];
  return { placements: list, category: list[0]?.category || '', subcategory: main?.name || undefined, subcategoryId: main?.id || undefined };
};

export const courseCategories = (c: Placed): string[] => coursePlacements(c).map((p) => p.category);
export const courseInCategory = (c: Placed, category: string): boolean => coursePlacements(c).some((p) => same(p.category, category));
/** The subcategories of a course, in one category or (without a name) in all of them, each once. */
export const courseSubcategories = (c: Placed, category?: string): { id: string; name: string }[] =>
  coursePlacements(c)
    .filter((p) => category === undefined || same(p.category, category))
    .flatMap((p) => p.subcategories)
    .filter((s, i, all) => all.findIndex((x) => same(x.name, s.name)) === i);

export const isForAllLevels = (c: Placed) => courseSubcategories(c).some(isAll) || isAll({ id: c.subcategoryId, name: c.subcategory });
export const isInformal = (c: Placed) => courseSubcategories(c).some(isInformalSub) || isInformalSub({ id: c.subcategoryId, name: c.subcategory });
export const isEducationLevel = (c: Placed) =>
  Boolean(c.subcategoryId?.startsWith('level-')) || EDUCATION_LEVELS.some((l) => same(l.name, c.subcategory));

/** Ticks or unticks one subcategory. "All" already holds the others, so it stands alone. */
export const toggleSubcategory = (chosen: CoursePlacement['subcategories'], sub: { id: string; name: string }): CoursePlacement['subcategories'] => {
  if (chosen.some((s) => same(s.name, sub.name))) return chosen.filter((s) => !same(s.name, sub.name));
  if (isAll(sub)) return [{ id: sub.id, name: sub.name }];
  return [...chosen.filter((s) => !isAll(s)), { id: sub.id, name: sub.name }];
};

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

/**
 * Is this course found under this subcategory (of this category, or of any)?
 * A course for all levels is, when its category has the subcategory.
 */
export const courseInSubcategory = (
  course: Placed,
  subcategory: string,
  categories: Pick<CourseCategory, 'name' | 'subcategories'>[],
  category?: string
): boolean =>
  coursePlacements(course).some(
    (p) =>
      (category === undefined || same(p.category, category)) &&
      (p.subcategories.some((s) => same(s.name, subcategory)) ||
        (p.subcategories.some(isAll) && categories.some((c) => same(c.name, p.category) && (c.subcategories || []).some((s) => same(s.name, subcategory)))))
  );

type Labelled = Placed & Partial<Pick<Course, 'level'>>;
const withLevel = (s: Sub, level?: string) => (isInformalSub(s) && level && level !== 'All Levels' ? `${s.name} · ${level}` : s.name || '');
/** Names of all subcategories of a course; "Informal Learning · Beginner" for an informal one. */
export const subcategoryLabels = (c: Labelled): string[] => courseSubcategories(c).map((s) => withLevel(s, c.level));
/** One line for each category: "Mathematics › Lower Primary (P1–P3), Upper Primary (P4–P7)". */
export const placementLines = (c: Labelled): string[] =>
  coursePlacements(c).map((p) => [p.category, p.subcategories.map((s) => withLevel(s, c.level)).join(', ')].filter(Boolean).join(' › '));
/** One short line: the main category and subcategory, and how many more there are. */
export const placementSummary = (c: Labelled): string => {
  const list = coursePlacements(c);
  if (list.length === 0) return '';
  const main = list[0].subcategories[0];
  const more = list.reduce((n, p) => n + Math.max(1, p.subcategories.length), 0) - 1;
  return `${list[0].category}${main ? ` › ${withLevel(main, c.level)}` : ''}${more > 0 ? ` +${more} more` : ''}`;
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
  courses.filter((c) => courseSubcategories(c, categoryName).some((s) => (s.id && s.id === sub.id) || same(s.name, sub.name))).length;

/** Placements after a category or its subcategories got a new name; null when nothing changes. */
export const renamePlacements = (placements: CoursePlacement[], before: CourseCategory, after: CourseCategory): CoursePlacement[] | null => {
  const next = placements.map((p) => {
    if (!same(p.category, before.name)) return p;
    return {
      category: after.name,
      subcategories: p.subcategories.map((s) => {
        const old = (before.subcategories || []).find((x) => (s.id && x.id === s.id) || same(x.name, s.name));
        const now = old && (after.subcategories || []).find((x) => x.id === old.id);
        return now ? { id: now.id, name: now.name } : s;
      }),
    };
  });
  const names = (l: CoursePlacement[]) => JSON.stringify(l.map((p) => [p.category, p.subcategories.map((s) => s.name)]));
  return names(next) === names(placements) ? null : next;
};

/** The courses that must follow when a category or one of its subcategories gets a new name. */
export const coursesToRename = (before: CourseCategory, after: CourseCategory, courses: Course[]): Course[] =>
  courses.flatMap((c) => {
    const next = renamePlacements(coursePlacements(c), before, after);
    return next ? [{ ...c, ...placementFields(next) }] : [];
  });

/**
 * The level buttons above the courses of one category: each level that a course there names, and how many courses
 * it shows (courses for all levels count everywhere). Empty when buttons would change nothing.
 */
export const levelTabs = (courses: Placed[], category: Pick<CourseCategory, 'name' | 'subcategories'>): { name: string; count: number }[] => {
  const used = courses.flatMap((c) => courseSubcategories(c, category.name).map((s) => s.name));
  const names = [...(category.subcategories || []).map((s) => s.name), ...used].filter(
    (n, i, all) => !isAll({ name: n }) && !(category.subcategories || []).some((s) => s.id === ALL_LEVELS_ID && same(s.name, n)) && all.findIndex((x) => same(x, n)) === i && used.some((u) => same(u, n))
  );
  const tabs = names.map((name) => ({ name, count: courses.filter((c) => courseInSubcategory(c, name, [category], category.name)).length }));
  return tabs.some((t) => t.count < courses.length) ? tabs : [];
};
