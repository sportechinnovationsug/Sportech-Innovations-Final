import { useEffect } from 'react';
import { deviceKey, wordsToKeep, type SearchPlace, type UseItem, type UseStep } from './appUse';

/**
 * Counts how the application is used, in numbers only. Nothing here knows who somebody is: no account, no visitor number,
 * no IP address. Kept in the browser: in this tab, that the visit and each step was counted once; and the date of the last
 * visit, so that a device counts once a day.
 */
/** The privacy policy says it before the counting starts. */
export const COUNT_FROM = Date.parse('2027-01-04T00:00:00+03:00');
const TAB_KEY = 'sportech_counted';
const DAY_KEY = 'sportech_last_visit';
const WAIT = 15_000;

let allowed: boolean | null = null;
let queue = new Map<string, UseItem>();
let timer: ReturnType<typeof setTimeout> | null = null;

const refused = (): boolean => {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === '1' || n.webdriver === true;
};
const counted = (): string[] => { try { return JSON.parse(sessionStorage.getItem(TAB_KEY) || '[]') as string[]; } catch { return []; } };
/** True the first time in this tab. Without storage nothing is counted, so that no number is too high. */
function firstTime(id: string): boolean {
  const list = counted();
  if (list.includes(id)) return false;
  try { sessionStorage.setItem(TAB_KEY, JSON.stringify([...list, id])); return true; } catch { return false; }
}

export function sendCounts(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!allowed || queue.size === 0) return;
  const items = [...queue.values()].slice(0, 30);
  queue = new Map([...queue].slice(30));
  void fetch('/api/use', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-Sportech-Request': '1' }, body: JSON.stringify({ items }) }).catch(() => {});
}
function add(k: UseItem['k'], n: string): void {
  if (allowed === false || typeof window === 'undefined' || Date.now() < COUNT_FROM || refused()) return;
  const key = `${k}|${n}`;
  const item = queue.get(key);
  if (item) item.c = Math.min(20, item.c + 1);
  else if (queue.size < 60) queue.set(key, { k, n, c: 1 });
  timer ||= setTimeout(sendCounts, WAIT);
}

/** Null while it is not known who is here. People who work at Sportech are not counted. */
export function allowCounting(value: boolean | null): void {
  allowed = value;
  if (value === false) queue.clear();
}
function countDevice(): void {
  try {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala' }).format(new Date());
    const key = deviceKey(localStorage.getItem(DAY_KEY), today);
    if (!key) return;
    localStorage.setItem(DAY_KEY, today);
    if (localStorage.getItem(DAY_KEY) === today) add('device', key);
  } catch { /* Without storage a device is not counted. */ }
}
export function countPage(key: string): void {
  const width = window.innerWidth;
  if (Date.now() >= COUNT_FROM && allowed !== false && !refused()) countDevice();
  if (Date.now() >= COUNT_FROM && allowed !== false && !refused() && firstTime('visit')) add('visit', width < 640 ? 'phone' : width < 1100 ? 'tablet' : 'computer');
  add('page', key);
}
export function countStep(step: UseStep): void {
  if (Date.now() >= COUNT_FROM && allowed !== false && !refused() && firstTime(step)) add('step', step);
}

/** The search box and the list of results ask for the same words: they count once. */
const lastSearch: Partial<Record<SearchPlace, string>> = {};

/** Counts a search when the person stopped typing, and keeps the words only when nothing was found. */
export function useSearchCount(place: SearchPlace, query: string, found: number, ready = true): void {
  useEffect(() => {
    const words = query.trim();
    if (!ready || words.length < 3 || words.toLowerCase() === lastSearch[place]) return;
    const wait = setTimeout(() => {
      if (words.toLowerCase() === lastSearch[place]) return;
      lastSearch[place] = words.toLowerCase();
      add('search', place);
      if (found > 0) return;
      add('none', place);
      const keep = wordsToKeep(words);
      if (keep) add('nothing', `${place}|${keep}`);
    }, 2500);
    return () => clearTimeout(wait);
  }, [place, query, found, ready]);
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) sendCounts(); });
