import { getSupabase } from '../../backend/supabase/client';

/** Sportech Fitness, piece F9. Raise the version when a question changes, together with private.fitness_health_version(). */
export const HEALTH_VERSION = 1;

export const HEALTH_QUESTIONS = [
  'Do you have a heart problem or high blood pressure?',
  'Do you feel pain in your chest when you move or rest?',
  'Do you faint, or often feel dizzy?',
  'Do you have an illness such as asthma or diabetes?',
  'Do you have an injury, or pain in a bone, joint or muscle?',
  'Are you pregnant, or did you give birth in the last 6 months?',
  'Did a doctor ever tell you not to train?',
] as const;

/** Piece F14: the same questions, in the same order, for a parent who answers about a child. */
export const CHILD_HEALTH_QUESTIONS = [
  'Does your child have a heart problem or high blood pressure?',
  'Does your child feel pain in the chest when moving or resting?',
  'Does your child faint, or often feel dizzy?',
  'Does your child have an illness such as asthma or diabetes?',
  'Does your child have an injury, or pain in a bone, joint or muscle?',
  'Is your child pregnant, or did she give birth in the last 6 months?',
  'Did a doctor ever say that your child must not train?',
] as const;

export interface ChildFitness {
  /** The id of the permission, as in My children. */
  id: string;
  healthDate: string | null;
  trainings: number;
  lastTraining: string | null;
}

export type HealthAnswers = Array<boolean | null>;
export const noHealthAnswers = (): HealthAnswers => HEALTH_QUESTIONS.map(() => null);

/** 'unfinished' until every question has an answer; one "yes" is enough for 'doctor'. */
export const healthResult = (answers: HealthAnswers): 'unfinished' | 'doctor' | 'ready' =>
  answers.length !== HEALTH_QUESTIONS.length || answers.some((a) => a === null) ? 'unfinished' : answers.some(Boolean) ? 'doctor' : 'ready';

const notSaved = (error: { code?: string; message: string }) =>
  new Error(error.code === '42501' || error.code === '55000' ? error.message : 'This was not saved. Please check your connection and try again.');

export const fitnessHealthService = {
  /** When the person finished the questions, or null when they must be answered (again). */
  async finishedAt(): Promise<string | null> {
    const { data, error } = await getSupabase().rpc('my_fitness_health_date');
    if (error) throw new Error('We could not check your health questions. Please check your connection.');
    return (data as string | null) || null;
  },
  /** Sends only that the questions are finished. The answers are never sent. */
  async finish(): Promise<string | null> {
    const { data, error } = await getSupabase().rpc('finish_fitness_health', { p_version: HEALTH_VERSION });
    if (error) throw notSaved(error);
    return (data as string | null) || null;
  },
  /** For a parent. Empty while Fitness is not open for this person. */
  async children(): Promise<ChildFitness[]> {
    const { data, error } = await getSupabase().rpc('my_children_fitness');
    if (error) throw new Error('This could not be loaded. Please check your connection.');
    return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id), healthDate: (r.health_date as string) || null, trainings: Number(r.trainings) || 0, lastTraining: (r.last_training as string) || null,
    }));
  },
  async finishForChild(id: string): Promise<void> {
    const { error } = await getSupabase().rpc('finish_child_fitness_health', { p_id: id, p_version: HEALTH_VERSION });
    if (error) throw notSaved(error);
  },
  async stopChild(id: string): Promise<void> {
    const { error } = await getSupabase().rpc('stop_child_fitness', { p_id: id });
    if (error) throw notSaved(error);
  },
};
