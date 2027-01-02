import type { AppUse } from '../utils/appUse';
import { callFunction } from '../backend/supabase/repository';
import type { ErrorState, MonitorError, MonitorPeople, MonitorToday, PeopleUnit, SiteCheck } from '../utils/monitoring';

export const monitoringService = {
  today: () => callFunction<MonitorToday>('monitor_today'),
  people: (unit: PeopleUnit) => callFunction<MonitorPeople>('monitor_people', { p_unit: unit }),
  use: (days: AppUse['days']) => callFunction<AppUse>('monitor_use', { p_days: days }),
  removeWords: (place: string, words: string) => callFunction<void>('monitor_use_remove', { p_place: place, p_words: words }),
  errors: async () => (await callFunction<MonitorError[] | null>('monitor_errors')) || [],
  setError: (id: string, status: ErrorState, note?: string) => callFunction<MonitorError>('monitor_set_error', { p_id: id, p_status: status, p_note: note ?? null }),
  /** The same check the alert emails use. Null when the check itself does not answer. */
  site: async (): Promise<SiteCheck | null> => {
    try {
      const res = await fetch('/api/status', { headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
      const body = (await res.json()) as Partial<SiteCheck>;
      return typeof body.database === 'boolean' && typeof body.signIn === 'boolean' ? (body as SiteCheck) : null;
    } catch {
      return null;
    }
  },
};
