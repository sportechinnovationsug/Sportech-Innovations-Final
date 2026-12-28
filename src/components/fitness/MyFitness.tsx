import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CalendarCheck, CheckCircle2, Clock, Dumbbell, Flame, Lock, Play, Trophy, type LucideIcon } from 'lucide-react';
import { fitnessListService, type ProgrammeCard } from '../../services/fitness/fitnessListService';
import { fitnessTrainingService } from '../../services/fitness/fitnessTrainingService';
import { isComplete, longTime, progressOf, startedProgrammes, type FinishedTraining, type StartedProgramme } from '../../services/fitness/myFitness';
import { clock } from '../../services/fitness/trainingSession';
import { cardSurface } from '../common/cardStyles';
import { MyTests } from './MyTests';
import { T, useFitnessLanguage } from './FitnessLanguage';

const FIRST = 10;
const plain = 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#245BFF] bg-white px-5 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]';
const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

const Bar: React.FC<{ done: number; of: number; label: string }> = ({ done, of, label }) => (
  <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={done} className="h-2.5 overflow-hidden rounded-full bg-[#E6E6E0]"><div className={`h-full rounded-full ${done >= of ? 'bg-[#0B7A3B]' : 'bg-[#245BFF]'}`} style={{ width: `${of ? (done / of) * 100 : 0}%` }} /></div>
);

/** Sportech Fitness, piece F11: the own page of a signed-in person. */
export const MyFitness: React.FC<{ onOpen: (programme: string) => void; onProgrammes: () => void; onOpenTest: (test: string) => void; onTests: () => void }> = ({ onOpen, onProgrammes, onOpenTest, onTests }) => {
  const { say } = useFitnessLanguage();
  const [data, setData] = useState<{ all: FinishedTraining[]; cards: ProgrammeCard[] } | null>(null);
  const [failed, setFailed] = useState('');
  const [next, setNext] = useState<{ w: number; d: number; title: string } | null>(null);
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
          setNext({ w: wi + 1, d: di + 1, title: d.title });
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
      <h2 className="text-[26px] font-extrabold sm:text-[32px]"><T k="My fitness" /></h2>
      <p className="mt-1 flex items-center gap-1.5 text-[14px] text-[#5E6168]"><Lock className="h-4 w-4 shrink-0" aria-hidden="true" /><T k="Only you see this page." /></p>
    </div>
  );
  if (failed) return <div className="space-y-5">{heading}<section role="alert" className={`${cardSurface} p-8 text-center text-[15px]`}><p><T k={failed} /></p><button type="button" onClick={() => void load()} className={`${plain} mt-4`}><T k="Try again" /></button></section></div>;
  if (!data) return <div className="space-y-5">{heading}<div role="status" aria-label={say('Loading')} className={`${cardSurface} h-72 animate-pulse`} /></div>;

  if (data.all.length === 0) {
    return (
      <div className="space-y-5">{heading}
        <section className={`${cardSurface} p-8 text-center`}>
          <Dumbbell className="mx-auto h-10 w-10 text-[#245BFF]" aria-hidden="true" />
          <h3 className="mt-3 text-[20px] font-extrabold"><T k="Your first training is waiting" /></h3>
          <p className="mx-auto mt-1 max-w-md text-[15px] text-[#5E6168]"><T k="Choose a programme and finish one training day. Then your progress appears here." /></p>
          <button type="button" onClick={onProgrammes} className="btn-primary mt-5 min-h-[48px] px-7 text-[15px]"><T k="Choose a programme" /></button>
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
        {isComplete(p) && <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E7F3EC] px-2.5 py-1 text-[12px] font-bold text-[#0B5A2C]"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /><T k="Finished" /></span>}
      </div>
      {p.card ? (
        <>
          <Bar done={p.daysDone} of={p.card.trainingDays} label={`${p.name}: ${say('{some} of {n} training days done', { some: p.daysDone, n: p.card.trainingDays })}`} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[14px] text-[#5E6168]"><T k="{some} of {n} training days done" v={{ some: p.daysDone, n: p.card.trainingDays }} /></p>
            <button type="button" onClick={() => onOpen(p.card!.id)} aria-label={say('Open {name}', { name: p.name })} className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-[14px] font-bold text-[#245BFF] hover:underline"><T k="Open" /><ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
          </div>
        </>
      ) : <p className="text-[14px] text-[#5E6168]"><T k="This programme is not available now." /></p>}
    </li>
  );

  return (
    <div className="space-y-6">
      {heading}
      <section className="rounded-[20px] bg-black p-5 text-white sm:p-7" aria-label={say('Continue')}>
        {current?.card ? (
          <div className="sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div className="min-w-0"><p className="text-[14px] font-semibold text-[#6E93FF]"><T k="Your next training" /></p><h3 className="break-words text-[22px] font-extrabold text-white">{current.name}</h3>{next && <p className="text-[15px] text-[#C9CAC4]"><T of={(s) => `${s('Week {w}, day {d}', { w: next.w, d: next.d })}${next.title ? `: ${next.title}` : ''}`} /></p>}</div>
            <button type="button" onClick={() => onOpen(current.card!.id)} className="btn-primary mt-4 min-h-[52px] w-full shrink-0 gap-2 px-7 text-[16px] sm:mt-0 sm:w-auto"><Play className="h-5 w-5" aria-hidden="true" /><T k="Go on" /></button>
          </div>
        ) : (
          <div className="sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div className="flex items-start gap-3"><Trophy className="mt-1 h-7 w-7 shrink-0 text-[#6E93FF]" aria-hidden="true" /><div><h3 className="text-[22px] font-extrabold text-white"><T k={started.some(isComplete) ? 'You finished your programme!' : 'Ready for a new programme?'} /></h3><p className="text-[15px] text-[#C9CAC4]"><T k="Choose the next one and keep going." /></p></div></div>
            <button type="button" onClick={onProgrammes} className="btn-primary mt-4 min-h-[52px] w-full shrink-0 px-7 text-[16px] sm:mt-0 sm:w-auto"><T k="Choose a programme" /></button>
          </div>
        )}
      </section>

      <section aria-label={say('My progress')}>
        <h3 className="text-[20px] font-extrabold"><T k="My progress" /></h3>
        <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {facts.map(([Icon, value, label]) => <div key={label} className={`${cardSurface} flex flex-col p-4`}><Icon className="h-5 w-5 text-[#245BFF]" aria-hidden="true" /><dt className="order-3 text-[13px] text-[#5E6168]"><T k={label} /></dt><dd className="order-2 mt-2 text-[24px] font-extrabold leading-tight tabular-nums">{value}</dd></div>)}
        </dl>
      </section>

      <section aria-label={say('My programmes')}><h3 className="text-[20px] font-extrabold"><T k="My programmes" /></h3><ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{started.map(programme)}</ul></section>

      <MyTests onOpen={onOpenTest} onTests={onTests} />

      <section aria-label={say('My history')}>
        <h3 className="text-[20px] font-extrabold"><T k="My history" /></h3>
        <ul className={`${cardSurface} mt-3 divide-y divide-[#EDEDE8]`}>
          {history.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0"><p className="break-words text-[15px] font-semibold">{t.programmeName}</p><p className="text-[13px] text-[#5E6168]"><T of={(s) => `${s('Week {w}, day {d}', { w: t.week, d: t.day })} · ${date(t.finishedAt)}`} /></p></div>
              <p className="shrink-0 text-right text-[14px] font-semibold tabular-nums">{clock(t.seconds)}<span className="block text-[13px] font-normal text-[#5E6168]"><T k="{some} of {n} sets" v={{ some: t.setsDone, n: t.setsTotal }} /></span></p>
            </li>
          ))}
        </ul>
        {!more && data.all.length > FIRST && <button type="button" onClick={() => setMore(true)} className={`${plain} mt-3 w-full sm:w-auto`}><T k="Show all {n} trainings" v={{ n: data.all.length }} /></button>}
      </section>
    </div>
  );
};
