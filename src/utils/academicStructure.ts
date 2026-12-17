import { Course, Lesson } from '../types';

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

export interface SemesterUnitGroup {
  semesterLabel: string;
  units: Array<{ unit: Lesson; globalIndex: number }>;
}

export interface YearUnitGroup {
  yearLabel: string;
  semesters: SemesterUnitGroup[];
}

function extractNumericOrder(label: string): number {
  const match = label.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 999;
}

/**
 * Organizes a course's units into Year -> Semester hierarchy while preserving
 * each unit's global sequential index for sequential progression & numbering.
 */
export function groupUnitsByYearAndSemester(
  units: Lesson[],
  course?: Partial<Course> | null
): YearUnitGroup[] {
  if (!units || units.length === 0) return [];

  const yearMap = new Map<string, Map<string, Array<{ unit: Lesson; globalIndex: number }>>>();

  units.forEach((unit, idx) => {
    const yearLabel = (unit.year || course?.year || 'Year 1').trim() || 'Year 1';
    const semesterLabel = (unit.semester || course?.semester || 'Semester 1').trim() || 'Semester 1';

    if (!yearMap.has(yearLabel)) {
      yearMap.set(yearLabel, new Map());
    }
    const semMap = yearMap.get(yearLabel)!;
    if (!semMap.has(semesterLabel)) {
      semMap.set(semesterLabel, []);
    }
    semMap.get(semesterLabel)!.push({ unit, globalIndex: idx });
  });

  const sortedYears = Array.from(yearMap.entries()).sort((a, b) => {
    const na = extractNumericOrder(a[0]);
    const nb = extractNumericOrder(b[0]);
    if (na !== nb) return na - nb;
    return a[0].localeCompare(b[0]);
  });

  return sortedYears.map(([yearLabel, semMap]) => {
    const sortedSemesters = Array.from(semMap.entries())
      .sort((a, b) => {
        const na = extractNumericOrder(a[0]);
        const nb = extractNumericOrder(b[0]);
        if (na !== nb) return na - nb;
        return a[0].localeCompare(b[0]);
      })
      .map(([semesterLabel, items]) => ({
        semesterLabel,
        units: items,
      }));

    return {
      yearLabel,
      semesters: sortedSemesters,
    };
  });
}
