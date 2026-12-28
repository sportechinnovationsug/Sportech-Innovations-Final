/**
 * Footer "updates" sign-ups (task 7.5). Anyone can add their email to one
 * service's list through the database function subscribe_to_updates; only that
 * service's admins (and the super admin) can read or remove the list.
 */
import { getSupabase } from '../backend/supabase/client';

export type UpdatesService = 'education' | 'podcast' | 'shop' | 'innovations' | 'fitness';

export interface UpdatesSignup {
  id: string;
  email: string;
  service: UpdatesService;
  isMember: boolean;
  createdAt: string;
}

export const UPDATES_SERVICE_LABEL: Record<UpdatesService, string> = {
  education: 'Sportech Education',
  podcast: 'Sportech Podcast',
  shop: 'Sportech Shop',
  innovations: 'Sportech Innovations',
  fitness: 'Sportech Fitness',
};

/** The admin console's platform id → the sign-up list it looks after. */
export const updatesServiceForPlatform = (platform: string): UpdatesService | null =>
  platform === 'sportech-education'
    ? 'education'
    : platform === 'sportech-podcast'
      ? 'podcast'
      : platform === 'sportech-shop'
        ? 'shop'
        : platform === 'sportech-innovations'
          ? 'innovations'
          : platform === 'sportech-fitness'
            ? 'fitness'
            : null;

export const isValidUpdatesEmail = (email: string): boolean =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length >= 6 && email.length <= 254;

export const updatesSignupsService = {
  async subscribe(email: string, service: UpdatesService): Promise<void> {
    const { error } = await getSupabase().rpc('subscribe_to_updates', { p_email: email, p_service: service });
    if (error) throw new Error(error.message?.includes('valid email') ? 'Please enter a valid email address.' : 'Could not save your sign-up. Please try again.');
  },

  async list(service: UpdatesService): Promise<UpdatesSignup[]> {
    const { data, error } = await getSupabase()
      .from('updates_signups')
      .select('id,email,service,user_id,created_at')
      .eq('service', service)
      .order('created_at', { ascending: false })
      .limit(5000);
    if (error) throw new Error('Could not load the sign-ups.');
    return (data ?? []).map((r) => ({
      id: r.id as string,
      email: r.email as string,
      service: r.service as UpdatesService,
      isMember: Boolean(r.user_id),
      createdAt: r.created_at as string,
    }));
  },

  async remove(id: string): Promise<void> {
    const { error } = await getSupabase().from('updates_signups').delete().eq('id', id);
    if (error) throw new Error('Could not remove this sign-up.');
  },
};

/** A spreadsheet (CSV) of sign-ups; cells that could run as formulas are made safe. */
export const updatesSignupsToCsv = (rows: UpdatesSignup[]): string => {
  const cell = (v: string) => {
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = (iso: string) => {
    const d = new Date(iso);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const lines = [['Email', 'Service', 'Signed up', 'Sportech member'].map(cell).join(',')];
  for (const r of rows) {
    lines.push([r.email, UPDATES_SERVICE_LABEL[r.service], date(r.createdAt), r.isMember ? 'Yes' : 'No'].map(cell).join(','));
  }
  return lines.join('\r\n');
};
