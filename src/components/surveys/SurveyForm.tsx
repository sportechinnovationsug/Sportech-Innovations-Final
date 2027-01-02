import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { getReadableErrorMessage } from '../../firebase/errors';
import { missingAnswer, type SurveyAnswers, type SurveyToFill } from '../../utils/surveys';
import { SurveyFields } from './SurveyFields';

/** One survey to fill in, with its thank-you. */
export const SurveyForm: React.FC<{ survey: SurveyToFill; onSend: (answers: SurveyAnswers) => Promise<unknown>; onDone: () => void; doneLabel: string }> = ({ survey, onSend, onDone, doneLabel }) => {
  const [answers, setAnswers] = useState<SurveyAnswers>({});
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const missing = missingAnswer(survey.questions, answers);
    if (missing) { setError(missing); return; }
    setSending(true);
    setError('');
    try {
      await onSend(answers);
      setSent(true);
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Your answers were not sent. Check your internet and try again.'));
    } finally {
      setSending(false);
    }
  };
  if (sent) return (
    <div role="status">
      <CheckCircle2 className="mb-3 h-8 w-8 text-[#10803F]" aria-hidden="true" />
      <h2 className="text-[20px] font-bold text-black">Thank you</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-[#3A3B40]">Your answers are with our team. They help us to make Sportech better.</p>
      <button type="button" onClick={onDone} className="btn-primary mt-5 min-h-[48px] px-6 text-[15px]">{doneLabel}</button>
    </div>
  );
  return (
    <form noValidate onSubmit={send}>
      {survey.aboutTitle && <p className="text-[14px] font-semibold text-[#1A46D6]">{survey.aboutTitle}</p>}
      {survey.intro && <p className="mb-6 mt-1 text-[15px] leading-relaxed text-[#3A3B40]">{survey.intro}</p>}
      <SurveyFields questions={survey.questions} answers={answers} onChange={(next) => { setAnswers(next); setError(''); }} />
      {error && <p role="alert" className="mt-5 text-[14px] font-semibold text-[#D21F2B]">{error}</p>}
      <button type="submit" disabled={sending} className="btn-primary mt-6 min-h-[48px] w-full px-6 text-[15px] disabled:opacity-60 sm:w-auto">{sending ? 'Sending…' : 'Send answers'}</button>
    </form>
  );
};
