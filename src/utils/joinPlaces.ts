import type { ServiceId } from '../types';
import { academyLabel } from './academyLabels';

/**
 * Joining a service (owner's decision, 2 Jan 2027): everybody may look at everything. The first time a signed-in person
 * uses a service or an academy, one short question asks them to join it. The same rule everywhere.
 */
export type JoinPlace = ServiceId | 'sportech-podcast' | 'sportech-shop' | 'sportech-fitness';
interface Member {
  role?: string | null;
  registeredPlatforms?: string[];
  registeredServices?: string[];
  targetService?: string;
}
const ALONE: Record<string, [name: string, why: string]> = {
  'sportech-podcast': ['Sportech Podcast', 'to play the episodes'],
  'sportech-shop': ['Sportech Shop', 'to place your order'],
  'sportech-fitness': ['Sportech Fitness', 'to start'],
};
export const isOwnService = (place: string): boolean => Object.hasOwn(ALONE, place);

/** True when nothing has to be asked: a member, somebody of the team, or a profile that is still loading. */
export function isMemberOf(profile: Member | null | undefined, place: JoinPlace): boolean {
  if (!profile || (profile.role || 'learner') !== 'learner') return true;
  if (isOwnService(place)) return Boolean(profile.registeredPlatforms?.includes(place));
  return Boolean(profile.registeredServices?.includes(place) || profile.targetService === place || profile.targetService === 'all');
}
const inEducation = (profile: Member | null | undefined) =>
  Boolean(profile?.registeredPlatforms?.includes('sportech-education') || profile?.registeredServices?.length);

/** The words of the question. */
export function joinWords(profile: Member | null | undefined, place: JoinPlace): { title: string; text: string } {
  const same = 'You sign in the same way as now. Joining is free';
  if (isOwnService(place)) return { title: `Join ${ALONE[place][0]} ${ALONE[place][1]}`, text: `${same}, and your other services stay as they are.` };
  const academy = academyLabel(place);
  return inEducation(profile)
    ? { title: `Join ${academy} to start this course`, text: `${same}, and your other academies stay as they are.` }
    : { title: 'Join Sportech Education to start this course', text: `This course belongs to ${academy}. ${same}, and your other services stay as they are.` };
}
