import React, { useEffect, useState } from 'react';
import { openHelp } from '../../help/openHelp';
import { surveyService } from '../../services/surveyService';
import type { SurveyAnswers, SurveyToFill } from '../../utils/surveys';
import { SurveyFields } from './SurveyFields';

/** Asks why somebody deletes the account. Nothing is required, and nothing is saved when the person stays. */
export const LeaveQuestions: React.FC<{ answers: SurveyAnswers; onChange: (answers: SurveyAnswers) => void; onHelp: () => void }> = ({ answers, onChange, onHelp }) => {
  const [survey, setSurvey] = useState<SurveyToFill | null>(null);
  useEffect(() => { surveyService.leaving().then(setSurvey).catch(() => {}); }, []);
  if (!survey) return null;
  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
      <div>
        <h4 className="text-[16px] font-bold text-black">{survey.title}</h4>
        <p className="mt-1 text-[14px] leading-relaxed text-[#3A3B40]">{survey.intro} You may leave these questions empty.</p>
        <p className="mt-1 text-[14px] leading-relaxed text-[#3A3B40]">Is something wrong that we can fix? <button type="button" onClick={() => { onHelp(); openHelp('contact'); }} className="cursor-pointer font-semibold text-[#1A46D6] underline underline-offset-2">Write to us first</button></p>
      </div>
      <SurveyFields questions={survey.questions} answers={answers} onChange={onChange} />
    </div>
  );
};
