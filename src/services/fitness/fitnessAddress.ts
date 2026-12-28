/** The places inside Sportech Fitness, each with its own address, so links and the phone's Back button work. */
export type FitnessPlace = { kind: 'home' } | { kind: 'my' } | { kind: 'tests' } | { kind: 'programme'; id: string } | { kind: 'test'; id: string };

const REAL_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const FITNESS_PARAMS = ['programme', 'test', 'fitness'] as const;

export const placeInAddress = (search: string): FitnessPlace => {
  const params = new URLSearchParams(search);
  for (const kind of ['programme', 'test'] as const) {
    const id = params.get(kind);
    if (id && REAL_ID.test(id)) return { kind, id };
  }
  const page = params.get('fitness');
  return page === 'my' || page === 'tests' ? { kind: page } : { kind: 'home' };
};

export const addressOf = (place: FitnessPlace, current: string): string => {
  const url = new URL(current);
  FITNESS_PARAMS.forEach((p) => url.searchParams.delete(p));
  if (place.kind === 'programme' || place.kind === 'test') url.searchParams.set(place.kind, place.id);
  if (place.kind === 'my' || place.kind === 'tests') url.searchParams.set('fitness', place.kind);
  return url.toString();
};

/** A bell message asks the open Fitness page, or the Fitness admin page, to go somewhere. */
export const FITNESS_PLACE_EVENT = 'sportech:fitness-place';
export const FITNESS_ADMIN_EVENT = 'sportech:fitness-admin';

export type FitnessBellTarget = { programme: string } | { admin: 'programmes' | 'payments' };

/** The place a bell message points to, or null when it is not about Fitness. */
export const bellTarget = (link: string): FitnessBellTarget | null => {
  if (link === 'fitness-programmes') return { admin: 'programmes' };
  if (link === 'fitness-payments') return { admin: 'payments' };
  const id = link.startsWith('fitness-programme:') ? link.slice(18) : '';
  return REAL_ID.test(id) ? { programme: id } : null;
};

let wantedSection: 'programmes' | 'payments' | null = null;
/** Remembered until the admin page is open, because it may still have to load. */
export const askAdminSection = (section: 'programmes' | 'payments'): void => {
  wantedSection = section;
  window.dispatchEvent(new Event(FITNESS_ADMIN_EVENT));
};
export const takeAdminSection = () => {
  const section = wantedSection;
  wantedSection = null;
  return section;
};

/** Opens a place of Fitness from any other page, as openHelp does for the Help Centre. App.tsx listens. */
export const OPEN_FITNESS_EVENT = 'sportech:open-fitness';
export const openFitnessPage = (place: FitnessPlace = { kind: 'home' }): void => {
  window.dispatchEvent(new CustomEvent<FitnessPlace>(OPEN_FITNESS_EVENT, { detail: place }));
};
