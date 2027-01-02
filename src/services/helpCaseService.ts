import { callFunction } from '../backend/supabase/repository';

/** The private link in an answer of the help desk: ?help=write-back&case=<key>. It opens nothing but a box to write in. */
export const WRITE_BACK_PAGE = 'write-back';
export const readCaseKey = (search = window.location.search): string => new URLSearchParams(search).get('case') || '';

export const helpCaseService = {
  open: (key: string) => callFunction<{ number: number } | null>('help_case_open', { p_key: key }),
  write: (key: string, text: string) => callFunction<{ number: number }>('help_case_write', { p_key: key, p_text: text }),
};
