import { searchFields, smartFilter } from '../../utils/smartSearch';
import { getSupabase } from '../../backend/supabase/client';
import { formatUGX } from '../shop/shopFormat';
import { EXERCISE_LEVELS, type ExerciseEquipment, type ExerciseLevel } from './fitnessExercisesService';
import { toLanguage, type SessionLanguage } from './fitnessLanguages';
import type { ProgrammeAudience, ProgrammeGoal, PlanWeek } from './fitnessProgrammesService';

/** Sportech Fitness, piece F7: the programmes people can choose from. */
export interface ProgrammeCard {
  id: string;
  name: string;
  summary: string;
  picture: string | null;
  youtubeId: string | null;
  level: ExerciseLevel;
  goal: ProgrammeGoal;
  audience: ProgrammeAudience;
  equipment: ExerciseEquipment;
  weeks: number;
  trainingDays: number;
  language: SessionLanguage;
  /** 0 = free. */
  priceUgx: number;
  /** A paid programme this person has. */
  mine: boolean;
}

export interface CardFilter { search: string; level: string; goal: string; audience: string; equipment: string; language: string }
export const NO_CARD_FILTER: CardFilter = { search: '', level: '', goal: '', audience: '', equipment: '', language: '' };
export const isFiltering = (f: CardFilter) => Object.values(f).some((v) => v.trim() !== '');

/** A programme for everyone also fits athletes and teams; one that needs less also fits people who have more. */
const NEEDS = { none: ['none'], simple: ['none', 'simple'], field: ['none', 'simple', 'field'] } as Record<string, string[]>;

const CARD_FIELDS = searchFields<ProgrammeCard>([10, (p) => p.name], [3, (p) => p.summary], [2, (p) => [p.level, p.goal, p.audience]]);

export const filterCards = (all: ProgrammeCard[], f: CardFilter) => {
  return smartFilter(all, f.search, CARD_FIELDS).filter(
    (p) =>
      (!f.language || p.language === f.language) &&
      (!f.level || p.level === f.level) &&
      (!f.goal || p.goal === f.goal) &&
      (!f.audience || p.audience === f.audience || p.audience === 'everyone') &&
      (!f.equipment || NEEDS[f.equipment]?.includes(p.equipment))
  );
};

/** Piece F8: one programme. Without an account, only the exercises of `openDay` have their videos and steps. */
export interface PageExercise {
  name: string;
  youtubeId: string | null;
  picture: string | null;
  steps: string[];
  safetyTips: string[];
  equipment: ExerciseEquipment;
  equipmentNote: string;
  language: SessionLanguage;
}
export interface ProgrammePage {
  id: string;
  name: string;
  summary: string;
  picture: string | null;
  level: ExerciseLevel;
  goal: ProgrammeGoal;
  audience: ProgrammeAudience;
  language: SessionLanguage;
  priceUgx: number;
  mine: boolean;
  checkedBy: string;
  checkedAt: string;
  plan: PlanWeek[];
  /** Not in the list now: the last approved version, for a person who has it. */
  kept: boolean;
  full: boolean;
  openDay: string;
  exercises: Record<string, PageExercise>;
  /** What to have at hand, each thing once. */
  needs: string[];
}

export const programmeEquipment = (p: Pick<ProgrammePage, 'exercises'>): ExerciseEquipment => {
  const used = Object.values(p.exercises).map((e) => e.equipment);
  return used.includes('field') ? 'field' : used.includes('simple') ? 'simple' : 'none';
};

export function toProgrammePage(raw: unknown): ProgrammePage | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Row;
  const exercises: Record<string, PageExercise> = {};
  for (const [id, e] of Object.entries((r.exercises as Record<string, Row>) ?? {})) {
    exercises[id] = {
      name: String(e.name),
      youtubeId: (e.youtube_id as string) || null,
      picture: (e.picture as string) || null,
      steps: (e.steps as string[]) || [],
      safetyTips: (e.safety_tips as string[]) || [],
      equipment: (e.equipment as ExerciseEquipment) || 'none',
      equipmentNote: (e.equipment_note as string) || '',
      language: toLanguage(e.language),
    };
  }
  const needs = new Map<string, string>();
  for (const e of Object.values(exercises)) {
    for (const thing of e.equipmentNote.split(',').map((t) => t.trim()).filter(Boolean)) if (!needs.has(thing.toLowerCase())) needs.set(thing.toLowerCase(), thing);
  }
  return {
    id: String(r.id), name: String(r.name), summary: String(r.summary ?? ''), picture: (r.picture as string) || null,
    level: r.level as ExerciseLevel, goal: r.goal as ProgrammeGoal, audience: r.audience as ProgrammeAudience, language: toLanguage(r.language),
    priceUgx: Number(r.price_ugx) || 0, mine: r.mine === true,
    checkedBy: (r.checked_by as string) || '', checkedAt: (r.checked_at as string) || '',
    plan: (r.plan as PlanWeek[]) || [], full: r.full === true, kept: r.kept === true, openDay: (r.open_day as string) || '', exercises, needs: [...needs.values()],
  };
}

/** "Free", "USh 20,000", or "Yours" for a paid programme the person has. */
export const priceText = (p: { priceUgx: number; mine: boolean }) => (p.priceUgx === 0 ? 'Free' : p.mine ? 'Yours' : formatUGX(p.priceUgx));

type Row = Record<string, unknown>;
export const fitnessListService = {
  async page(id: string, asVisitor: boolean): Promise<ProgrammePage | null> {
    const { data, error } = await getSupabase().rpc('fitness_programme_page', { p_id: id, p_visitor: asVisitor });
    if (error) throw new Error('The programme could not be loaded. Please check your connection.');
    return toProgrammePage(data);
  },
  async list(): Promise<ProgrammeCard[]> {
    const { data, error } = await getSupabase().rpc('fitness_programme_list');
    if (error) throw new Error('The programmes could not be loaded. Please check your connection.');
    const levels = Object.keys(EXERCISE_LEVELS);
    return ((data ?? []) as Row[])
      .map((r) => ({
        id: String(r.id),
        name: String(r.name),
        summary: String(r.summary ?? ''),
        picture: (r.picture as string) || null,
        youtubeId: (r.youtube_id as string) || null,
        level: r.level as ExerciseLevel,
        goal: r.goal as ProgrammeGoal,
        audience: r.audience as ProgrammeAudience,
        equipment: (r.equipment as ExerciseEquipment) || 'none',
        weeks: Number(r.weeks) || 0,
        trainingDays: Number(r.training_days) || 0,
        language: toLanguage(r.language),
        priceUgx: Number(r.price_ugx) || 0,
        mine: r.mine === true,
      }))
      .sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level) || a.name.localeCompare(b.name));
  },
};
