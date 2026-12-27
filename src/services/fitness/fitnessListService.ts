import { getSupabase } from '../../backend/supabase/client';
import { EXERCISE_LEVELS, type ExerciseEquipment, type ExerciseLevel } from './fitnessExercisesService';
import type { ProgrammeAudience, ProgrammeGoal } from './fitnessProgrammesService';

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
}

export interface CardFilter { search: string; level: string; goal: string; audience: string; equipment: string }
export const NO_CARD_FILTER: CardFilter = { search: '', level: '', goal: '', audience: '', equipment: '' };
export const isFiltering = (f: CardFilter) => Object.values(f).some((v) => v.trim() !== '');

/** A programme for everyone also fits athletes and teams; one that needs less also fits people who have more. */
const NEEDS = { none: ['none'], simple: ['none', 'simple'], field: ['none', 'simple', 'field'] } as Record<string, string[]>;

export const filterCards = (all: ProgrammeCard[], f: CardFilter) => {
  const words = f.search.toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter(
    (p) =>
      words.every((w) => `${p.name} ${p.summary}`.toLowerCase().includes(w)) &&
      (!f.level || p.level === f.level) &&
      (!f.goal || p.goal === f.goal) &&
      (!f.audience || p.audience === f.audience || p.audience === 'everyone') &&
      (!f.equipment || NEEDS[f.equipment]?.includes(p.equipment))
  );
};

type Row = Record<string, unknown>;
export const fitnessListService = {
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
      }))
      .sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level) || a.name.localeCompare(b.name));
  },
};
