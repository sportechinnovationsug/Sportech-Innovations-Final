import { getSupabase } from '../../backend/supabase/client';

/** Sportech Fitness, piece F15: for administrators, who has which paid programme. */
export const ACCESS_SOURCES = { payment: 'Paid online', admin: 'Marked as paid', before: 'Had it when it was free' } as const;

export interface FitnessAccess {
  id: string;
  programmeId: string;
  programme: string;
  name: string;
  email: string;
  source: keyof typeof ACCESS_SOURCES;
  givenBy: string;
  at: string;
}

const failed = (error: { code?: string; message: string }) =>
  new Error(['42501', '22023'].includes(error.code ?? '') ? error.message : 'This did not work. Please check your connection and try again.');

export const fitnessAccessService = {
  async list(): Promise<FitnessAccess[]> {
    const { data, error } = await getSupabase().rpc('fitness_access_list');
    if (error) throw failed(error);
    return ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id), programmeId: String(r.programme_id), programme: String(r.programme_name), name: (r.person_name as string) || '',
      email: String(r.person_email ?? ''), source: r.source as FitnessAccess['source'], givenBy: (r.given_by_name as string) || '', at: String(r.created_at),
    }));
  },
  async give(programme: string, email: string): Promise<void> {
    const { error } = await getSupabase().rpc('fitness_give_access', { p_programme: programme, p_email: email.trim() });
    if (error) throw failed(error);
  },
  async take(id: string): Promise<void> {
    const { error } = await getSupabase().rpc('fitness_take_access', { p_id: id });
    if (error) throw failed(error);
  },
};
