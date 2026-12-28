import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, HeartPulse } from 'lucide-react';
import { HEALTH_QUESTIONS, fitnessHealthService } from '../../services/fitness/fitnessHealthService';
import { cardSurface } from '../common/cardStyles';
import { FitnessHealthDialog } from './FitnessHealthDialog';
import { T, useFitnessLanguage } from './FitnessLanguage';

/** undefined = loading, null = the questions must be answered. */
export type HealthDate = string | null | undefined;

/** On the programme page of a signed-in person: answer the health questions, or see that it is done. */
export const FitnessHealthCard: React.FC<{ date: HealthDate; onDate: (date: HealthDate) => void }> = ({ date, onDate: setDate }) => {
  const [failed, setFailed] = useState(false);
  const { say } = useFitnessLanguage();
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setDate(await fitnessHealthService.finishedAt());
    } catch {
      setFailed(true);
    }
  }, [setDate]);
  useEffect(() => {
    void load();
  }, [load]);

  const dialog = open && <FitnessHealthDialog onClose={() => setOpen(false)} onDone={(d) => { setDate(d); setOpen(false); }} />;
  if (failed) {
    return <section role="alert" className={`${cardSurface} flex flex-wrap items-center justify-between gap-3 p-4 text-[14px]`}><p><T k="We could not check your health questions." /></p><button type="button" onClick={() => void load()} className="min-h-[44px] cursor-pointer rounded-[12px] border border-[#245BFF] px-4 font-semibold text-[#245BFF] hover:bg-[#EEF2FF]"><T k="Try again" /></button></section>;
  }
  if (date === undefined) return <div role="status" aria-label={say('Loading')} className={`${cardSurface} h-24 animate-pulse`} />;
  if (date) {
    return (
      <section className={`${cardSurface} flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5`}>
        <p role="status" className="flex items-start gap-2.5 text-[15px]"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0B7A3B]" aria-hidden="true" /><span><strong><T k="Health questions finished" /></strong><span className="block text-[13px] text-[#5E6168]">{new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. <T k="Has your health changed? Please answer again." /></span></span></p>
        <button type="button" onClick={() => setOpen(true)} className="min-h-[44px] cursor-pointer rounded-[12px] border border-[#245BFF] px-4 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]"><T k="Answer again" /></button>
        {dialog}
      </section>
    );
  }
  return (
    <section className={`${cardSurface} p-5 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6`}>
      <div className="flex items-start gap-3"><HeartPulse className="mt-0.5 h-6 w-6 shrink-0 text-[#245BFF]" aria-hidden="true" /><div><h3 className="text-[18px] font-extrabold"><T k="First, {n} health questions" v={{ n: HEALTH_QUESTIONS.length }} /></h3><p className="mt-0.5 text-[14px] text-[#5E6168]"><T k="They take one minute and show whether you should ask a doctor before you train." /></p></div></div>
      <button type="button" onClick={() => setOpen(true)} className="btn-primary mt-4 min-h-[48px] w-full shrink-0 px-6 text-[15px] sm:mt-0 sm:w-auto"><T k="Answer the questions" /></button>
      {dialog}
    </section>
  );
};
