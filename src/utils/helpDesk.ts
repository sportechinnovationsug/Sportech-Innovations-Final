/** The help desk of the Monitoring Centre. The rules are in 20270102000085_help_desk.sql. */
export type CaseShow = 'waiting' | 'answered' | 'closed';
export type CaseState = 'new' | 'in_review' | 'responded' | 'archived';
export type CaseAction = 'take' | 'give' | 'close' | 'open' | 'urgent' | 'normal';
export interface CaseRow {
  id: string;
  number: number;
  subject: string;
  service: string;
  child: boolean;
  name: string;
  status: CaseState;
  urgent: boolean;
  late: boolean;
  handler: string | null;
  handlerName: string | null;
  mine: boolean;
  sentAt: string;
  waitingSince: string;
  lastAt: string;
  wroteBack: boolean;
  start: string;
}
export interface CaseEntry { id: string; kind: 'answer' | 'person' | 'note' | 'event'; body: string; by: string | null; at: string; email: 'waiting' | 'sent' | 'failed' | null }
export interface CaseFull extends CaseRow { email: string | null; phone: string | null; message: string; canEmail: boolean; others: number; firstAnswerAt: string | null; entries: CaseEntry[] }
export interface CaseList { counts: Record<CaseShow, number>; cases: CaseRow[]; team: { uid: string; name: string }[] }
export interface ReadyAnswer { id: string; title: string; body: string }

export const isWaiting = (c: Pick<CaseRow, 'status'>): boolean => c.status === 'new' || c.status === 'in_review';

/** "3 hours", "2 days": how long somebody has waited. */
export function waited(from: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(from)) / 60_000));
  const say = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (minutes < 1) return 'less than a minute';
  if (minutes < 60) return say(minutes, 'minute');
  if (minutes < 48 * 60) return say(Math.floor(minutes / 60), 'hour');
  return say(Math.floor(minutes / 1440), 'day');
}

/** A ready answer goes under what is already written, so no word is lost. */
export const addReadyAnswer = (text: string, answer: string): string => (text.trim() ? `${text.trimEnd()}\n\n${answer}` : answer);

const SERVICES: Record<string, string> = {
  general: 'Sportech', innovations: 'Innovations', 'sportech-innovations': 'Innovations', education: 'Education', 'sportech-education': 'Education', 'code-academy': 'Code Academy', 'athlete-education': 'Athlete Academy',
  'coach-education': 'Coaches Academy', 'referees-academy': 'Referees Academy', 'sportech-podcast': 'Podcast', 'sportech-shop': 'Shop', 'sportech-fitness': 'Fitness',
};
export const serviceName = (id: string): string => SERVICES[id] || 'Another service';
