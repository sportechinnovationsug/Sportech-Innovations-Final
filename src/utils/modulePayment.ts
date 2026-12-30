import type { Course, Lesson } from '../types';
import { moduleGroups } from './academicStructure';
import { computeUnitOrderSummary, formatUnitLabel, type UnitOrderSummary } from './unitPricing';

/** What a learner can pay for: always a whole module, with everything inside it. */
export interface PayableModule {
  id: string;
  /** "Module 2: Basic Mathematics" */
  title: string;
  units: Lesson[];
}

type PricedCourse = Pick<Course, 'isFree' | 'priceUgx' | 'priceUsd'> & Partial<Pick<Course, 'modules' | 'year' | 'semester'>>;

/** The modules of a course in study order. A part that is in no module counts as a module of its own. */
export const payableModules = (units: Lesson[], course: Partial<Pick<Course, 'modules' | 'year' | 'semester'>> | null | undefined): PayableModule[] =>
  moduleGroups(units, course).flatMap((group) =>
    group.module
      ? [{ id: group.module.id, title: `Module ${group.number}: ${group.module.title}`, units: group.units.map((u) => u.unit) }]
      : group.units.map((u) => ({ id: u.unit.id, title: formatUnitLabel(u.globalIndex, u.unit.title, u.number), units: [u.unit] })),
  );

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
