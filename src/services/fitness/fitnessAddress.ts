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
