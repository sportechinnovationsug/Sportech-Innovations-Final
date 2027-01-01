import { callFunction } from '../backend/supabase/repository';
import type { TrainingLetter } from '../documents/trainingLetterLayout';

/** The introductory letters for industrial training. The rules are in the database (20270102000083_training_letters.sql). */
export const LETTER_WEEKS = 6;
export const LETTERS_PER_TRAINING = 10;

const day = (d: Date) => d.toISOString().slice(0, 10);
export const todayInUganda = (now = new Date()): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export const daysLater = (date: string, days: number): string => day(new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000));

/** Six weeks later, on a working day, as the database works it out. */
export function lastTrainingDay(first: string): string {
  const last = daysLater(first, LETTER_WEEKS * 7 - 1);
  const weekday = new Date(`${last}T00:00:00Z`).getUTCDay();
  return daysLater(last, weekday === 6 ? -1 : weekday === 0 ? -2 : 0);
}

export const trainingLetterService = {
  make: (courseId: string, moduleId: string, place: { workplace: string; town: string; from: string }) =>
    callFunction<TrainingLetter>('make_training_letter', { p_course_id: courseId, p_module_id: moduleId, p_workplace: place.workplace, p_town: place.town, p_starts_on: place.from }),
  mine: async (courseId: string, moduleId: string) => (await callFunction<TrainingLetter[] | null>('my_training_letters', { p_course_id: courseId, p_module_id: moduleId })) || [],
  /** For administrators of the academy. */
  all: async () => (await callFunction<TrainingLetter[] | null>('training_letters_list')) || [],
  setActive: (id: string, isActive: boolean, reason?: string) => callFunction<TrainingLetter>('set_training_letter_status', { p_id: id, p_active: isActive, p_reason: reason || null }),
};
