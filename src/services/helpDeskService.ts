import { callFunction } from '../backend/supabase/repository';
import type { CaseAction, CaseFull, CaseList, CaseShow, ReadyAnswer } from '../utils/helpDesk';

export const helpDeskService = {
  list: (show: CaseShow) => callFunction<CaseList>('monitor_cases', { p_show: show }),
  open: (id: string) => callFunction<CaseFull>('monitor_case', { p_id: id }),
  /** `seen` is the lastAt on the screen: the answer is refused when a colleague changed something in the meantime. */
  answer: (id: string, text: string, seen: string, close: boolean) => callFunction<CaseFull>('monitor_case_write', { p_id: id, p_kind: 'answer', p_text: text, p_seen: seen, p_close: close }),
  note: (id: string, text: string) => callFunction<CaseFull>('monitor_case_write', { p_id: id, p_kind: 'note', p_text: text }),
  act: (id: string, action: CaseAction, to?: string) => callFunction<CaseFull>('monitor_case_do', { p_id: id, p_do: action, p_to: to ?? null }),
  ready: async () => (await callFunction<ReadyAnswer[] | null>('monitor_ready_answers')) || [],
  /** Without an id: a new one. An empty body deletes it. */
  saveReady: async (id: string | null, title: string, body: string) => (await callFunction<ReadyAnswer[] | null>('monitor_ready_answer_save', { p_id: id, p_title: title, p_body: body })) || [],
};
