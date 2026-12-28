/** Sportech Fitness, piece F12: what results of fitness tests mean. Pure rules, no screen. */

import { sayEnglish, type Say } from './fitnessTexts';

/** times: how many. hold: seconds, longer is better. race: seconds, shorter is better. distance: metres. */
export type TestMeasure = 'times' | 'hold' | 'race' | 'distance';

export interface TestResult {
  id: string;
  /** null: the test was deleted. */
  testId: string | null;
  testName: string;
  measure: TestMeasure;
  value: number;
  doneAt: string;
}

const tidy = (n: number) => String(Math.round(n * 100) / 100);
const seconds = (n: number) => {
  const all = Math.round(n * 100) / 100;
  if (all < 60) return `${tidy(all)} s`;
  const rest = Math.round((all % 60) * 100) / 100;
  return `${Math.floor(all / 60)} min${rest ? ` ${tidy(rest)} s` : ''}`;
};

export const resultText = (m: TestMeasure, value: number, say: Say = sayEnglish) =>
  m === 'times' ? say(value === 1 ? '{n} time' : '{n} times', { n: tidy(value) }) : m === 'distance' ? `${tidy(value)} m` : seconds(value);

export const isBetter = (m: TestMeasure, a: number, b: number) => (m === 'race' ? a < b : a > b);

/** Compared with the time before, without praise or blame. */
export const changeText = (m: TestMeasure, value: number, before: number, say: Say = sayEnglish) => {
  const by = Math.round(Math.abs(value - before) * 100) / 100;
  if (by === 0) return say('The same as last time');
  const more = value > before;
  if (m === 'times') return say(more ? '{n} more than last time' : '{n} fewer than last time', { n: tidy(by) });
  if (m === 'distance') return say(more ? '{n} further than last time' : '{n} less than last time', { n: `${tidy(by)} m` });
  if (m === 'race') return say(more ? '{n} slower than last time' : '{n} faster than last time', { n: seconds(by) });
  return say(more ? '{n} longer than last time' : '{n} shorter than last time', { n: seconds(by) });
};

/** A typed number, with a point or a comma; null when it is not one. */
export const numberOf = (text: string): number | null => {
  const t = text.trim().replace(',', '.');
  return /^\d{1,5}(\.\d{1,2})?$/.test(t) ? Number(t) : null;
};

/** Minutes and seconds as typed; empty minutes are 0. null when it is not a time. */
export const timeOf = (minutes: string, secs: string): number | null => {
  const m = minutes.trim() ? numberOf(minutes) : 0;
  const s = secs.trim() ? numberOf(secs) : 0;
  if (m === null || s === null || !Number.isInteger(m) || (minutes.trim() && s >= 60) || (!minutes.trim() && !secs.trim())) return null;
  return Math.round((m * 60 + s) * 100) / 100;
};

/** What is wrong with a result, in plain words. Empty = fine. The same limits are checked again when saving. */
export const resultProblem = (m: TestMeasure, value: number | null): string => {
  if (value === null) return m === 'times' ? 'Please enter how many times, for example 23.' : m === 'distance' ? 'Please enter the metres, for example 2.15.' : 'Please enter your time, for example 0 minutes and 45 seconds.';
  if (m === 'times') return Number.isInteger(value) && value <= 2000 ? '' : 'Please enter a whole number up to 2000.';
  if (m === 'distance') return value >= 0.01 && value <= 50000 ? '' : 'Please check the metres.';
  return value >= 0.1 && value <= 21600 ? '' : 'Please check the time.';
};

export interface TestProgress { key: string; testId: string | null; name: string; measure: TestMeasure; results: TestResult[]; first: TestResult; best: TestResult; latest: TestResult }

/** Results by test, the test done last comes first. `all` is newest first, and so are the results of a test. */
export const testProgress = (all: TestResult[]): TestProgress[] => {
  const groups = new Map<string, TestResult[]>();
  for (const r of all) {
    const key = r.testId ?? `deleted:${r.testName}:${r.measure}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups].map(([key, results]) => ({
    key, testId: results[0].testId, name: results[0].testName, measure: results[0].measure, results,
    first: results[results.length - 1], latest: results[0],
    best: results.reduce((b, r) => (isBetter(r.measure, r.value, b.value) ? r : b)),
  }));
};

/** Points of the small line, oldest first, between 0 and 1. Up is always better, also for a race. */
export const linePoints = (results: TestResult[], most = 12): Array<{ x: number; y: number }> => {
  const shown = results.slice(0, most).reverse();
  const values = shown.map((r) => (r.measure === 'race' ? -r.value : r.value));
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  return values.map((v, i) => ({ x: shown.length > 1 ? i / (shown.length - 1) : 0.5, y: span ? (v - low) / span : 0.5 }));
};
