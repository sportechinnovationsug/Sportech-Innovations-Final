/** The places inside Sportech Fitness, each with its own address, so links and the phone's Back button work. */
export type FitnessPlace = { kind: 'home' } | { kind: 'my' } | { kind: 'programme'; id: string };

const PROGRAMME_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const placeInAddress = (search: string): FitnessPlace => {
  const params = new URLSearchParams(search);
  const id = params.get('programme');
  if (id && PROGRAMME_ID.test(id)) return { kind: 'programme', id };
  return params.get('fitness') === 'my' ? { kind: 'my' } : { kind: 'home' };
};

export const addressOf = (place: FitnessPlace, current: string): string => {
  const url = new URL(current);
  url.searchParams.delete('programme');
  url.searchParams.delete('fitness');
  if (place.kind === 'programme') url.searchParams.set('programme', place.id);
  if (place.kind === 'my') url.searchParams.set('fitness', 'my');
  return url.toString();
};
