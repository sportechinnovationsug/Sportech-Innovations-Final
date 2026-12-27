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

export type HealthAnswers = Array<boolean | null>;
export const noHealthAnswers = (): HealthAnswers => HEALTH_QUESTIONS.map(() => null);

/** 'unfinished' until every question has an answer; one "yes" is enough for 'doctor'. */
export const healthResult = (answers: HealthAnswers): 'unfinished' | 'doctor' | 'ready' =>
  answers.length !== HEALTH_QUESTIONS.length || answers.some((a) => a === null) ? 'unfinished' : answers.some(Boolean) ? 'doctor' : 'ready';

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
    if (error) throw new Error(error.code === '42501' || error.code === '55000' ? error.message : 'This was not saved. Please check your connection and try again.');
    return (data as string | null) || null;
  },
};
