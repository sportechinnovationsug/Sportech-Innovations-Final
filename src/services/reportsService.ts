import { callFunction } from '../backend/supabase/repository';
import type { DiaryCompare, DiaryDraft, DiaryList, LaunchFacts, MonthReport } from '../utils/reports';

export const reportsService = {
  month: (month: string | null) => callFunction<MonthReport>('monitor_report', { p_month: month }),
  diary: () => callFunction<DiaryList>('monitor_diary'),
  saveDiary: (id: number | null, entry: DiaryDraft) => callFunction<DiaryList>('monitor_diary_save', { p_id: id, p: entry }),
  deleteDiary: (id: number) => callFunction<DiaryList>('monitor_diary_delete', { p_id: id }),
  compare: (id: number) => callFunction<DiaryCompare>('monitor_diary_compare', { p_id: id }),
  launch: () => callFunction<LaunchFacts>('monitor_launch'),
  tick: (id: string, done: boolean) => callFunction<LaunchFacts>('monitor_launch_tick', { p_id: id, p_done: done }),
};
