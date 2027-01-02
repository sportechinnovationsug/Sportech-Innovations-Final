/** What is counted about the use of the application. The rules are in 20270102000088_app_use.sql. */
export type SearchPlace = 'courses' | 'shop' | 'podcast' | 'help' | 'news';
export type UseStep = 'join_open' | 'course_open' | 'enrol_open' | 'enrol_done' | 'lesson_open' | 'lesson_done' | 'product_open' | 'cart_add' | 'checkout_open' | 'order_done';
export interface UseItem { k: 'visit' | 'page' | 'search' | 'none' | 'nothing' | 'step' | 'device'; n: string; c: number }

export interface Named { name: string; n: number }
export interface AppUse {
  days: 7 | 30 | 90;
  /** The first day with numbers. */
  since: string | null;
  /** visitors: devices, each counted once. fresh: devices that came for the first time. In steps, v: devices of that day. */
  visits: { total: number; visitors: number; fresh: number; before: number | null; steps: { from: string; n: number; v: number }[]; devices: Record<string, number>; hours: Record<string, number> };
  pages: Named[];
  courses: Named[];
  products: Named[];
  searches: { place: SearchPlace; n: number; none: number }[];
  nothing: { place: SearchPlace; words: string; n: number }[];
  steps: Record<string, number>;
}

/** Words of a search that may be kept: no email address, no long number, no web address. Null: only the number counts. */
export function wordsToKeep(query: string): string | null {
  const words = query.toLowerCase().replace(/\s+/g, ' ').trim();
  if (words.length < 3 || words.length > 40 || /@|\d([ .-]?\d){5}|https?:|www\./.test(words)) return null;
  return words;
}

const PAGES: Record<string, string> = {
  innovations: 'Sportech Innovations, first page', gateway: 'Education, first page', home: 'Education, home', courses: 'List of courses', 'learner-dashboard': 'My courses', 'my-account': 'My account', about: 'About us', contact: 'Contact',
  'sportech-podcast': 'Podcast', 'sportech-shop': 'Shop', 'sportech-fitness': 'Fitness', 'verify-certificate': 'Check a certificate', 'code-academy': 'Code Academy', 'athlete-education': 'Athlete Academy', 'coach-education': 'Coaches Academy', 'referees-academy': 'Referees Academy',
};
export const pageName = (name: string): string => PAGES[name] || name.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
/** The page for the counter; null for pages of the staff. */
export function pageKey(view: string, academy: string | null, courseId?: string | null): string | null {
  if (view === 'admin') return null;
  if (view === 'course-detail') return courseId ? `course:${courseId}` : null;
  if (view === 'platform-home') return academy || 'home';
  return view === 'sportech-talks' ? 'sportech-podcast' : view;
}

export const PLACES: Record<SearchPlace, string> = { courses: 'Courses', shop: 'Shop', podcast: 'Podcast', help: 'Help Centre', news: 'News' };

export const PATHS: { title: string; steps: { id: string; label: string }[] }[] = [
  { title: 'Joining', steps: [{ id: 'join_open', label: 'Opened the sign-in and join window' }, { id: 'joined', label: 'Made an account' }] },
  { title: 'Starting a course', steps: [{ id: 'course_open', label: 'Opened a course' }, { id: 'enrol_open', label: 'Pressed enrol' }, { id: 'enrol_done', label: 'Enrolled, or asked to pay' }] },
  { title: 'Learning', steps: [{ id: 'lesson_open', label: 'Opened a sub-module' }, { id: 'lesson_done', label: 'Finished a sub-module' }] },
  { title: 'Buying in the Shop', steps: [{ id: 'product_open', label: 'Opened a product' }, { id: 'cart_add', label: 'Put it in the bag' }, { id: 'checkout_open', label: 'Opened the checkout' }, { id: 'order_done', label: 'Sent the order' }] },
];
/** Below this a percentage says more than the numbers can carry. */
export const ENOUGH = 30;
export const ENOUGH_TO_COMPARE = 100;
/** "25%", or "3 of 12" while the numbers are small. */
export const part = (n: number, all: number): string => (all >= ENOUGH ? `${Math.round((n / all) * 100)}%` : `${n} of ${all}`);
/** The change in percent; null when one of the two is too small to compare. */
export const change = (now: number, before: number | null): number | null => (before !== null && now >= ENOUGH_TO_COMPARE && before >= ENOUGH_TO_COMPARE ? Math.round(((now - before) / before) * 100) : null);

/** What a browser tells once a day: 'new', or how many days ago it came last. Null: counted today already. */
export function deviceKey(last: string | null, today: string): string | null {
  if (last === today) return null;
  const days = last && /^\d{4}-\d{2}-\d{2}$/.test(last) ? Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000) : 0;
  return days > 0 ? `d${Math.min(90, days)}` : 'new';
}

export interface PathStep { id: string; label: string; n: number; share: number | null; lost: number | null }
/** Each step with its share of the first one, and how many stopped before it. */
export function pathSteps(path: (typeof PATHS)[number], counts: Record<string, number>): PathStep[] {
  const ns = path.steps.map((s) => counts[s.id] || 0);
  return path.steps.map((s, i) => ({ ...s, n: ns[i], share: ns[0] > 0 && ns[i] <= ns[0] ? Math.round((ns[i] / ns[0]) * 100) : null, lost: i > 0 && ns[i - 1] >= ns[i] ? ns[i - 1] - ns[i] : null }));
}
/** The step with the biggest loss; null for a path of two steps, or when there are too few people to say so. */
export function biggestLoss(steps: PathStep[]): number | null {
  if (steps.length < 3 || steps[0].n < ENOUGH) return null;
  let at: number | null = null;
  steps.forEach((s, i) => { if (s.lost && s.lost > (at === null ? 0 : steps[at].lost || 0)) at = i; });
  return at;
}

/** '08' to '11' → "8:00 to 11:00": the three busiest hours that follow each other. */
export function busiestHours(hours: Record<string, number>): string | null {
  const at = (h: number) => hours[String(h % 24).padStart(2, '0')] || 0;
  let best = 0;
  let from = -1;
  for (let h = 0; h < 24; h += 1) { const sum = at(h) + at(h + 1) + at(h + 2); if (sum > best) { best = sum; from = h; } }
  return from < 0 ? null : `${from}:00 to ${(from + 3) % 24}:00`;
}
