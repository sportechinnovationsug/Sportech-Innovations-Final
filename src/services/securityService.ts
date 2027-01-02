import { callFunction } from '../backend/supabase/repository';
import type { AccountCard, AdminRecord, RecordArea, SecurityEvent } from '../utils/security';

export const securityService = {
  events: () => callFunction<SecurityEvent[]>('monitor_security'),
  done: (id: number, note: string, open = false) => callFunction<SecurityEvent[]>('monitor_security_done', { p_id: id, p_note: note, p_open: open }),
  record: (area: RecordArea | null, before: number | null) => callFunction<AdminRecord[]>('monitor_record', { p_area: area, p_before: before }),
  find: (email: string) => callFunction<AccountCard | null>('monitor_find_account', { p_email: email }),
  paused: () => callFunction<AccountCard[]>('monitor_paused'),
  pause: (uid: string, reason: string) => callFunction<AccountCard>('account_pause', { p_uid: uid, p_reason: reason }),
  open: (uid: string, reason: string) => callFunction<AccountCard>('account_resume', { p_uid: uid, p_reason: reason }),
};
