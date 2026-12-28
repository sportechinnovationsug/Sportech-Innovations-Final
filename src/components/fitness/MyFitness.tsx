import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CalendarCheck, CheckCircle2, Clock, Dumbbell, Flame, Lock, Play, Trophy, type LucideIcon } from 'lucide-react';
import { useAccountRules } from '../../hooks/useAccountRules';
import { fitnessListService, type ProgrammeCard } from '../../services/fitness/fitnessListService';
import { fitnessTrainingService } from '../../services/fitness/fitnessTrainingService';
import { isComplete, longTime, progressOf, startedProgrammes, type FinishedTraining, type StartedProgramme } from '../../services/fitness/myFitness';
import { clock } from '../../services/fitness/trainingSession';
import { cardSurface } from '../common/cardStyles';
import { MyTests } from './MyTests';

const FIRST = 10;
const plain = 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#245BFF] bg-white px-5 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]';
const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

const Bar: React.FC<{ done: number; of: number; name: string }> = ({ done, of, name }) => (
  <div role="progressbar" aria-label={`${name}: training days done`} aria-valuemin={0} aria-valuemax={of} aria-valuenow={done} className="h-2.5 overflow-hidden rounded-full bg-[#E6E6E0]"><div className={`h-full rounded-full ${done >= of ? 'bg-[#0B7A3B]' : 'bg-[#245BFF]'}`} style={{ width: `${of ? (done / of) * 100 : 0}%` }} /></div>
);

/** Sportech Fitness, piece F11: the own page of a signed-in person. */
export const MyFitness: React.FC<{ onOpen: (programme: string) => void; onProgrammes: () => void; onOpenTest: (test: string) => void; onTests: () => void }> = ({ onOpen, onProgrammes, onOpenTest, onTests }) => {
  const { isChild } = useAccountRules();
  const [data, setData] = useState<{ all: FinishedTraining[]; cards: ProgrammeCard[] } | null>(null);
  const [failed, setFailed] = useState('');
  const [next, setNext] = useState('');
  const [more, setMore] = useState(false);

  const load = useCallback(async () => {
    setFailed('');
    try {
      const [all, cards] = await Promise.all([fitnessTrainingService.history(), fitnessListService.list()]);
      setData({ all, cards });
      // The name of the next training day; the page works without it.
      const now = startedProgrammes(all, cards).find((p) => p.card && !isComplete(p));
      if (now?.id) {
        const page = await fitnessListService.page(now.id, false).catch(() => null);
        const done = new Set(all.filter((t) => t.programmeId === now.id).map((t) => t.dayId));
        page?.plan.some((w, wi) => w.days.some((d, di) => {
          if (d.rest || done.has(d.id)) return false;
          setNext(`Week ${wi + 1}, day ${di + 1}${d.title ? `: ${d.title}` : ''}`);
          return true;
        }));
      }
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'Your trainings could not be loaded.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const before = document.title;
    document.title = 'My fitness | Sportech Fitness';
    return () => { document.title = before; };
  }, []);

  const heading = (
    <div>
      <h2 className="text-[26px] font-extrabold sm:text-[32px]">My fitness</h2>
      <p className="mt-1 flex items-center gap-1.5 text-[14px] text-[#5E6168]"><Lock className="h-4 w-4 shrink-0" aria-hidden="true" />{isChild ? 'Only you see this page. Your parent or guardian sees how many trainings you finished, and when the last one was.' : 'Only you see this page.'}</p>
    </div>
  );
  if (failed) return <div className="space-y-5">{heading}<section role="alert" className={`${cardSurface} p-8 text-center text-[15px]`}><p>{failed}</p><button type="button" onClick={() => void load()} className={`${plain} mt-4`}>Try again</button></section></div>;
  if (!data) return <div className="space-y-5">{heading}<div role="status" aria-label="Loading my fitness" className={`${cardSurface} h-72 animate-pulse`} /></div>;

  if (data.all.length === 0) {
    return (
      <div className="space-y-5">{heading}
        <section className={`${cardSurface} p-8 text-center`}>
          <Dumbbell className="mx-auto h-10 w-10 text-[#245BFF]" aria-hidden="true" />
          <h3 className="mt-3 text-[20px] font-extrabold">Your first training is waiting</h3>
          <p className="mx-auto mt-1 max-w-md text-[15px] text-[#5E6168]">Choose a programme and finish one training day. Then your progress appears here.</p>
          <button type="button" onClick={onProgrammes} className="btn-primary mt-5 min-h-[48px] px-7 text-[15px]">Choose a programme</button>
        </section>
        <MyTests onOpen={onOpenTest} onTests={onTests} />
      </div>
    );
  }

  const progress = progressOf(data.all, new Date());
  const started = startedProgrammes(data.all, data.cards);
  const current = started.find((p) => p.card && !isComplete(p));
  const facts: Array<[LucideIcon, string, string]> = [
    [CalendarCheck, String(progress.thisWeek), 'Trainings this week'],
    [Flame, String(progress.inARow), progress.inARow === 1 ? 'Week in a row' : 'Weeks in a row'],
    [Dumbbell, String(progress.total), 'Trainings in total'],
    [Clock, longTime(progress.seconds), 'Training time'],
  ];
  const history = more ? data.all : data.all.slice(0, FIRST);
  const programme = (p: StartedProgramme) => (
    <li key={p.id ?? p.name} className={`${cardSurface} space-y-3 p-5`}>
      <div className="flex items-start justify-between gap-3">
        <h4 className="min-w-0 break-words text-[17px] font-bold">{p.name}</h4>
        {isComplete(p) && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E7F3EC] px-2.5 py-1 text-[12px] font-bold text-[#0B5A2C]"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Finished</span>}
      </div>
      {p.card ? (
        <>
          <Bar done={p.daysDone} of={p.card.trainingDays} name={p.name} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[14px] text-[#5E6168]">{p.daysDone} of {p.card.trainingDays} training days done</p>
            <button type="button" onClick={() => onOpen(p.card!.id)} aria-label={`Open ${p.name}`} className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-[14px] font-bold text-[#245BFF] hover:underline">Open<ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </>
      ) : <p className="text-[14px] text-[#5E6168]">{p.daysDone === 1 ? '1 training day' : `${p.daysDone} training days`} done. This programme is not available now.</p>}
    </li>
  );

  return (
    <div className="space-y-6">
      {heading}
      <section className="rounded-[20px] bg-black p-5 text-white sm:p-7" aria-label="Continue">
        {current?.card ? (
          <div className="sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div className="min-w-0"><p className="text-[14px] font-semibold text-[#6E93FF]">Your next training</p><h3 className="break-words text-[22px] font-extrabold text-white">{current.name}</h3>{next && <p className="text-[15px] text-[#C9CAC4]">{next}</p>}</div>
            <button type="button" onClick={() => onOpen(current.card!.id)} className="btn-primary mt-4 min-h-[52px] w-full shrink-0 gap-2 px-7 text-[16px] sm:mt-0 sm:w-auto"><Play className="h-5 w-5" aria-hidden="true" />Go on</button>
          </div>
        ) : (
          <div className="sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div className="flex items-start gap-3"><Trophy className="mt-1 h-7 w-7 shrink-0 text-[#6E93FF]" aria-hidden="true" /><div><h3 className="text-[22px] font-extrabold text-white">{started.some(isComplete) ? 'You finished your programme!' : 'Ready for a new programme?'}</h3><p className="text-[15px] text-[#C9CAC4]">Choose the next one and keep going.</p></div></div>
            <button type="button" onClick={onProgrammes} className="btn-primary mt-4 min-h-[52px] w-full shrink-0 px-7 text-[16px] sm:mt-0 sm:w-auto">Choose a programme</button>
          </div>
        )}
      </section>

      <section aria-label="My progress">
        <h3 className="text-[20px] font-extrabold">My progress</h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {facts.map(([Icon, value, label]) => <div key={label} className={`${cardSurface} flex flex-col p-4`}><Icon className="h-5 w-5 text-[#245BFF]" aria-hidden="true" /><dt className="order-3 text-[13px] text-[#5E6168]">{label}</dt><dd className="order-2 mt-2 text-[24px] font-extrabold leading-tight tabular-nums">{value}</dd></div>)}
        </dl>
      </section>

      <section aria-label="My programmes"><h3 className="text-[20px] font-extrabold">My programmes</h3><ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{started.map(programme)}</ul></section>

      <MyTests onOpen={onOpenTest} onTests={onTests} />

      <section aria-label="My history">
        <h3 className="text-[20px] font-extrabold">My history</h3>
        <ul className={`${cardSurface} mt-3 divide-y divide-[#EDEDE8]`}>
          {history.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0"><p className="break-words text-[15px] font-semibold">{t.programmeName}</p><p className="text-[13px] text-[#5E6168]">Week {t.week}, day {t.day} · {date(t.finishedAt)}</p></div>
              <p className="shrink-0 text-right text-[14px] font-semibold tabular-nums">{clock(t.seconds)}<span className="block text-[13px] font-normal text-[#5E6168]">{t.setsDone} of {t.setsTotal} sets</span></p>
            </li>
          ))}
        </ul>
        {!more && data.all.length > FIRST && <button type="button" onClick={() => setMore(true)} className={`${plain} mt-3 w-full sm:w-auto`}>Show all {data.all.length} trainings</button>}
      </section>
    </div>
  );
};
