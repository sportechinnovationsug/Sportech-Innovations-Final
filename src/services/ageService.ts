import { callFunction } from '../backend/supabase/repository';

/** Has the signed-in person confirmed being 18 or over? */
export const isMyAgeConfirmed = (): Promise<boolean> => callFunction<boolean>('my_age_confirmed');

/** Checks the date of birth in the database, which keeps only the outcome. */
export const confirmMyAge = (birthDate: string): Promise<'adult' | 'minor'> =>
  callFunction<'adult' | 'minor'>('confirm_my_age', { p_birth_date: birthDate });
