import type { Course, Enrolment, Lesson, UnitPaymentOrder } from '../types';
import { moduleGroups } from './academicStructure';
import { resolveCoursePricing } from './forex';
import { computeUnitOrderSummary, formatUnitLabel, getEnrolmentUnitAccess, type UnitOrderSummary } from './unitPricing';

/** What a learner can pay for: always a whole module, with everything inside it. */
export interface PayableModule {
  id: string;
  /** "Module 2: Basic Mathematics" */
  title: string;
  /** "Module 2", for a module whose name is not shown yet. */
  label: string;
  units: Lesson[];
}

type PricedCourse = Pick<Course, 'isFree' | 'priceUgx' | 'priceUsd'> & Partial<Pick<Course, 'modules' | 'year' | 'semester'>>;

/** The modules of a course in study order. A part that is in no module counts as a module of its own. */
export const payableModules = (units: Lesson[], course: Partial<Pick<Course, 'modules' | 'year' | 'semester'>> | null | undefined): PayableModule[] =>
  moduleGroups(units, course).flatMap((group) =>
    group.module
      ? [{ id: group.module.id, title: `Module ${group.number}: ${group.module.title}`, label: `Module ${group.number}`, units: group.units.map((u) => u.unit) }]
      : group.units.map((u) => ({ id: u.unit.id, title: formatUnitLabel(u.globalIndex, u.unit.title, u.number), label: u.number === '–' ? 'One more module' : `Module ${u.number}`, units: [u.unit] })),
  );

/**
 * What a paid course contains is shown step by step (owner's wish, 31 Dec 2026): nothing before the learner is enrolled;
 * then the modules they have and the next one. A free course and a whole-course learner see everything.
 * The database has the same rule (get_course_lessons), so a hidden part has no name here anyway.
 */
export const shownModules = (modules: PayableModule[], course: PricedCourse, enrolment: Enrolment | null | undefined, owned: Set<string>, seesAll = false): PayableModule[] => {
  if (seesAll || resolveCoursePricing(course).isFree) return modules;
  if (enrolment?.status !== 'active') return [];
  const next = lockedModules(modules, owned)[0];
  return modules.filter((m) => m === next || m.units.every((u) => owned.has(u.id)));
};

/** The ids of the parts inside these modules. */
export const partIds = (modules: PayableModule[]): Set<string> => new Set(modules.flatMap((m) => m.units.map((u) => u.id)));

/** The module that a sub-module belongs to. */
export const payableModuleOf = (unitId: string, modules: PayableModule[]): PayableModule | undefined =>
  modules.find((m) => m.units.some((u) => u.id === unitId));

/** The modules that are not open to the learner yet. */
export const lockedModules = (modules: PayableModule[], owned: Set<string>): PayableModule[] =>
  modules.filter((m) => m.units.some((u) => !owned.has(u.id)));

/** Completes a choice: one sub-module brings its whole module. Parts that the learner has are left out. */
export const wholeModules = (unitIds: string[], modules: PayableModule[], owned: Set<string>): string[] =>
  modules
    .filter((m) => m.units.some((u) => unitIds.includes(u.id)))
    .flatMap((m) => m.units.map((u) => u.id))
    .filter((id) => !owned.has(id));

/** The price of one whole module: exactly what an order with only this module costs. */
export const moduleFee = (module: PayableModule, course: PricedCourse, units: Lesson[], owned: Set<string>, ugxPerUsd?: number): UnitOrderSummary =>
  computeUnitOrderSummary(course, 'selected_units', module.units.map((u) => u.id), units, owned, ugxPerUsd);

/** What a payment request really asks for, and what it costs by the prices of the course itself. */
export interface CheckedRequest {
  /** Tells whether the learner changed the request in the meantime. */
  mark: string;
  /** Every part of the chosen modules that the learner does not have yet. */
  unitIds: string[];
  scope: 'full' | 'partial_units';
  whole: boolean;
  modules: { title: string; priceUgx: number }[];
  amountUgx: number;
  amountUsd: number;
  percentagePaid: number;
  /** What the learner's own browser wrote in the request. */
  requestedUgx: number;
  differs: boolean;
}

export const waitingRequest = (enrolment: Enrolment): UnitPaymentOrder | undefined =>
  [...(enrolment.paymentOrders || [])].reverse().find((o) => o.status === 'requested');

export const requestMark = (order: UnitPaymentOrder): string => JSON.stringify([order.id, order.scope, order.unitIds, order.amountUgx]);

/** Nothing when there is no request, or when it names nothing of this course that can still be opened. */
export function checkRequest(enrolment: Enrolment, course: PricedCourse, lessons: Lesson[], ugxPerUsd?: number): CheckedRequest | null {
  const request = waitingRequest(enrolment);
  // The learner saw and chose from the published parts only.
  const units = lessons.filter((l) => l.publicationStatus !== 'draft');
  if (!request || units.length === 0) return null;
  const owned = new Set(units.map((u) => u.id).filter((id) => getEnrolmentUnitAccess(enrolment, units).ownedUnitIds.has(id)));
  const all = payableModules(units, course);
  const asked = Array.isArray(request.unitIds) ? request.unitIds : [];
  const unitIds = wholeModules(request.scope === 'full' ? units.map((u) => u.id) : asked, all, owned);
  if (unitIds.length === 0) return null;
  const order = computeUnitOrderSummary(course, request.scope === 'full' ? 'full' : 'selected_units', unitIds, units, owned, ugxPerUsd);
  const requestedUgx = Math.max(0, Math.round(Number(request.amountUgx) || 0));
  return {
    mark: requestMark(request),
    unitIds,
    scope: order.willCompleteFullCourse ? 'full' : 'partial_units',
    whole: order.willCompleteFullCourse && owned.size === 0,
    modules: all
      .filter((m) => m.units.some((u) => unitIds.includes(u.id)))
      .map((m) => ({ title: m.title, priceUgx: moduleFee(m, course, units, owned, ugxPerUsd).amountUgx })),
    amountUgx: order.amountUgx,
    amountUsd: order.amountUsd,
    percentagePaid: order.percentageToPay,
    requestedUgx,
    // The last shilling can differ when a course fee is shared out by percentages.
    differs: Math.abs(requestedUgx - order.amountUgx) > 1,
  };
}
