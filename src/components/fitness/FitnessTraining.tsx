import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, SkipForward, Timer, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import type { Say } from '../../services/fitness/fitnessTexts';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useScreenOn } from '../../hooks/useScreenOn';
import type { ProgrammePage } from '../../services/fitness/fitnessListService';
import type { PlanDay } from '../../services/fitness/fitnessProgrammesService';
import { fitnessTrainingService } from '../../services/fitness/fitnessTrainingService';
import {
  PREP_SECONDS, clock, doSet, finishNow, keepTraining, moreRest, pause, resume, secondsLeft, skipExercise, skipRest, tick, totalSets,
  type TrainingSession,
} from '../../services/fitness/trainingSession';
import { exercisePicture, FitnessVideo } from './FitnessVideo';
import { isQuiet, setQuiet, signal, unlock } from './trainingSignals';
import { T, useFitnessLanguage } from './FitnessLanguage';

const big = 'flex min-h-[64px] w-full cursor-pointer items-center justify-center gap-3 rounded-[16px] bg-[#245BFF] px-6 text-[19px] font-extrabold text-white hover:bg-[#1A47CC] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white';
const small = 'inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-white/30 px-3 text-[14px] font-semibold text-white hover:bg-white/10 focus-visible:outline-3 focus-visible:outline-[#6E93FF]';

/** Sportech Fitness, piece F10: the training itself, one exercise at a time. */
export const FitnessTraining: React.FC<{
  uid: string;
  page: ProgrammePage;
  day: PlanDay;
  title: string;
  start: TrainingSession;
  /** `done`: the training is saved. */
  onClose: (done: boolean) => void;
}> = ({ uid, page, day, title, start, onClose }) => {
  const items = day.items;
  const { say } = useFitnessLanguage();
  const [s, setS] = useState(() => resume(start, Date.now()));
  const [now, setNow] = useState(() => Date.now());
  const [stopping, setStopping] = useState(false);
  const [quiet, setQuietState] = useState(isQuiet);
  const [saved, setSaved] = useState<'' | 'saving' | 'yes' | string>('');
  const dialog = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const running = s.endsAt !== null;
  const paused = s.left !== null;
  const left = secondsLeft(s, now);
  const finished = s.phase === 'finished';

  const askStop = useCallback(() => {
    if (finished) return onClose(saved === 'yes');
    setS((x) => pause(x, Date.now()));
    setStopping(true);
  }, [finished, onClose, saved]);
  useDialogA11y(dialog, { active: true, onClose: askStop });

  // The clock. It also ends timers that ran out while the phone was locked.
  useEffect(() => {
    if (finished) return;
    const step = () => {
      const t = Date.now();
      setNow(t);
      setS((x) => (x.endsAt !== null ? tick(x, items, t) : x));
    };
    const timer = window.setInterval(step, 250);
    document.addEventListener('visibilitychange', step);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', step);
    };
  }, [finished, items]);

  // Remember the place on this phone.
  useEffect(() => {
    if (saved !== 'yes') keepTraining(uid, s);
  }, [s, uid, saved]);

  // A new exercise starts at its top.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [s.item, stopping]);

  // Sound and vibration.
  const before = useRef(s.phase);
  useEffect(() => {
    if (before.current !== s.phase) {
      if (s.phase === 'finished') signal('done', quiet);
      else if (before.current !== 'ready' && s.phase !== 'prep') signal('go', quiet);
      before.current = s.phase;
    }
  }, [s.phase, quiet]);
  useEffect(() => {
    if (running && left > 0 && left <= 3) signal('soon', quiet);
  }, [running, left, quiet]);

  useScreenOn(true);

  const save = useCallback(async () => {
    setSaved('saving');
    try {
      await fitnessTrainingService.finish(s);
      keepTraining(uid, null);
      setSaved('yes');
    } catch (err) {
      setSaved(err instanceof Error ? err.message : 'Your training is not saved yet. Please check your connection and try again.');
    }
  }, [s, uid]);
  useEffect(() => {
    if (!finished || saved !== '') return;
    if (s.setsDone > 0) void save();
    else keepTraining(uid, null);
  }, [finished, saved, s.setsDone, save, uid]);

  const act = (change: (x: TrainingSession, t: number) => TrainingSession) => () => {
    unlock();
    const t = Date.now();
    setNow(t);
    setS((x) => change(x, t));
  };

  const item = items[s.item];
  const exercise = page.exercises[item.exercise];
  const total = totalSets(items);
  const amountIn = (s: Say) => s(item.kind === 'reps' ? '{n} repetitions' : '{n} seconds', { n: item.amount });
  const amount = <T of={amountIn} />;
  const picture = exercisePicture(exercise?.picture ?? null, exercise?.youtubeId ?? null);

  let body: React.ReactNode;
  if (finished) {
    const none = s.setsDone === 0;
    body = (
      <div className="flex min-h-full flex-col items-center justify-center gap-4 py-8 text-center">
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-[#245BFF]"><Trophy className="h-12 w-12" aria-hidden="true" /></span>
        <h2 className="text-[32px] font-extrabold text-white"><T k={none ? 'Training stopped' : 'Well done!'} /></h2>
        {none ? <p className="max-w-sm text-[16px] text-[#C9CAC4]"><T k="You skipped all exercises, so this day is not marked as done." /></p> : (
          <>
            <dl className="grid w-full max-w-sm grid-cols-2 gap-3">
              {[['Time', clock(s.seconds)], ['Sets', say('{n} of {total}', { n: s.setsDone, total })]].map(([k, v]) => <div key={k} className="rounded-[16px] bg-[#1B1C1F] p-4"><dt className="text-[13px] text-[#C9CAC4]"><T k={k} /></dt><dd className="text-[26px] font-extrabold tabular-nums">{v}</dd></div>)}
            </dl>
            <p className="max-w-sm text-[15px] text-[#C9CAC4]"><T k="Drink some water, walk slowly for a few minutes, and rest." /></p>
            {saved === 'yes' ? <p role="status" className="flex items-center gap-2 text-[15px] font-semibold text-[#7BE0A3]"><Check className="h-5 w-5" aria-hidden="true" /><T k="This day is marked as done" /></p>
              : saved === 'saving' || saved === '' ? <p role="status" className="text-[15px]"><T k="Saving…" /></p>
              : <div role="alert" className="w-full max-w-sm space-y-3 rounded-[14px] bg-[#FBE9EA] p-4 text-[14px] text-[#A5131D]"><p><T k={saved} /></p><button type="button" onClick={() => void save()} className="min-h-[44px] w-full cursor-pointer rounded-[12px] bg-[#A5131D] font-bold text-white"><T k="Try again" /></button></div>}
          </>
        )}
        <button type="button" onClick={() => onClose(saved === 'yes')} disabled={saved === 'saving'} className={`${big} max-w-sm disabled:opacity-50`}><T k="Back to the programme" /></button>
      </div>
    );
  } else if (s.phase === 'rest') {
    body = (
      <div className="flex min-h-full flex-col items-center justify-center gap-5 py-6 text-center">
        <h2 className="text-[24px] font-extrabold text-white"><T k={paused ? 'Paused' : 'Rest'} /></h2>
        <p role="timer" aria-label={say('Time left')} className="text-[88px] font-extrabold leading-none tabular-nums">{clock(left)}</p>
        <div className="flex w-full max-w-sm items-center gap-3 rounded-[16px] bg-[#1B1C1F] p-3 text-left">
          {picture && <img src={picture} alt="" referrerPolicy="no-referrer" className="h-16 w-24 shrink-0 rounded-[10px] object-cover" />}
          <p className="min-w-0"><span className="block text-[13px] text-[#C9CAC4]"><T k="Next: set {n} of {total}" v={{ n: s.set, total: item.sets }} /></span><span className="block break-words text-[17px] font-bold">{exercise?.name}</span><span className="block text-[14px] text-[#C9CAC4]">{amount}</span></p>
        </div>
      </div>
    );
  } else {
    const timed = s.phase === 'prep' || s.phase === 'work';
    body = (
      <div className="mx-auto max-w-xl space-y-4 py-4">
        <div>
          <p className="text-[14px] font-semibold text-[#6E93FF]"><T of={(x) => `${x('Exercise {n} of {total}', { n: s.item + 1, total: items.length })} · ${x('Set {n} of {total}', { n: s.set, total: item.sets })}`} /></p>
          <h2 className="break-words text-[26px] font-extrabold leading-tight text-white">{exercise?.name}</h2>
          <p className="text-[20px] font-bold">{amount}</p>
          {exercise?.equipmentNote && <p className="text-[15px] font-medium text-[#C9CAC4]">{exercise.equipmentNote}</p>}
        </div>
        {timed && (
          <div className={`rounded-[18px] p-5 text-center ${s.phase === 'work' ? 'bg-[#0B7A3B]' : 'bg-[#8A5A00]'}`}>
            <p className="text-[16px] font-bold"><T k={paused ? 'Paused' : s.phase === 'prep' ? 'Get ready' : 'Go!'} /></p>
            <p role="timer" aria-label={say('Time left')} className="text-[76px] font-extrabold leading-none tabular-nums">{s.phase === 'prep' ? left : clock(left)}</p>
          </div>
        )}
        {exercise?.youtubeId && <FitnessVideo youtubeId={exercise.youtubeId} picture={exercise.picture} name={exercise.name} />}
        {exercise && exercise.steps.length > 0 && <ol className="list-decimal space-y-1.5 pl-6 text-[16px] leading-snug">{exercise.steps.map((t, i) => <li key={i}>{t}</li>)}</ol>}
        {exercise && exercise.safetyTips.length > 0 && <div className="rounded-[14px] bg-[#FFF6E0] p-3.5 text-[15px] text-black"><p className="font-bold"><T k="Safety tips" /></p><ul className="list-disc space-y-1 pl-5">{exercise.safetyTips.map((t, i) => <li key={i}>{t}</li>)}</ul></div>}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[75] bg-black text-white">
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={say('Training: {name}', { name: title })} className="mx-auto flex h-[100dvh] max-w-3xl flex-col">
        <div className="flex items-center gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <button type="button" onClick={askStop} aria-label={say(finished ? 'Close' : 'Stop training')} className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/30 hover:bg-white/10 focus-visible:outline-3 focus-visible:outline-[#6E93FF]"><X className="h-5 w-5" aria-hidden="true" /></button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-semibold">{title}</p>
            <div role="progressbar" aria-label={say('Sets done')} aria-valuemin={0} aria-valuemax={total} aria-valuenow={s.setsDone} className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[#245BFF] transition-[width]" style={{ width: `${(s.setsDone / total) * 100}%` }} /></div>
          </div>
          <button type="button" onClick={() => { unlock(); setQuiet(!quiet); setQuietState(!quiet); }} aria-pressed={quiet} aria-label={say(quiet ? 'Turn the sound on' : 'Turn the sound off')} className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/30 hover:bg-white/10 focus-visible:outline-3 focus-visible:outline-[#6E93FF]">{quiet ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}</button>
        </div>
        <p role="status" className="sr-only">{finished ? '' : s.phase === 'rest' ? `${say('Rest')}. ${say('Next: set {n} of {total}', { n: s.set, total: item.sets })}, ${exercise?.name}` : s.phase === 'work' ? say('Go!') : s.phase === 'prep' ? say('Get ready') : `${exercise?.name}, ${say('Set {n} of {total}', { n: s.set, total: item.sets })}, ${amountIn(say)}`}</p>

        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
          {stopping ? (
            <div className="flex min-h-full flex-col items-center justify-center gap-4 py-8 text-center">
              <h2 className="text-[26px] font-extrabold text-white"><T k="Do you want to stop?" /></h2>
              <p className="max-w-sm text-[15px] text-[#C9CAC4]"><T k="Does something hurt, or do you feel dizzy? Then stop now, sit down and rest." /></p>
              <div className="w-full max-w-sm space-y-3">
                <button type="button" onClick={() => { setStopping(false); act(resume)(); }} className={big}><T k="Go on training" /></button>
                <button type="button" onClick={() => { keepTraining(uid, s); onClose(false); }} className={`${small} w-full`}><T k="Stop, and continue later" /></button>
                {s.setsDone > 0 && <button type="button" onClick={() => { setStopping(false); act(finishNow)(); }} className={`${small} w-full`}><T k="Finish here and mark the day as done" /></button>}
              </div>
              <p className="max-w-sm text-[13px] text-[#C9CAC4]"><T k="Your place is kept on this phone for one day." /></p>
            </div>
          ) : body}
        </div>

        {!finished && !stopping && (
          <div className="space-y-2.5 border-t border-white/15 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            {paused ? <button type="button" onClick={act(resume)} className={big}><Play className="h-6 w-6" aria-hidden="true" /><T k="Go on" /></button>
              : s.phase === 'ready' ? <button type="button" onClick={act((x, t) => doSet(x, items, t))} className={big}>{item.kind === 'reps' ? <><Check className="h-6 w-6" aria-hidden="true" /><T k="Set done" /></> : <><Timer className="h-6 w-6" aria-hidden="true" /><T k="Start {n} seconds" v={{ n: item.amount }} /></>}</button>
              : s.phase === 'rest' ? <button type="button" onClick={act(skipRest)} className={big}><SkipForward className="h-6 w-6" aria-hidden="true" /><T k="Start the next set" /></button>
              : <button type="button" onClick={act(pause)} className={big}><Pause className="h-6 w-6" aria-hidden="true" /><T k="Pause" /></button>}
            <div className="flex gap-2.5">
              {s.phase === 'rest' && !paused && <button type="button" onClick={act(pause)} className={small}><Pause className="h-4 w-4" aria-hidden="true" /><T k="Pause" /></button>}
              {s.phase === 'rest' && <button type="button" onClick={act((x) => moreRest(x, 15))} className={small}><Timer className="h-4 w-4" aria-hidden="true" /><T k="+15 seconds" /></button>}
              {s.phase !== 'rest' && <button type="button" onClick={act((x, t) => skipExercise(x, items, t))} className={small}><SkipForward className="h-4 w-4" aria-hidden="true" /><T k="Skip this exercise" /></button>}
            </div>
            {s.phase === 'ready' && item.kind === 'seconds' && <p className="text-center text-[13px] text-[#C9CAC4]"><T k="You get {n} seconds to get into position." v={{ n: PREP_SECONDS }} /></p>}
          </div>
        )}
      </div>
    </div>
  );
};
