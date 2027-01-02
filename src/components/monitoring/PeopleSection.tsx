import React, { useCallback, useEffect, useState } from 'react';
import { monitoringService } from '../../services/monitoringService';
import { roundTop, stepName, type MonitorPeople, type PeopleStep, type PeopleUnit } from '../../utils/monitoring';
import { getReadableErrorMessage } from '../../firebase/errors';
import { Choice, Loading, panel, panelTitle, Problem, quiet, plainButton } from './monitoringUi';

const UNITS = [{ id: 'day', label: 'By day' }, { id: 'month', label: 'By month' }, { id: 'year', label: 'By year' }] as const;
const SPAN: Record<PeopleUnit, string> = { day: 'the last 30 days', month: 'the last 12 months', year: 'the last 5 years' };
const JOINED = '#245BFF';
const LEFT = '#D9480F';

/** Joined above the line, left below it, on one scale. Each step answers to the mouse, a finger and the keyboard. */
const PeopleChart: React.FC<{ steps: PeopleStep[]; unit: PeopleUnit }> = ({ steps, unit }) => {
  const [at, setAt] = useState(steps.length - 1);
  const up = roundTop(Math.max(...steps.map((s) => s.joined)));
  const downMost = Math.max(...steps.map((s) => s.left));
  const down = downMost === 0 ? up / 4 : roundTop(downMost);
  const all = up + down;
  const now = steps[Math.min(at, steps.length - 1)];
  const every = unit === 'day' ? 7 : 1;
  return (
    <figure>
      <figcaption className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <span aria-live="polite" className="text-sm text-black"><strong>{stepName(now.from, unit)}</strong>: {now.joined} joined, {now.left} left</span>
        <span className="flex gap-4 text-sm text-black">
          {[['Joined', JOINED], ['Left', LEFT]].map(([name, colour]) => <span key={name} className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[3px]" style={{ background: colour }} aria-hidden="true" />{name}</span>)}
        </span>
      </figcaption>
      <div className="mt-4 flex gap-2">
        <div className="relative h-56 w-8 shrink-0 text-right text-xs tabular-nums text-[#5E6168]" aria-hidden="true">
          <span className="absolute right-0 top-0 -translate-y-1/2">{up}</span>
          <span className="absolute right-0 -translate-y-1/2" style={{ top: `${(up / all) * 100}%` }}>0</span>
          {downMost > 0 && <span className="absolute right-0 bottom-0 translate-y-1/2">{down}</span>}
        </div>
        <div className="relative h-56 min-w-0 flex-1 border-t border-[#E9EAED]">
          <div className="absolute inset-x-0 border-t border-[#9A9DA4]" style={{ top: `${(up / all) * 100}%` }} aria-hidden="true" />
          <div className="flex h-full gap-[2px]">
            {steps.map((s, i) => (
              <button key={s.from} type="button" onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)} aria-label={`${stepName(s.from, unit)}: ${s.joined} joined, ${s.left} left`} className={`relative h-full min-w-0 flex-1 cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-[#245BFF] ${i === at ? 'bg-[#245BFF]/[0.08]' : ''}`}>
                {s.joined > 0 && <span className="absolute left-1/2 w-3/5 max-w-7 -translate-x-1/2 rounded-t-[4px]" style={{ background: JOINED, bottom: `${(down / all) * 100}%`, height: `${(s.joined / all) * 100}%` }} />}
                {s.left > 0 && <span className="absolute left-1/2 w-3/5 max-w-7 -translate-x-1/2 rounded-b-[4px]" style={{ background: LEFT, top: `${(up / all) * 100}%`, height: `${(s.left / all) * 100}%` }} />}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="ml-10 mt-2 flex gap-[2px] text-xs text-[#5E6168]" aria-hidden="true">
        {steps.map((s, i) => <span key={s.from} className="relative h-4 min-w-0 flex-1">{(steps.length - 1 - i) % every === 0 && (i > 1 || every === 1) && <span className={`absolute whitespace-nowrap ${i === steps.length - 1 && every > 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>{stepName(s.from, unit, true)}</span>}</span>)}
      </div>
    </figure>
  );
};

export const PeopleSection: React.FC<{ refreshKey: number; onSurveys: () => void }> = ({ refreshKey, onSurveys }) => {
  const [unit, setUnit] = useState<PeopleUnit>('day');
  const [data, setData] = useState<MonitorPeople | null>(null);
  const [problem, setProblem] = useState('');
  const load = useCallback(async () => {
    try {
      setData(await monitoringService.people(unit));
      setProblem('');
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The numbers could not be loaded.'));
    }
  }, [unit]);
  useEffect(() => { void load(); }, [load, refreshKey]);
  if (problem && !data) return <Problem text={problem} onRetry={load} />;
  if (!data) return <Loading what="the people" />;
  const sum = (key: 'joined' | 'left') => data.steps.reduce((n, s) => n + s[key], 0);
  const facts: [string, number][] = [['Accounts in all', data.total], ['Children among them', data.children], ['Used the app today', data.active.day], ['Used it in 7 days', data.active.week], ['Used it in 30 days', data.active.month]];
  return (
    <div className="space-y-5">
      {problem && <Problem text={problem} onRetry={load} />}
      <section aria-label="People now" className={panel}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
          {facts.map(([name, n]) => <div key={name} className="flex flex-col-reverse justify-end"><dt className={quiet}>{name}</dt><dd className="font-heading text-3xl font-bold text-black">{n.toLocaleString('en-GB')}</dd></div>)}
        </dl>
        <p className={`mt-4 ${quiet}`}>“Used the app” counts people who were signed in. Numbers only: nobody is named here.</p>
      </section>
      <section aria-labelledby="mon-join" className={panel}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div><h2 id="mon-join" className={panelTitle}>Joining and leaving</h2><p className={quiet}>{sum('joined')} joined and {sum('left')} left in {SPAN[data.unit]}</p></div>
          <Choice label="Show by" options={UNITS} value={unit} onChange={setUnit} />
        </div>
        <PeopleChart key={data.unit} steps={data.steps} unit={data.unit} />
        <details className="mt-5 border-t border-[#E3E5EA] pt-3">
          <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-[#1A46D6]">Show as a table</summary>
          <table className="w-full text-sm tabular-nums">
            <thead><tr className="text-left text-[#4A4B50]"><th scope="col" className="py-2 font-semibold">{data.unit === 'day' ? 'Day' : data.unit === 'month' ? 'Month' : 'Year'}</th><th scope="col" className="py-2 text-right font-semibold">Joined</th><th scope="col" className="py-2 text-right font-semibold">Left</th></tr></thead>
            <tbody>{[...data.steps].reverse().map((s) => <tr key={s.from} className="border-t border-[#E9EAED] text-black"><th scope="row" className="py-2 text-left font-normal">{stepName(s.from, data.unit)}</th><td className="py-2 text-right">{s.joined}</td><td className="py-2 text-right">{s.left}</td></tr>)}</tbody>
          </table>
        </details>
        <p className={`mt-3 ${quiet}`}>A person leaves when the account is deleted. Accounts deleted before this page existed are not counted.</p>
      </section>
      <section className={`${panel} flex flex-wrap items-center justify-between gap-3`}>
        <p className="text-sm text-black">Why do people leave? Read what they say in <strong>Why are you leaving?</strong></p>
        <button type="button" onClick={onSurveys} className={plainButton}>Open surveys</button>
      </section>
    </div>
  );
};
