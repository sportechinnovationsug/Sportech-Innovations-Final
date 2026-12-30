import { Course, Enrolment, Lesson, Progress } from '../types';
import {
  DEFAULT_UGX_PER_USD,
  ResolvedCoursePricing,
  convertUgxToUsd,
  formatUgx,
  formatUsd,
  resolveCoursePricing,
} from './forex';

export interface UnitFeeAllocation {
  lessonId: string;
  percentage: number;
  priceUgx: number;
  priceUsd: number;
  ugxFormatted: string;
  usdFormatted: string;
  isDefaultEqualSplit: boolean;
}

export interface CourseUnitAllocationsSummary {
  coursePricing: ResolvedCoursePricing;
  allocationsByLessonId: Record<string, UnitFeeAllocation>;
  totalAllocatedPercentage: number;
  isBalanced100: boolean;
  hasExplicitAllocations: boolean;
}

export interface UnitOrderSummary {
  coursePricing: ResolvedCoursePricing;
  newUnitIds: string[];
  alreadyOwnedUnitIds: string[];
  selectedUnitsCount: number;
  totalUnitsCount: number;
  percentageToPay: number;
  amountUgx: number;
  amountUsd: number;
  ugxFormatted: string;
  usdFormatted: string;
  willCompleteFullCourse: boolean;
}

export interface EnrolmentUnitAccessInfo {
  isEnrolledActive: boolean;
  accessScope: 'full' | 'partial_units' | 'none';
  isFullCourse: boolean;
  ownedUnitIds: Set<string>;
  ownedCount: number;
  totalUnitsCount: number;
  remainingUnitsCount: number;
  paidPercentage: number;
}

/**
 * Splits 100% evenly across N units with 2-decimal precision, ensuring total sum is exactly 100.
 */
export function computeEqualPercentages(count: number): number[] {
  if (!Number.isFinite(count) || count <= 0) return [];
  const base = Math.floor((10000 / count)) / 100;
  const result = new Array<number>(count).fill(base);
  const currentSum = Number((base * count).toFixed(2));
  const diff = Number((100 - currentSum).toFixed(2));
  if (diff !== 0) {
    result[0] = Number((result[0] + diff).toFixed(2));
  }
  return result;
}

/**
 * Normalizes a numeric percentage between 0 and 100 (up to 2 decimal places).
 */
export function clampPercentage(value: number | undefined | null): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Number(Math.max(0, Math.min(100, value)).toFixed(2));
}

/**
 * Resolves fee percentage and UGX/USD pricing for every unit in a course.
 * Falls back cleanly to an equal 100% / N split if the admin has not set custom unit percentages yet.
 */
export function resolveUnitFeeAllocations(
  course: Pick<Course, 'isFree' | 'priceUgx' | 'priceUsd'>,
  lessons: Lesson[],
  ugxPerUsd: number = DEFAULT_UGX_PER_USD
): CourseUnitAllocationsSummary {
  const coursePricing = resolveCoursePricing(course, ugxPerUsd);
  const allocationsByLessonId: Record<string, UnitFeeAllocation> = {};

  if (lessons.length === 0) {
    return {
      coursePricing,
      allocationsByLessonId,
      totalAllocatedPercentage: 0,
      isBalanced100: true,
      hasExplicitAllocations: false,
    };
  }

  const hasExplicitAllocations = lessons.some(
    (l) => typeof l.feePercentage === 'number' && Number.isFinite(l.feePercentage) && l.feePercentage > 0
  );

  const equalSplits = computeEqualPercentages(lessons.length);
  let totalPct = 0;

  lessons.forEach((lesson, idx) => {
    const pct = hasExplicitAllocations
      ? clampPercentage(lesson.feePercentage)
      : equalSplits[idx] ?? 0;

    totalPct = Number((totalPct + pct).toFixed(2));

    const priceUgx = coursePricing.isFree
      ? 0
      : Math.max(0, Math.round((coursePricing.priceUgx * pct) / 100));
    const priceUsd = coursePricing.isFree
      ? 0
      : convertUgxToUsd(priceUgx, coursePricing.ugxPerUsd);

    allocationsByLessonId[lesson.id] = {
      lessonId: lesson.id,
      percentage: pct,
      priceUgx,
      priceUsd,
      ugxFormatted: formatUgx(priceUgx),
      usdFormatted: formatUsd(priceUsd),
      isDefaultEqualSplit: !hasExplicitAllocations,
    };
  });

  const isBalanced100 = Math.abs(totalPct - 100) <= 0.1;

  return {
    coursePricing,
    allocationsByLessonId,
    totalAllocatedPercentage: totalPct,
    isBalanced100,
    hasExplicitAllocations,
  };
}

export const MODULE_PRICE_MIN = 1000;
export const MODULE_PRICE_MAX = 5000000;

/** "50,000" or "UGX 50 000" as a number. Nothing when it is not a whole number. */
export const readPrice = (text: string | undefined): number | null => {
  const clean = (text || '').replace(/ugx|[\s,]/gi, '');
  return /^\d{1,9}$/.test(clean) ? Number(clean) : null;
};

export const modulePriceError = (text: string | undefined): boolean => {
  const n = readPrice(text);
  return n === null || n < MODULE_PRICE_MIN || n > MODULE_PRICE_MAX;
};

/** The typed prices by module, when every module has one. Otherwise nothing, and the shares of the course fee count. */
export function typedModulePrices(course: { modules?: Course['modules'] } | null | undefined): Map<string, number> | null {
  const modules = Array.isArray(course?.modules) ? course!.modules! : [];
  return modules.length > 0 && modules.every((m) => (m.priceUgx || 0) > 0) ? new Map(modules.map((m) => [m.id, m.priceUgx!])) : null;
}

/**
 * Computes exact UGX/USD order totals for either selected individual units or full remaining course.
 * Never double-charges units the learner has already paid for.
 */
export function computeUnitOrderSummary(
  course: Pick<Course, 'isFree' | 'priceUgx' | 'priceUsd'> & { modules?: Course['modules'] },
  mode: 'full' | 'selected_units',
  selectedUnitIds: string[],
  allLessons: Lesson[],
  alreadyOwnedUnitIds: Set<string>,
  ugxPerUsd: number = DEFAULT_UGX_PER_USD
): UnitOrderSummary {
  const { coursePricing, allocationsByLessonId, totalAllocatedPercentage } = resolveUnitFeeAllocations(
    course,
    allLessons,
    ugxPerUsd
  );

  const targetIds =
    mode === 'full'
      ? allLessons.map((l) => l.id)
      : selectedUnitIds;

  const newUnitIds = Array.from(new Set(targetIds)).filter(
    (id) => !alreadyOwnedUnitIds.has(id)
  );
  const ownedList = allLessons
    .filter((l) => alreadyOwnedUnitIds.has(l.id))
    .map((l) => l.id);

  // Edge case: course has no lessons yet, enrolling in full course
  if (allLessons.length === 0 && mode === 'full') {
    return {
      coursePricing,
      newUnitIds: [],
      alreadyOwnedUnitIds: [],
      selectedUnitsCount: 0,
      totalUnitsCount: 0,
      percentageToPay: 100,
      amountUgx: coursePricing.priceUgx,
      amountUsd: coursePricing.priceUsd,
      ugxFormatted: coursePricing.ugxFormatted,
      usdFormatted: coursePricing.usdFormatted,
      willCompleteFullCourse: true,
    };
  }

  let percentageToPay = 0;
  newUnitIds.forEach((uid) => {
    percentageToPay = Number((percentageToPay + (allocationsByLessonId[uid]?.percentage || 0)).toFixed(2));
  });

  const willCompleteFullCourse =
    mode === 'full' ||
    (allLessons.length > 0 && newUnitIds.length + ownedList.length >= allLessons.length);

  let amountUgx = 0;
  const typed = coursePricing.isFree ? null : typedModulePrices(course);
  const ordered = new Set(allLessons.filter((l) => newUnitIds.includes(l.id)).map((l) => l.moduleId || ''));
  if (typed && allLessons.every((l) => l.moduleId && typed.has(l.moduleId))) {
    const fresh = willCompleteFullCourse && ownedList.length === 0;
    amountUgx = fresh ? coursePricing.priceUgx : [...ordered].reduce((sum, id) => sum + (typed.get(id) || 0), 0);
    percentageToPay = fresh ? 100 : Math.min(100, Number(((amountUgx / coursePricing.priceUgx) * 100).toFixed(2)));
  } else if (!coursePricing.isFree) {
    if (willCompleteFullCourse && ownedList.length === 0) {
      // Ordering all units on a fresh course charges exact 100% course price cleanly (no rounding drift)
      amountUgx = coursePricing.priceUgx;
      percentageToPay = 100;
    } else if (willCompleteFullCourse && ownedList.length > 0) {
      // Upgrading from partial units to full course: charge exact remaining course balance
      let alreadyPaidPct = 0;
      ownedList.forEach((uid) => {
        alreadyPaidPct += allocationsByLessonId[uid]?.percentage || 0;
      });
      const alreadyPaidUgx = Math.round((coursePricing.priceUgx * alreadyPaidPct) / 100);
      amountUgx = Math.max(0, coursePricing.priceUgx - alreadyPaidUgx);
      percentageToPay = Number(Math.max(0, 100 - alreadyPaidPct).toFixed(2));
    } else {
      const denom = totalAllocatedPercentage > 0 && Math.abs(totalAllocatedPercentage - 100) <= 0.1
        ? 100
        : totalAllocatedPercentage > 0
        ? totalAllocatedPercentage
        : 100;
      amountUgx = Math.max(0, Math.round((coursePricing.priceUgx * percentageToPay) / denom));
    }
  }

  const amountUsd = coursePricing.isFree ? 0 : convertUgxToUsd(amountUgx, coursePricing.ugxPerUsd);

  return {
    coursePricing,
    newUnitIds,
    alreadyOwnedUnitIds: ownedList,
    selectedUnitsCount: newUnitIds.length,
    totalUnitsCount: allLessons.length,
    percentageToPay: coursePricing.isFree && willCompleteFullCourse ? 100 : percentageToPay,
    amountUgx,
    amountUsd,
    ugxFormatted: formatUgx(amountUgx),
    usdFormatted: formatUsd(amountUsd),
    willCompleteFullCourse,
  };
}

/**
 * Computes unit-level ownership and access rights for an enrolment record.
 */
export function getEnrolmentUnitAccess(
  enrolment: Enrolment | null | undefined,
  lessons: Lesson[],
  isStaffOverride: boolean = false
): EnrolmentUnitAccessInfo {
  const totalUnitsCount = lessons.length;

  if (isStaffOverride) {
    const allIds = new Set(lessons.map((l) => l.id));
    return {
      isEnrolledActive: true,
      accessScope: 'full',
      isFullCourse: true,
      ownedUnitIds: allIds,
      ownedCount: totalUnitsCount,
      totalUnitsCount,
      remainingUnitsCount: 0,
      paidPercentage: 100,
    };
  }

  if (!enrolment || enrolment.status !== 'active') {
    return {
      isEnrolledActive: false,
      accessScope: 'none',
      isFullCourse: false,
      ownedUnitIds: new Set<string>(),
      ownedCount: 0,
      totalUnitsCount,
      remainingUnitsCount: totalUnitsCount,
      paidPercentage: 0,
    };
  }

  const isPartial = enrolment.accessScope === 'partial_units';
  if (!isPartial) {
    const allIds = new Set(lessons.map((l) => l.id));
    return {
      isEnrolledActive: true,
      accessScope: 'full',
      isFullCourse: true,
      ownedUnitIds: allIds,
      ownedCount: totalUnitsCount,
      totalUnitsCount,
      remainingUnitsCount: 0,
      paidPercentage: 100,
    };
  }

  const paidIds = new Set<string>(enrolment.paidUnitIds || []);
  // A learner pays for whole modules, so a sub-module added to a paid module later is theirs too (the server has the same rule).
  const paidModules = new Set(lessons.filter((l) => l.moduleId && paidIds.has(l.id)).map((l) => l.moduleId));
  const ownedSet = new Set<string>([...paidIds, ...lessons.filter((l) => l.moduleId && paidModules.has(l.moduleId)).map((l) => l.id)]);
  const ownedCount = lessons.filter((l) => ownedSet.has(l.id)).length;
  const remainingUnitsCount = Math.max(0, totalUnitsCount - ownedCount);
  const allOwned = totalUnitsCount > 0 && remainingUnitsCount === 0;

  return {
    isEnrolledActive: true,
    accessScope: allOwned ? 'full' : 'partial_units',
    isFullCourse: allOwned,
    ownedUnitIds: ownedSet,
    ownedCount,
    totalUnitsCount,
    remainingUnitsCount,
    paidPercentage: enrolment.paidPercentage ?? (totalUnitsCount > 0 ? Math.round((ownedCount / totalUnitsCount) * 100) : 0),
  };
}

/**
 * Is a part of the course open to the learner? Modules never wait for each other: the learner starts with any module
 * they have. Inside a module the sub-modules open in order, each one after the sub-module before it is finished.
 */
export function isOwnedUnitSequentiallyUnlocked(
  lessonIndex: number,
  lessonsList: Lesson[],
  progressList: Progress[],
  enrolment: Enrolment | null | undefined,
  isStaffOverride: boolean = false
): { isOwned: boolean; isSequentiallyUnlocked: boolean; blockingUnitIndex: number | null } {
  const lesson = lessonsList[lessonIndex];
  if (!lesson) {
    return { isOwned: false, isSequentiallyUnlocked: false, blockingUnitIndex: null };
  }

  if (isStaffOverride) {
    return { isOwned: true, isSequentiallyUnlocked: true, blockingUnitIndex: null };
  }

  const access = getEnrolmentUnitAccess(enrolment, lessonsList, false);
  if (!access.isEnrolledActive) {
    return { isOwned: false, isSequentiallyUnlocked: false, blockingUnitIndex: null };
  }

  const isOwned = access.isFullCourse || access.ownedUnitIds.has(lesson.id);
  if (!isOwned) {
    return { isOwned: false, isSequentiallyUnlocked: false, blockingUnitIndex: null };
  }

  // The sub-module before it in the same module. A part that is a module itself waits for nothing.
  let prevOwnedIdx: number | null = null;
  for (let i = lessonIndex - 1; lesson.moduleId && i >= 0; i--) {
    if (lessonsList[i]?.moduleId === lesson.moduleId) {
      prevOwnedIdx = i;
      break;
    }
  }

  if (prevOwnedIdx === null) {
    return { isOwned: true, isSequentiallyUnlocked: true, blockingUnitIndex: null };
  }

  const prevOwnedLesson = lessonsList[prevOwnedIdx];
  const prevCompleted = progressList.some(
    (p) => p.lessonId === prevOwnedLesson.id && p.completionStatus === 'completed'
  );

  return {
    isOwned: true,
    isSequentiallyUnlocked: prevCompleted,
    blockingUnitIndex: prevCompleted ? null : prevOwnedIdx,
  };
}

/**
 * "Module 2: Building the tracker" for display. Titles that already start with
 * "Module <number>" are shown as they are, so the number is not repeated.
 */
export function formatUnitLabel(index: number, title: string | undefined, number = ''): string {
  const clean = (title || '').trim();
  if (/^(unit|module)\s*\d+\b/i.test(clean)) return clean;
  if (number.includes('.')) return `${number} ${clean}`.trim();
  if (number === '–') return clean;
  return clean ? `Module ${number || index + 1}: ${clean}` : `Module ${number || index + 1}`;
}
