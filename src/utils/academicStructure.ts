import type { Course, CourseModule, Lesson } from '../types';

export const STANDARD_ACADEMIC_YEARS = [
  'Year 1',
  'Year 2',
  'Year 3',
  'Year 4',
];

export const STANDARD_SEMESTERS = [
  'Semester 1',
  'Semester 2',
  'Semester 3',
];

/**
 * How a course is built: year > semester > module > sub-module (a course unit) > topic > sub-topic.
 * The numbers are counted from the order: Module 2, sub-module 2.1, topic 2.1.3, sub-topic 2.1.3.1.
 * A module can also hold its topics directly: Module 5, topic 5.1, sub-topic 5.1.1.
 * A course without modules keeps plain numbers: unit 1, topic 1.1, sub-topic 1.1.1.
 */
export interface NumberedUnit {
  unit: Lesson;
  /** Place in the list that was given. Units open one after another in this order. */
  globalIndex: number;
  /** "2.1", or "3" in a course without modules. */
  number: string;
}

export interface ModuleUnitGroup {
  /** Nothing for the units that are in no module. */
  module: CourseModule | null;
  /** "2", or an empty text for the units that are in no module. */
  number: string;
  /** The topics belong to the module itself. It has one unit, or none yet. */
  direct: boolean;
  units: NumberedUnit[];
}

export interface SemesterUnitGroup {
  semesterLabel: string;
  modules: ModuleUnitGroup[];
  units: NumberedUnit[];
}

export interface YearUnitGroup {
  yearLabel: string;
  semesters: SemesterUnitGroup[];
}

type CourseLike = Partial<Pick<Course, 'modules' | 'year' | 'semester'>> | null | undefined;

const place = (label: string) => Number(label.match(/\d+/)?.[0] ?? 999);
const byLabel = (a: string, b: string) => place(a) - place(b) || a.localeCompare(b);
const yearOf = (x: { year?: string }, course: CourseLike) => (x.year || course?.year || 'Year 1').trim() || 'Year 1';
const semesterOf = (x: { semester?: string }, course: CourseLike) => (x.semester || course?.semester || 'Semester 1').trim() || 'Semester 1';

/** The modules in the order of the course: by year, by semester, then as the administrator placed them. */
export function orderedModules(course: CourseLike): CourseModule[] {
  return (Array.isArray(course?.modules) ? course!.modules! : [])
    .map((module, i) => ({ module, i }))
    .sort((a, b) => byLabel(a.module.year, b.module.year) || byLabel(a.module.semester, b.module.semester) || a.i - b.i)
    .map(({ module }) => module);
}

/** The course units by year, semester and module, with their numbers. */
export function groupUnitsByYearAndSemester(units: Lesson[], course?: CourseLike, options: { emptyModules?: boolean } = {}): YearUnitGroup[] {
  const modules = orderedModules(course);
  const terms = new Map<string, Map<string, SemesterUnitGroup>>();
  const term = (year: string, semester: string): SemesterUnitGroup => {
    if (!terms.has(year)) terms.set(year, new Map());
    const semesters = terms.get(year)!;
    if (!semesters.has(semester)) semesters.set(semester, { semesterLabel: semester, modules: [], units: [] });
    return semesters.get(semester)!;
  };
  const all = (units || []).map((unit, globalIndex) => ({ unit, globalIndex }));

  modules.forEach((module, i) => {
    const found = all.filter(({ unit }) => unit.moduleId === module.id);
    const direct = Boolean(module.direct) && found.length <= 1;
    const own = found.map((u, n) => ({ ...u, number: direct ? String(i + 1) : `${i + 1}.${n + 1}` }));
    if (own.length === 0 && !options.emptyModules) return;
    const group = term(module.year, module.semester);
    group.modules.push({ module, number: String(i + 1), direct, units: own });
    group.units.push(...own);
  });
  for (const u of all) {
    if (u.unit.moduleId && modules.some((m) => m.id === u.unit.moduleId)) continue;
    const group = term(yearOf(u.unit, course), semesterOf(u.unit, course));
    let loose = group.modules.find((m) => !m.module);
    if (!loose) group.modules.push((loose = { module: null, number: '', direct: false, units: [] }));
    const numbered = { ...u, number: modules.length ? '–' : String(u.globalIndex + 1) };
    loose.units.push(numbered);
    group.units.push(numbered);
  }

  return [...terms.entries()]
    .sort((a, b) => byLabel(a[0], b[0]))
    .map(([yearLabel, semesters]) => ({
      yearLabel,
      semesters: [...semesters.values()].sort((a, b) => byLabel(a.semesterLabel, b.semesterLabel)),
    }));
}

/** Leaves out the parts that are not shown, and every module, semester and year that is then empty. The numbers stay. */
export const onlyShown = (years: YearUnitGroup[], ids: Set<string>): YearUnitGroup[] =>
  years
    .map((y) => ({
      ...y,
      semesters: y.semesters
        .map((s) => ({
          ...s,
          units: s.units.filter((u) => ids.has(u.unit.id)),
          modules: s.modules.map((m) => ({ ...m, units: m.units.filter((u) => ids.has(u.unit.id)) })).filter((m) => m.units.length > 0),
        }))
        .filter((s) => s.units.length > 0),
    }))
    .filter((y) => y.semesters.length > 0);

const flat = (units: Lesson[], course: CourseLike) => groupUnitsByYearAndSemester(units, course).flatMap((y) => y.semesters.flatMap((s) => s.units));

/** The units in the order in which they are studied. */
export const unitsInOrder = (units: Lesson[], course: CourseLike): Lesson[] => flat(units, course).map((u) => u.unit);

/** The number of a unit, e.g. "2.1". */
export const unitNumber = (unitId: string, units: Lesson[], course: CourseLike): string => flat(units, course).find((u) => u.unit.id === unitId)?.number || '';

/** "2.1.3" for the third topic of 2.1. A unit without a number of its own gives "3". */
export const partNumber = (parent: string, index: number): string => (parent && parent !== '–' ? `${parent}.${index + 1}` : String(index + 1));

/** Moves one item of a list a place up (-1) or down (1). */
export function moved<T>(list: T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (index < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Moves a module among the modules of its own semester. */
export function moveModule(course: CourseLike, moduleId: string, by: -1 | 1): CourseModule[] {
  const list = orderedModules(course);
  const i = list.findIndex((m) => m.id === moduleId);
  const other = list[i + by];
  return i >= 0 && other && other.year === list[i].year && other.semester === list[i].semester ? moved(list, i, by) : list;
}

/** Moves a unit among the units of its own module, or of its semester when it is in no module. */
export function moveUnit(units: Lesson[], course: CourseLike, unitId: string, by: -1 | 1): Lesson[] {
  const group = groupUnitsByYearAndSemester(units, course).flatMap((y) => y.semesters.flatMap((s) => s.modules)).find((m) => m.units.some((u) => u.unit.id === unitId));
  const i = group?.units.findIndex((u) => u.unit.id === unitId) ?? -1;
  const other = group?.units[i + by]?.unit;
  const list = unitsInOrder(units, course);
  if (!other) return list;
  const a = list.findIndex((u) => u.id === unitId);
  const b = list.findIndex((u) => u.id === other.id);
  [list[a], list[b]] = [list[b], list[a]];
  return list;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** How many modules are in these groups. A unit that is in no module counts as one. */
export const countModules = (groups: ModuleUnitGroup[]): number => groups.reduce((sum, g) => sum + (g.module ? 1 : g.units.length), 0);

/** "5 modules", for the whole course. */
export const modulesLabel = (units: Lesson[], course: CourseLike): string =>
  plural(countModules(groupUnitsByYearAndSemester(units, course).flatMap((y) => y.semesters.flatMap((s) => s.modules))), 'module');

/** What learners open one by one: sub-modules when the course has them, otherwise modules. */
export const partWord = (course: CourseLike): 'sub-module' | 'module' => (orderedModules(course).some((m) => !m.direct) ? 'sub-module' : 'module');

/** "25 sub-modules" or "3 modules". */
export const partsLabel = (n: number, course: CourseLike): string => plural(n, partWord(course));

/** When the course is studied: "Year 1, Semester 1", "Year 1" for a whole year, or "Year 1 to Year 2". The modules decide, if there are any. */
export function courseTerms(course: CourseLike): string {
  const modules = orderedModules(course);
  if (!modules.length) return course?.year || course?.semester ? [course.year || 'Year 1', course.semester].filter(Boolean).join(', ') : '';
  const first = modules[0];
  const last = modules[modules.length - 1];
  if (first.year !== last.year) return `${first.year} to ${last.year}`;
  return first.semester === last.semester ? `${first.year}, ${first.semester}` : first.year;
}

/** The modules one after another, each with its sub-modules. */
export const moduleGroups = (units: Lesson[], course: CourseLike): ModuleUnitGroup[] =>
  groupUnitsByYearAndSemester(units, course).flatMap((y) => y.semesters.flatMap((s) => s.modules));

/**
 * The heading above the sub-modules of a module: "Module 1: Computer Literacy". Nothing for a module with topics only
 * (its own row says "Module 5: ...") and for a course without modules.
 */
export const moduleTitle = (group: ModuleUnitGroup, course: CourseLike): string => {
  if (!orderedModules(course).length || group.direct) return '';
  return group.module ? `Module ${group.number}: ${group.module.title}` : 'Not in a module';
};

/** For a plain list of sub-modules: the module heading that belongs above a row, by the id of the first sub-module of each module. */
export const moduleHeadings = (units: Lesson[], course: CourseLike): Record<string, string> =>
  Object.fromEntries(moduleGroups(units, course).filter((g) => g.units.length > 0).map((g) => [g.units[0].unit.id, moduleTitle(g, course)]));

/** What a part is called, by its number: "1.1" is a sub-module, "5" is a module. */
export const wordFor = (number: string): 'sub-module' | 'module' => (number.includes('.') ? 'sub-module' : 'module');
