import { callFunction } from '../backend/supabase/repository';
import type { SurveyAnswers, SurveyList, SurveyResults, SurveyRow, SurveyToFill } from '../utils/surveys';

export const surveyService = {
  mine: () => callFunction<SurveyToFill | null>('my_survey'),
  /** Null: "Not now". */
  send: (survey: SurveyToFill, answers: SurveyAnswers | null) => callFunction<void>('my_survey_send', { p_id: survey.id, p_about: survey.about, p_answers: answers }),
  byKey: (key: string) => callFunction<SurveyToFill | { done: true } | null>('survey_open', { p_key: key }),
  sendByKey: (key: string, answers: SurveyAnswers) => callFunction<void>('survey_send', { p_key: key, p_answers: answers }),
  /** The questions for somebody who deletes the account. */
  leaving: () => callFunction<SurveyToFill | null>('leave_survey'),
  // The Monitoring Centre
  list: () => callFunction<SurveyList>('monitor_surveys'),
  save: (id: string | null, survey: Partial<SurveyRow>) => callFunction<SurveyRow>('monitor_survey_save', { p_id: id, p: survey }),
  act: (id: string, action: 'publish' | 'stop' | 'copy' | 'delete') => callFunction<SurveyList>('monitor_survey_do', { p_id: id, p_do: action }),
  results: (id: string, days: number | null, about: string | null) => callFunction<SurveyResults>('monitor_survey_results', { p_id: id, p_days: days, p_about: about }),
};
