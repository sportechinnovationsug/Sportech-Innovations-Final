import React, { useEffect, useRef, useState } from 'react';
import { HeartPulse, Lock, Stethoscope, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { HEALTH_QUESTIONS, fitnessHealthService, healthResult, noHealthAnswers } from '../../services/fitness/fitnessHealthService';
import { T, useFitnessLanguage } from './FitnessLanguage';

/**
 * Sportech Fitness, piece F9: the health questions. The answers stay in this window: they are not saved
 * or sent, and are gone when it closes.
 */
export const FitnessHealthDialog: React.FC<{ onClose: () => void; onDone: (finishedAt: string | null) => void }> = ({ onClose, onDone }) => {
  const { say } = useFitnessLanguage();
  const [answers, setAnswers] = useState(noHealthAnswers);
  const [step, setStep] = useState<'questions' | 'doctor'>('questions');
  const [allowed, setAllowed] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useDialogA11y(dialog, { active: true, onClose });
  useEffect(() => {
    // In braces: newer browsers give something back from scrollTo, which React would take for a clean-up.
    body.current?.scrollTo({ top: 0 });
  }, [step]);

  const finish = async () => {
    setBusy(true);
    setError('');
    try {
      onDone(await fitnessHealthService.finish());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This was not saved. Please try again.');
      setBusy(false);
    }
  };
  const next = () => {
    const result = healthResult(answers);
    if (result === 'unfinished') {
      setMissing(true);
      dialog.current?.querySelector(`#health-q-${answers.indexOf(null)}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (result === 'doctor') setStep('doctor');
    else void finish();
  };
  const answer = (i: number, yes: boolean) => setAnswers((a) => a.map((x, k) => (k === i ? yes : x)));

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={say('Health questions')} className="flex max-h-[94dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[20px] bg-white text-black sm:rounded-[20px]">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E2DC] p-4 sm:p-5">
          <div className="flex min-w-0 items-start gap-3">
            {step === 'questions' ? <HeartPulse className="mt-0.5 h-6 w-6 shrink-0 text-[#245BFF]" aria-hidden="true" /> : <Stethoscope className="mt-0.5 h-6 w-6 shrink-0 text-[#245BFF]" aria-hidden="true" />}
            <div className="min-w-0"><h2 className="text-[19px] font-extrabold text-black"><T k={step === 'questions' ? 'Before you train' : 'Please ask a doctor first'} /></h2>{step === 'questions' && <p className="mt-0.5 text-[14px] text-[#5E6168]"><T k="{n} short questions, for your safety" v={{ n: HEALTH_QUESTIONS.length }} /></p>}</div>
          </div>
          <button type="button" onClick={onClose} aria-label={say('Close')} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[#F7F7F2]"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>

        <div ref={body} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {step === 'questions' ? (
            <>
              <p className="flex items-start gap-2.5 rounded-[12px] bg-[#EEF2FF] p-3 text-[14px]"><Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" /><span><T k="Your answers are private. We do not save them. We only keep the date when you finished." /></span></p>
              <ol className="mt-3 space-y-3">
                {HEALTH_QUESTIONS.map((q, i) => {
                  const wrong = missing && answers[i] === null;
                  return (
                    <li key={q} id={`health-q-${i}`}>
                      <fieldset className={`rounded-[14px] border p-3.5 ${wrong ? 'border-[#D21F2B] bg-[#FBE9EA]' : 'border-[#E2E2DC]'}`}>
                        <legend className="sr-only">{i + 1}: {say(q)}</legend>
                        <p className="text-[15px] font-semibold leading-snug" aria-hidden="true">{i + 1}. <T k={q} /></p>
                        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                          {[true, false].map((yes) => (
                            <label key={String(yes)} className={`flex min-h-[46px] cursor-pointer items-center justify-center rounded-[12px] border text-[15px] font-bold focus-within:ring-[3px] focus-within:ring-[#245BFF]/40 ${answers[i] === yes ? 'border-[#245BFF] bg-[#245BFF] text-white' : 'border-[#C9CAC4] bg-white text-black hover:bg-[#F7F7F2]'}`}>
                              <input type="radio" name={`health-${i}`} checked={answers[i] === yes} onChange={() => answer(i, yes)} className="sr-only" /><T k={yes ? 'Yes' : 'No'} />
                            </label>
                          ))}
                        </div>
                        {wrong && <p className="mt-2 text-[13px] font-medium text-[#A5131D]"><T k="Please choose yes or no." /></p>}
                      </fieldset>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            <div className="space-y-4 text-[15px] leading-relaxed">
              <p><T k="You answered “yes” at least once. Training can still be good for you, but a doctor should tell you what is safe before you start." /></p>
              <p><T k="Show the doctor the programme you want to do, and ask which exercises you should leave out." /></p>
              <p role="note" className="rounded-[12px] bg-[#FBE9EA] p-3 text-[14px] text-[#A5131D]"><strong><T k="Do you have strong chest pain now, or is it hard to breathe?" /></strong> <T k="Do not train. Get medical help right away." /></p>
              <label className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-[#E2E2DC] p-3.5">
                <input type="checkbox" checked={allowed} onChange={(e) => setAllowed(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#245BFF]" />
                <span className="font-semibold"><T k="I asked a doctor, and the doctor allowed me to train." /></span>
              </label>
            </div>
          )}
        </div>

        <div className="space-y-2.5 border-t border-[#E2E2DC] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          {error && <p role="alert" className="rounded-[12px] bg-[#FBE9EA] p-3 text-[14px] font-medium text-[#A5131D]"><T k={error} /></p>}
          {step === 'questions' ? (
            <button type="button" disabled={busy} onClick={next} className="btn-primary min-h-[48px] w-full text-[15px] disabled:opacity-60"><T k={busy ? 'One moment…' : 'Continue'} /></button>
          ) : (
            <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
              <button type="button" onClick={onClose} className="min-h-[48px] flex-1 cursor-pointer rounded-[12px] border border-[#C9CAC4] text-[15px] font-semibold hover:bg-[#F7F7F2]"><T k="I will ask a doctor" /></button>
              <button type="button" disabled={!allowed || busy} onClick={() => void finish()} className="btn-primary min-h-[48px] flex-1 text-[15px] disabled:cursor-not-allowed disabled:opacity-50"><T k={busy ? 'One moment…' : 'Continue'} /></button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
