/** The names of the four academies, as people read them. */
const ACADEMY_LABELS: Record<string, string> = {
  'code-academy': 'Code Academy',
  'athlete-education': 'Athlete Academy',
  'coach-education': 'Coaches Academy',
  'referees-academy': 'Referees Academy',
};
export const academyLabel = (id?: string | null): string => (id && ACADEMY_LABELS[id]) || 'Sportech Education';
