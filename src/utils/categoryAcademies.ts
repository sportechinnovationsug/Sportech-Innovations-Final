import type { CourseCategory, ServiceId } from '../types';

/**
 * Which academies a course category belongs to: one, some or all.
 * `serviceIds` holds the list when it is two or three; `serviceId` stays 'all' or the one academy,
 * as categories were saved before.
 */
export const ACADEMY_IDS: ServiceId[] = ['code-academy', 'athlete-education', 'coach-education', 'referees-academy'];

type Scope = Pick<CourseCategory, 'serviceId' | 'serviceIds'>;

export const categoryAcademies = (cat: Partial<Scope>): ServiceId[] => {
  const some = ACADEMY_IDS.filter((id) => Array.isArray(cat.serviceIds) && cat.serviceIds.includes(id));
  if (some.length > 0) return some;
  return cat.serviceId && cat.serviceId !== 'all' ? [cat.serviceId] : ACADEMY_IDS;
};

export const categoryInAcademy = (cat: Partial<Scope>, academy: ServiceId): boolean => categoryAcademies(cat).includes(academy);

/** The two fields to save for a choice of academies. */
export const academyScope = (academies: ServiceId[]): Required<Scope> => {
  const chosen = ACADEMY_IDS.filter((id) => academies.includes(id));
  if (chosen.length === 1) return { serviceId: chosen[0], serviceIds: [] };
  return { serviceId: 'all', serviceIds: chosen.length === ACADEMY_IDS.length ? [] : chosen };
};
