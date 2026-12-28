import React, { useEffect, useRef, useState } from 'react';
import { Play, Square, Volume2, VolumeX } from 'lucide-react';
import { useScreenOn } from '../../hooks/useScreenOn';
import type { TestMeasure } from '../../services/fitness/testResults';
import { PREP_SECONDS, clock } from '../../services/fitness/trainingSession';
import { isQuiet, setQuiet, signal, unlock } from './trainingSignals';
import { T, useFitnessLanguage } from './FitnessLanguage';

type Phase = 'idle' | 'prep' | 'running' | 'ended';
const big = 'flex min-h-[60px] w-full cursor-pointer items-center justify-center gap-3 rounded-[16px] px-6 text-[18px] font-extrabold text-white focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60';

/**
 * The clock of a fitness test. With `limit` it counts down and calls onEnd; without, it is a stopwatch
 * and gives the time to onTime. A race starts at once, because a friend holds the phone.
 */
export const FitnessTestTimer: React.FC<{ measure: TestMeasure; limit: number | null; disabled: boolean; mayStart: () => boolean; onTime: (seconds: number) => void; onEnd: () => void }> = ({ measure, limit, disabled, mayStart, onTime, onEnd }) => {
  const { say } = useFitnessLanguage();
  const [phase, setPhase] = useState<Phase>('idle');
  const [from, setFrom] = useState(0);
  const [now, setNow] = useState(0);
  const [quiet, setQuietState] = useState(isQuiet);
  const active = phase === 'prep' || phase === 'running';
  useScreenOn(active);
  const passed = Math.max(0, (now - from) / 1000);
  const left = phase === 'prep' ? Math.ceil(PREP_SECONDS - passed) : phase === 'running' && limit ? Math.ceil(limit - passed) : 0;

  const ended = useRef(onEnd);
  useEffect(() => { ended.current = onEnd; });
  useEffect(() => {
    if (!active) return;
    const step = () => setNow(Date.now());
    const timer = window.setInterval(step, 100);
    document.addEventListener('visibilitychange', step);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', step); };
  }, [active]);
  useEffect(() => {
    if (phase === 'prep' && passed >= PREP_SECONDS) {
      setFrom(from + PREP_SECONDS * 1000);
      setPhase('running');
      signal('go', quiet);
    } else if (phase === 'running' && limit && passed >= limit) {
      setPhase('ended');
      signal('done', quiet);
      ended.current();
    }
  }, [phase, passed, limit, from, quiet]);
  useEffect(() => {
    if (active && left > 0 && left <= 3) signal('soon', quiet);
  }, [active, left, quiet]);

  const start = () => {
    unlock();
    if (!mayStart()) return;
    const t = Date.now();
    setFrom(t);
    setNow(t);
    setPhase(measure === 'race' ? 'running' : 'prep');
    if (measure === 'race') signal('go', quiet);
  };
  const stop = () => {
    const t = Date.now();
    setNow(t);
    if (phase === 'running' && !limit) {
      setPhase('ended');
      signal('go', quiet);
      onTime(Math.max(0.1, Math.round((t - from) / 100) / 10));
    } else setPhase('idle');
  };

  const tenths = `${clock(passed)}.${Math.floor((passed % 1) * 10)}`;
  const figure = phase === 'prep' ? String(Math.max(1, left)) : limit ? clock(phase === 'running' ? Math.max(0, left) : phase === 'ended' ? 0 : limit) : phase === 'idle' ? '0:00.0' : tenths;
  const word = phase === 'prep' ? 'Get ready' : phase === 'running' ? (limit || measure === 'hold' ? 'Go!' : 'Run!') : phase === 'ended' ? (limit ? 'Time is up' : 'Stopped') : limit ? 'Time for this test' : 'Stopwatch';
  return (
    <div className="rounded-[20px] bg-black p-5 text-center text-white">
      <div className="flex items-center justify-between gap-3">
        <span className="h-11 w-11" aria-hidden="true" />
        <p role="status" className="text-[16px] font-bold text-[#8FAAFF]"><T k={word} /></p>
        <button type="button" aria-pressed={quiet} aria-label={say(quiet ? 'Turn the sound on' : 'Turn the sound off')} onClick={() => { setQuiet(!quiet); setQuietState(!quiet); }} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full hover:bg-white/10">{quiet ? <VolumeX className="h-5 w-5" aria-hidden="true" /> : <Volume2 className="h-5 w-5" aria-hidden="true" />}</button>
      </div>
      <p role="timer" className="my-2 text-[68px] font-extrabold leading-none tabular-nums">{figure}</p>
      {active
        ? <button type="button" onClick={stop} className={`${big} mt-4 bg-[#D21F2B] hover:bg-[#A5131D]`}><Square className="h-5 w-5" aria-hidden="true" /><T k={phase === 'running' && !limit ? 'Stop' : 'Cancel'} /></button>
        : <button type="button" disabled={disabled} onClick={start} className={`${big} mt-4 bg-[#245BFF] hover:bg-[#1A47CC]`}><Play className="h-5 w-5" aria-hidden="true" /><T k={phase === 'ended' ? 'Start again' : 'Start'} /></button>}
    </div>
  );
};
