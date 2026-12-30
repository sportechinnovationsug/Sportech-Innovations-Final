import { SPORTS_LIST } from '../data/shopData';
import type { Sport, SportDefinition } from '../types';

/** Sports that already have a Shop group under another name. */
const GROUP: Record<string, string> = { athletics: 'running', track: 'running', soccer: 'football', boxing: 'combat', 'martial-arts': 'combat', wrestling: 'combat', badminton: 'tennis', squash: 'tennis' };

/** The Shop groups, then the other sports of "Our Sports Offer", then "Multi-Sport". */
export function shopSports(ours: Pick<Sport, 'id' | 'name'>[]): SportDefinition[] {
  const groups = SPORTS_LIST.filter((s) => s.id !== 'other');
  const own = ours
    .filter((s) => !groups.some((g) => g.id === (GROUP[s.id] || s.id)))
    .map((s) => ({ id: s.id, name: s.name, icon: s.id, description: `Match equipment, training gear and club kit for ${s.name.toLowerCase()}.` }));
  return [...groups, ...own, ...SPORTS_LIST.filter((s) => s.id === 'other')];
}
