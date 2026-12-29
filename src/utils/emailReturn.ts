import { addressOf, placeInAddress, type FitnessPlace } from '../services/fitness/fitnessAddress';

/**
 * The link in the confirmation email is "<address>?token_hash=...", so the address in front of it
 * cannot have a "?" of its own. A place inside Sportech Fitness is therefore written as a path,
 * /back/fitness/programme/<id>, and turned into its normal address before the app starts.
 */
const PATH = '/back/fitness';

export const emailReturnPath = (search: string): string => {
  if (new URLSearchParams(search).get('section') !== 'sportech-fitness') return '/';
  const place = placeInAddress(search);
  if (place.kind === 'home') return PATH;
  return `${PATH}/${place.kind}${'id' in place ? `/${place.id}` : ''}`;
};

/** The normal address for such a path (keeping the rest, such as the token), or null for any other address. */
export const addressAfterEmail = (href: string): string | null => {
  const url = new URL(href);
  if (url.pathname !== PATH && !url.pathname.startsWith(`${PATH}/`)) return null;
  const [kind = '', id = ''] = url.pathname.slice(PATH.length + 1).split('/');
  const place: FitnessPlace = placeInAddress(kind === 'programme' || kind === 'test' ? `?${kind}=${encodeURIComponent(id)}` : `?fitness=${encodeURIComponent(kind)}`);
  url.pathname = '/';
  url.searchParams.set('section', 'sportech-fitness');
  return addressOf(place, url.toString());
};
