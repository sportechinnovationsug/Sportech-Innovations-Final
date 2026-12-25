import { Course, Sport } from '../types';
import { formatSportDisciplineLabel } from './certificateConfig';

/** A sport's display name: the managed name if there is one, otherwise a tidy version of its id. */
export function sportDisplayName(sportId: string | undefined | null, sports: Pick<Sport, 'id' | 'name'>[]): string {
  if (!sportId || sportId === 'all-sports' || sportId === 'all') return '';
  return sports.find((s) => s.id === sportId)?.name || formatSportDisciplineLabel(sportId) || '';
}

/**
 * Sports for the catalogue's filter: the managed list first (in its own order), then any
 * sport the courses use that is not in that list, A to Z. `selectedId` is always included.
 */
export function catalogueSportOptions(
  courses: Pick<Course, 'sportId'>[],
  sports: Pick<Sport, 'id' | 'name'>[],
  selectedId = 'all'
): Array<{ id: string; name: string }> {
  const known = new Set(sports.map((s) => s.id));
  const extra = new Map<string, string>();
  [...courses.map((c) => c.sportId), selectedId].forEach((id) => {
    const name = sportDisplayName(id, sports);
    if (id && name && !known.has(id)) extra.set(id, name);
  });
  return [
    ...sports.map((s) => ({ id: s.id, name: sportDisplayName(s.id, sports) })),
    ...Array.from(extra, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
  ];
}

/**
 * How the catalogue opens: one grid when most categories hold a single course (headings would
 * leave one card per row), otherwise grouped by category.
 */
export function defaultCatalogueView(courses: Pick<Course, 'category'>[]): 'grouped' | 'grid' {
  const counts = new Map<string, number>();
  courses.forEach((c) => {
    const key = (c.category || '').trim().toLowerCase();
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
  });
  const single = Array.from(counts.values()).filter((n) => n === 1).length;
  return single > counts.size / 2 ? 'grid' : 'grouped';
}
