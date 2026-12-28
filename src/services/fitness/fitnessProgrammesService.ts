import { getSupabase } from '../../backend/supabase/client';
import type { ExerciseLevel, FitnessExercise } from './fitnessExercisesService';
import { SESSION_LANGUAGES, toLanguage, type SessionLanguage } from './fitnessLanguages';

/** Sportech Fitness, piece F5: training programmes (weeks > days > exercises). */
export const PROGRAMME_GOALS = {
  general: 'General fitness', strength: 'Get stronger', endurance: 'Endurance', speed: 'Speed and agility',
  flexibility: 'Flexibility', match: 'Match preparation',
} as const;
export const PROGRAMME_AUDIENCES = { everyone: 'Everyone', athletes: 'Athletes and players', teams: 'Teams, schools and clubs' } as const;
export const PROGRAMME_LIMITS = { name: 80, summary: 300, dayTitle: 60, weeks: 12, days: 7, items: 20 } as const;
export const ITEM_RANGE = { sets: [1, 10], pause: [0, 600], reps: [1, 200], seconds: [5, 3600] } as const;

export type ProgrammeGoal = keyof typeof PROGRAMME_GOALS;
export type ProgrammeAudience = keyof typeof PROGRAMME_AUDIENCES;

export interface PlanItem { id: string; exercise: string; sets: number; kind: 'reps' | 'seconds'; amount: number; pause: number }
export interface PlanDay { id: string; title: string; rest: boolean; items: PlanItem[] }
export interface PlanWeek { id: string; days: PlanDay[] }

export interface ProgrammeInput {
  name: string;
  summary: string;
  picture: string | null;
  level: ExerciseLevel;
  goal: ProgrammeGoal;
  audience: ProgrammeAudience;
  language: SessionLanguage;
  /** Paid once, in Ugandan shillings; 0 = free. */
  priceUgx: number;
  plan: PlanWeek[];
}

/** Piece F6: draft > waiting > approved, or returned with a note. Only an approved one can be shown. */
export const PROGRAMME_STATUS = { draft: 'Not checked', waiting: 'Waiting for checking', approved: 'Approved', returned: 'Sent back' } as const;
export type ProgrammeStatus = keyof typeof PROGRAMME_STATUS;

export interface FitnessProgramme extends ProgrammeInput {
  id: string;
  isShown: boolean;
  status: ProgrammeStatus;
  note: string;
  changedBy: string;
  checkedByName: string;
  checkedAt: string;
  updatedAt: string;
  /** When the version was approved that people with this programme keep. '' = never. */
  keptAt: string;
  /** Closed for everyone, because something was not safe. The next approval opens it. */
  closedAt: string;
}

const newId = () => crypto.randomUUID();
export const newItem = (exercise: string): PlanItem => ({ id: newId(), exercise, sets: 3, kind: 'reps', amount: 10, pause: 60 });
export const newDay = (): PlanDay => ({ id: newId(), title: '', rest: false, items: [] });
export const newWeek = (): PlanWeek => ({ id: newId(), days: [newDay()] });
export const newProgramme = (): ProgrammeInput => ({
  name: '', summary: '', picture: null, level: 'beginner', goal: 'general', audience: 'everyone', language: 'en', priceUgx: 0, plan: [newWeek()],
});

/** Copies get their own ids, because people's progress belongs to one day only. */
export const copyDay = (d: PlanDay): PlanDay => ({ ...d, id: newId(), items: d.items.map((i) => ({ ...i, id: newId() })) });
export const copyWeek = (w: PlanWeek): PlanWeek => ({ id: newId(), days: w.days.map(copyDay) });
export const insertAfter = <T,>(list: T[], index: number, item: T): T[] => [...list.slice(0, index + 1), item, ...list.slice(index + 1)];
export const moveItem = <T,>(list: T[], index: number, by: number): T[] => {
  const to = index + by;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
};

export const PRICE_RANGE = [1000, 5000000] as const;
/** A typed price: "20,000" or "20 000". Empty = 0 (free); null = not a possible price. */
export const priceOf = (text: string): number | null => {
  const t = text.replace(/[\s,]/g, '');
  if (!t) return 0;
  const n = /^\d{1,9}$/.test(t) ? Number(t) : NaN;
  return n === 0 || (n >= PRICE_RANGE[0] && n <= PRICE_RANGE[1]) ? n : null;
};

const outside = (n: number, [min, max]: readonly [number, number]) => !Number.isInteger(n) || n < min || n > max;

/** What is still wrong or missing, in plain words. Empty = fine. `complete`: ready to be checked. */
export function programmeProblem(p: ProgrammeInput, exercises: Map<string, FitnessExercise>, complete: boolean): string {
  if (p.name.trim().length < 2) return 'Please give the programme a name.';
  for (const [w, week] of p.plan.entries()) {
    for (const [d, day] of week.days.entries()) {
      for (const item of day.items) {
        const where = `Week ${w + 1}, day ${d + 1}, ${exercises.get(item.exercise)?.name || 'exercise'}`;
        if (!exercises.has(item.exercise)) return `${where}: this exercise is no longer in the library. Please take it out.`;
        if (outside(item.sets, ITEM_RANGE.sets)) return `${where}: sets must be 1 to 10.`;
        if (outside(item.amount, ITEM_RANGE[item.kind])) return item.kind === 'reps' ? `${where}: repetitions must be 1 to 200.` : `${where}: seconds must be 5 to 3600.`;
        if (outside(item.pause, ITEM_RANGE.pause)) return `${where}: the rest must be 0 to 600 seconds.`;
      }
    }
  }
  if (!complete) return '';
  if (!p.summary.trim()) return 'Before this programme can be checked, please write a short text.';
  if (!p.plan.some((w) => w.days.some((d) => d.items.length))) return 'Before this programme can be checked, please add exercises.';
  for (const [w, week] of p.plan.entries()) {
    if (!week.days.length) return `Week ${w + 1} has no days yet.`;
    for (const [d, day] of week.days.entries()) {
      if (!day.rest && !day.items.length) return `Week ${w + 1}, day ${d + 1} has no exercises yet. Add some, or make it a rest day.`;
      const hidden = day.items.find((i) => !exercises.get(i.exercise)?.isShown);
      if (hidden) return `“${exercises.get(hidden.exercise)?.name}” is still hidden. Show it under Exercises first.`;
    }
  }
  return '';
}

/** Exercises whose video is in another language than the programme. A hint only: a trainer may want this. */
export function otherLanguages(p: Pick<ProgrammeInput, 'plan' | 'language'>, exercises: Map<string, FitnessExercise>): string {
  const used = new Set(p.plan.flatMap((w) => w.days.flatMap((d) => d.items.map((i) => i.exercise))));
  const other = [...used].map((id) => exercises.get(id)).filter((e) => e && e.language !== p.language);
  if (!other.length) return '';
  return `This programme is in ${SESSION_LANGUAGES[p.language]}, but these videos are not: ${other.map((e) => `${e!.name} (${SESSION_LANGUAGES[e!.language]})`).join(', ')}.`;
}

export const programmeSize = (plan: PlanWeek[]) => {
  const days = plan.flatMap((w) => w.days);
  return { weeks: plan.length, training: days.filter((d) => !d.rest).length };
};

const toColumns = (p: ProgrammeInput) => ({
  name: p.name.trim(),
  summary: p.summary.trim(),
  picture: p.picture,
  level: p.level,
  goal: p.goal,
  audience: p.audience,
  language: p.language,
  price_ugx: p.priceUgx,
  plan: p.plan.map((w) => ({ id: w.id, days: w.days.map((d) => ({ id: d.id, title: d.title.trim(), rest: d.rest, items: d.rest ? [] : d.items })) })),
});

type Row = Record<string, unknown>;
const fromRow = (r: Row): FitnessProgramme => ({
  id: String(r.id),
  name: String(r.name),
  summary: String(r.summary ?? ''),
  picture: (r.picture as string) || null,
  level: r.level as ExerciseLevel,
  goal: r.goal as ProgrammeGoal,
  audience: r.audience as ProgrammeAudience,
  language: toLanguage(r.language),
  priceUgx: Number(r.price_ugx) || 0,
  plan: (r.plan as PlanWeek[]) || [],
  isShown: r.is_shown === true,
  status: (r.status as ProgrammeStatus) || 'draft',
  note: (r.check_note as string) || '',
  changedBy: (r.changed_by as string) || '',
  checkedByName: (r.checked_by_name as string) || '',
  checkedAt: (r.checked_at as string) || '',
  updatedAt: String(r.updated_at ?? ''),
  keptAt: (r.kept_at as string) || '',
  closedAt: (r.closed_at as string) || '',
});

function fail(error: { code?: string; message?: string }): never {
  if (error.code === '23505') throw new Error('There is already a programme with this name in this language. Please choose another name.');
  if (error.code === '23503') throw new Error('One of the exercises was deleted from the library. Please take it out and save again.');
  if (error.code === '23514') throw new Error('Something is missing or too long. Please check the programme.');
  if (error.code === '55000') throw new Error('This programme changed in the meantime. Please open it again.');
  if (error.code === '22023') throw new Error('Please write what must be changed.');
  if (error.code === '42501') throw new Error(/confirm your age|yourself|checker/i.test(error.message || '') ? error.message : 'Only a Fitness administrator can do this.');
  throw new Error('This did not work. Please check your connection and try again.');
}
const changed = (data: unknown[] | null) => {
  if (!data?.length) throw new Error('This programme was not found. It may have been deleted by someone else.');
};
const table = () => getSupabase().from('fitness_programmes');

export const fitnessProgrammesService = {
  async list(): Promise<FitnessProgramme[]> {
    const { data, error } = await table().select('*').order('name').limit(500);
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(fromRow);
  },
  async create(input: ProgrammeInput): Promise<string> {
    const { data, error } = await table().insert(toColumns(input)).select('id').single();
    if (error) fail(error);
    return String(data!.id);
  },
  async update(id: string, input: ProgrammeInput): Promise<void> {
    const { data, error } = await table().update(toColumns(input)).eq('id', id).select('id');
    if (error) fail(error);
    changed(data);
  },
  async sendForCheck(id: string): Promise<void> {
    const { error } = await getSupabase().rpc('fitness_send_for_check', { p_id: id });
    if (error) fail(error);
  },
  /** `seen` is the updatedAt of what the checker looked at. */
  async check(id: string, approve: boolean, note: string, seen: string): Promise<void> {
    const { error } = await getSupabase().rpc('fitness_check_programme', { p_id: id, p_approve: approve, p_note: note.trim() || null, p_seen: seen });
    if (error) fail(error);
  },
  /** For safety: also the people who have it cannot open it until the next approval. */
  async close(id: string, note: string): Promise<void> {
    const { error } = await getSupabase().rpc('fitness_close_programme', { p_id: id, p_note: note.trim() });
    if (error) fail(error);
  },
  async setShown(id: string, isShown: boolean): Promise<void> {
    const { data, error } = await table().update({ is_shown: isShown }).eq('id', id).select('id');
    if (error) fail(error);
    changed(data);
  },
  async remove(id: string): Promise<void> {
    const { data, error } = await table().delete().eq('id', id).select('id');
    if (error?.code === '23503') throw new Error('People have this paid programme, so it cannot be deleted. You can take it off the list with Hide.');
    if (error) fail(error);
    changed(data);
  },
};
