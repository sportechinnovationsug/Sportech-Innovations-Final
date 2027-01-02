import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { surveyService } from '../../services/surveyService';
import { safeStorageGet, safeStorageSet } from '../../utils/safeHelpers';
import type { SurveyToFill } from '../../utils/surveys';
import { SurveyForm } from './SurveyForm';

const WAIT = 45_000;
const ASKED_KEY = 'sportech_survey_looked_on';
const DONE_KEY = 'sportech_survey_done_';
const today = () => new Date().toISOString().slice(0, 10);
const readKey = () => new URLSearchParams(window.location.search).get('survey') || '';

const Sheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  const box = useRef<HTMLDivElement>(null);
  useDialogA11y(box, { active: true, onClose });
  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-black/55 sm:items-center sm:p-4">
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="max-h-[92dvh] w-full max-w-[620px] overflow-y-auto overscroll-contain rounded-t-[22px] bg-white px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-[22px] sm:px-8 sm:pb-8">
        <div className="sticky top-0 z-10 -mx-5 flex items-center justify-between gap-3 bg-white px-5 pb-2 pt-4 sm:-mx-8 sm:px-8 sm:pt-6">
          <h1 tabIndex={-1} data-autofocus className="text-[22px] font-bold leading-tight text-black outline-none">{title}</h1>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] text-[#5E6168] hover:bg-[#F5F5F0] hover:text-black"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        {children}
      </div>
    </div>
  );
};

/** A survey somebody opened with a link: ?survey=… */
const LinkSurvey: React.FC<{ code: string; onClose: () => void }> = ({ code, onClose }) => {
  const [survey, setSurvey] = useState<SurveyToFill | 'done' | 'closed' | 'failed' | null>(null);
  useEffect(() => {
    if (safeStorageGet(DONE_KEY + code)) { setSurvey('done'); return; }
    surveyService.byKey(code).then((s) => setSurvey(!s ? 'closed' : 'done' in s ? 'done' : s)).catch(() => setSurvey('failed'));
  }, [code]);
  const text = { done: 'You answered these questions already. Thank you.', closed: 'It takes no more answers. Thank you for your interest.', failed: 'The questions could not be opened. Check your internet, and open the link again.' };
  if (survey === null) return <Sheet title="One moment" onClose={onClose}><p role="status" className="text-[15px] text-[#5E6168]">Opening the questions…</p></Sheet>;
  if (typeof survey === 'string') return <Sheet title={survey === 'failed' ? 'Something went wrong' : survey === 'done' ? 'Thank you' : 'This survey is closed'} onClose={onClose}><p className="text-[15px] leading-relaxed text-[#3A3B40]">{text[survey]}</p><button type="button" onClick={onClose} className="btn-primary mt-5 min-h-[48px] px-6 text-[15px]">Go to Sportech</button></Sheet>;
  return (
    <Sheet title={survey.title} onClose={onClose}>
      <p className="mb-3 text-[13px] text-[#5E6168]">For people of 18 years and over. Please do not write names, phone numbers or passwords.</p>
      <SurveyForm survey={survey} onSend={async (answers) => { await surveyService.sendByKey(code, answers); safeStorageSet(DONE_KEY + code, '1'); }} onDone={onClose} doneLabel="Go to Sportech" />
    </Sheet>
  );
};

/**
 * Invites a signed-in person to a survey: a small card, after a while, on a quiet page, and at most once in 14 days
 * (the database decides who and when). It also opens the surveys that are shared by a link.
 */
export const SurveyHost: React.FC<{ userId?: string; calm: boolean }> = ({ userId, calm }) => {
  const [code, setCode] = useState(readKey);
  const [survey, setSurvey] = useState<SurveyToFill | null>(null);
  const [open, setOpen] = useState(false);
  const answered = useRef(false);

  useEffect(() => { setSurvey(null); setOpen(false); }, [userId]);
  useEffect(() => {
    if (!userId || !calm || code || survey || safeStorageGet(ASKED_KEY) === `${userId}:${today()}`) return;
    const timer = setTimeout(() => {
      if (document.hidden || document.querySelector('[role="dialog"]')) return;
      safeStorageSet(ASKED_KEY, `${userId}:${today()}`);
      surveyService.mine().then(setSurvey).catch(() => {});
    }, WAIT);
    return () => clearTimeout(timer);
  }, [userId, calm, code, survey]);

  const leave = () => {
    if (survey && !answered.current) surveyService.send(survey, null).catch(() => {});
    answered.current = false;
    setSurvey(null);
    setOpen(false);
  };
  const closeLink = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('survey');
    window.history.replaceState(window.history.state, '', url.toString());
    setCode('');
  };

  if (code) return <LinkSurvey code={code} onClose={closeLink} />;
  if (!survey || (!calm && !open)) return null;
  if (open) return (
    <Sheet title={survey.title} onClose={leave}>
      <SurveyForm survey={survey} onSend={async (answers) => { await surveyService.send(survey, answers); answered.current = true; }} onDone={leave} doneLabel="Close" />
    </Sheet>
  );
  return (
    <section aria-label="Short survey" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 rounded-[18px] border border-[#E2E2DC] border-l-4 border-l-[#245BFF] bg-white p-4 shadow-[0_18px_44px_-14px_rgba(10,20,50,0.4)] sm:inset-x-auto sm:right-5 sm:w-[380px]">
      <h2 className="text-[16px] font-bold leading-snug text-black">{survey.title}</h2>
      <p className="mt-1 text-[14px] leading-snug text-[#3A3B40]">{survey.aboutTitle ? `${survey.aboutTitle}. ` : ''}{survey.questions.length === 1 ? 'One short question' : `${survey.questions.length} short questions`}, without your name.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setOpen(true)} className="btn-primary min-h-[44px] px-5 text-[14px]">Answer</button>
        <button type="button" onClick={leave} className="btn-secondary min-h-[44px] px-5 text-[14px]">Not now</button>
      </div>
    </section>
  );
};
