import { getSupabase } from '../../backend/supabase/client';
import type { TrainingSession } from './trainingSession';

/** Sportech Fitness, piece F10: finished trainings of the signed-in person. */
export const fitnessTrainingService = {
  /** Training days of a programme that are done, with the last date. */
  async daysDone(programme: string): Promise<Map<string, string>> {
    const { data, error } = await getSupabase().from('fitness_trainings').select('day_id,finished_at').eq('programme_id', programme).order('finished_at').limit(1000);
    if (error) throw new Error('Your finished days could not be loaded.');
    return new Map((data ?? []).map((r) => [r.day_id as string, r.finished_at as string]));
  },
  async finish(s: TrainingSession): Promise<void> {
    const { error } = await getSupabase().rpc('fitness_finish_training', {
      p_id: s.id, p_programme: s.programme, p_day: s.day, p_sets: s.setsDone, p_seconds: Math.min(21600, Math.max(0, Math.round(s.seconds))),
    });
    if (error) throw new Error(error.code === '42501' || error.code === 'P0002' ? error.message : 'Your training is not saved yet. Please check your connection and try again.');
  },
};
