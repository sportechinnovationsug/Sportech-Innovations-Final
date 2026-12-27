import { getSupabase } from '../../backend/supabase/client';

/** Sportech Fitness, piece F6: who may approve programmes. The owner always can, and chooses the others. */
export interface FitnessCheckerCandidate {
  id: string;
  name: string;
  email: string;
  /** What this person learned, written down by the owner. Empty = not a checker. */
  training: string;
}

const oops = () => new Error('This did not work. Please check your connection and try again.');

export const fitnessCheckersService = {
  async amIChecker(): Promise<boolean> {
    const { data, error } = await getSupabase().rpc('am_i_fitness_checker');
    if (error) throw oops();
    return data === true;
  },
  /** Active Fitness administrators, with or without the right to approve (owner only). */
  async list(): Promise<FitnessCheckerCandidate[]> {
    const db = getSupabase();
    const [people, checkers] = await Promise.all([
      db.from('admins').select('id,email,display_name,status,assigned_platforms,admin_tier').order('email').limit(500),
      db.from('fitness_checkers').select('id,training'),
    ]);
    if (people.error || checkers.error) throw oops();
    const training = new Map((checkers.data ?? []).map((c) => [c.id as string, c.training as string]));
    return (people.data ?? [])
      .filter((p) => p.admin_tier !== 'super_admin' && p.status !== 'suspended' && ((p.assigned_platforms as string[] | null) ?? []).some((x) => x === 'sportech-fitness' || x === 'all'))
      .map((p) => ({ id: String(p.id), name: String(p.display_name || p.email), email: String(p.email), training: training.get(String(p.id)) || '' }));
  },
  async approve(id: string, training: string): Promise<void> {
    const { error } = await getSupabase().from('fitness_checkers').upsert({ id, training: training.trim() });
    if (error) throw error.code === '42501' ? new Error('Only the owner can choose checkers.') : oops();
  },
  async remove(id: string): Promise<void> {
    const { error } = await getSupabase().from('fitness_checkers').delete().eq('id', id);
    if (error) throw oops();
  },
};
