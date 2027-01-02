import React, { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { monitoringService } from '../../services/monitoringService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { biggestLoss, change as compare, ENOUGH, part, busiestHours, pageName, PATHS, pathSteps, PLACES, type AppUse, type Named } from '../../utils/appUse';
import { roundTop, stepName } from '../../utils/monitoring';
import { COUNT_FROM } from '../../utils/useCounter';
import { Choice, Loading, panel, panelTitle, plainButton, Problem, quiet } from './monitoringUi';

const TIMES = [{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }, { id: '90', label: '90 days' }] as const;
const BLUE = '#245BFF';
const number = (n: number) => n.toLocaleString('en-GB');

const VisitChart: React.FC<{ steps: AppUse['visits']['steps'] }> = ({ steps }) => {
  const [at, setAt] = useState(steps.length - 1);
  const top = roundTop(Math.max(...steps.map((s) => s.n)));
  const now = steps[Math.min(at, steps.length - 1)];
  const every = steps.length > 60 ? 30 : steps.length > 7 ? 7 : 2;
  return (
    <figure>
      <figcaption aria-live="polite" className="text-sm text-black"><strong>{stepName(now.from, 'day')}</strong>: {number(now.n)} {now.n === 1 ? 'visit' : 'visits'} from {number(now.v)} {now.v === 1 ? 'visitor' : 'visitors'}</figcaption>
      <div className="mt-4 flex gap-2">
        <div className="relative h-48 w-10 shrink-0 text-right text-xs tabular-nums text-[#5E6168]" aria-hidden="true"><span className="absolute right-0 top-0 -translate-y-1/2">{number(top)}</span><span className="absolute bottom-0 right-0 translate-y-1/2">0</span></div>
        <div className="flex h-48 min-w-0 flex-1 gap-px border-b border-t border-b-[#9A9DA4] border-t-[#E9EAED] sm:gap-[2px]">
          {steps.map((s, i) => (
            <button key={s.from} type="button" onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)} aria-label={`${stepName(s.from, 'day')}: ${s.n} visits from ${s.v} visitors`} className={`relative h-full min-w-0 flex-1 cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-[#245BFF] ${i === at ? 'bg-[#245BFF]/[0.08]' : ''}`}>
              {s.n > 0 && <span className="absolute bottom-0 left-1/2 w-3/5 max-w-7 -translate-x-1/2 rounded-t-[4px]" style={{ background: BLUE, height: `${(s.n / top) * 100}%` }} />}
            </button>
          ))}
        </div>
      </div>
      <div className="ml-12 mt-2 flex gap-px text-xs text-[#5E6168] sm:gap-[2px]" aria-hidden="true">
        {steps.map((s, i) => <span key={s.from} className="relative h-4 min-w-0 flex-1">{(steps.length - 1 - i) % every === 0 && (i > 1 || every === 1) && <span className={`absolute whitespace-nowrap ${i === steps.length - 1 && every > 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'}`}>{stepName(s.from, 'day', true)}</span>}</span>)}
      </div>
    </figure>
  );
};

/** A list with a bar for each number; the longest bar is the first one. */
const Bars: React.FC<{ rows: Named[]; empty: string }> = ({ rows, empty }) => rows.length === 0 ? <p className={`mt-2 ${quiet}`}>{empty}</p> : (
  <dl className="mt-4 space-y-3">
    {rows.map((r, i) => (
      <div key={`${r.name}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
        <dt className="text-sm text-black wrap-break-word">{r.name}</dt><dd className="text-right text-sm font-bold tabular-nums text-black">{number(r.n)}</dd>
        <dd aria-hidden="true" className="col-span-2 h-2"><span className="block h-full rounded-r-[4px]" style={{ background: BLUE, width: `${(r.n / rows[0].n) * 100}%`, minWidth: 3 }} /></dd>
      </div>
    ))}
  </dl>
);

/** How the application is used. Only numbers: who somebody is cannot be seen here, because it is never kept. */
export const AppUseSection: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [time, setTime] = useState<'7' | '30' | '90'>('30');
  const [data, setData] = useState<AppUse | null>(null);
  const [problem, setProblem] = useState('');
  const [removing, setRemoving] = useState('');
  const [removeProblem, setRemoveProblem] = useState('');
  const load = useCallback(() => {
    monitoringService.use(Number(time) as AppUse['days']).then((d) => { setData(d); setProblem(''); }).catch((err) => setProblem(getReadableErrorMessage(err, 'The numbers could not be loaded.')));
  }, [time]);
  useEffect(load, [load, refreshKey]);
  const remove = async (place: string, words: string) => {
    setRemoveProblem('');
    try {
      await monitoringService.removeWords(place, words);
      setRemoving('');
      load();
    } catch (err) {
      setRemoveProblem(getReadableErrorMessage(err, 'The words could not be removed. Please try again.'));
    }
  };
  if (!data) return problem ? <Problem text={problem} onRetry={load} /> : <Loading what="the numbers" />;
  if (!data.since) return (
    <section className={panel}>
      <h2 className={panelTitle}>{Date.now() < COUNT_FROM ? 'Counting starts on 4 January 2027' : 'No visit was counted yet'}</h2>
      <p className={`mt-2 max-w-[68ch] ${quiet}`}>Here you will see how many visits there are each day, which pages are opened most, what people search for and do not find, and where they stop. The privacy policy tells people about it first. Visits of admins and educators are not counted.</p>
    </section>
  );
  const { visits } = data;
  const change = compare(visits.total, visits.before);
  const all = Object.values(visits.devices).reduce((a, b) => a + b, 0);
  const share = (id: string) => part(visits.devices[id] || 0, all);
  const facts: [string, string][] = [['Visits', number(visits.total)], ['Visitors', number(visits.visitors)], ['Came for the first time', number(visits.fresh)], ['Came back', number(Math.max(0, visits.visitors - visits.fresh))]];
  const busiest = all >= ENOUGH ? busiestHours(visits.hours) : null;
  return (
    <div className="space-y-5">
      {problem && <Problem text={problem} onRetry={load} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Choice label="Numbers of the last" options={TIMES} value={time} onChange={setTime} />
        <p className={quiet}>Numbers only, kept for 90 days. Admins and educators are not counted.</p>
      </div>
      <section aria-labelledby="mon-visits" className={panel}>
        <h2 id="mon-visits" className={panelTitle}>Visits</h2>
        <p className={quiet}>{change !== null ? `${change === 0 ? 'As many as' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'fewer'} than`} in the ${data.days} days before` : 'Too early to compare with the days before'}</p>
        <dl className="mb-6 mt-4 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">{facts.map(([name, n]) => <div key={name} className="flex flex-col-reverse justify-end"><dt className={quiet}>{name}</dt><dd className="font-heading text-2xl font-bold text-black">{n}</dd></div>)}</dl>
        <p className="mb-6 text-sm text-black">On a phone: <strong>{share('phone')}</strong>, on a tablet: <strong>{share('tablet')}</strong>, on a computer: <strong>{share('computer')}</strong>. {busiest && <>Busiest hours: <strong>{busiest}</strong>.</>}</p>
        <VisitChart key={data.days} steps={visits.steps} />
        <p className={`mt-4 ${quiet}`}>A visitor is one device, counted once. Somebody who uses a phone and a computer counts as two.</p>
      </section>

      <section aria-labelledby="mon-stop" className={panel}>
        <h2 id="mon-stop" className={panelTitle}>Where people stop</h2>
        <p className={quiet}>Each visit counts once for each step.</p>
        <div className="mt-5 grid gap-x-10 gap-y-8 lg:grid-cols-2">
          {PATHS.map((path) => {
            const steps = pathSteps(path, data.steps);
            const worst = biggestLoss(steps);
            return (
              <div key={path.title}>
                <h3 className="text-base font-bold text-black">{path.title}</h3>
                {steps[0].n < ENOUGH && <p className={quiet}>Too early to judge: wait for {ENOUGH} at the first step.</p>}
                <ol className="mt-3 space-y-3">
                  {steps.map((s, i) => (
                    <li key={s.id}>
                      <div className="flex items-baseline justify-between gap-3 text-sm text-black"><span>{s.label}</span><span className="shrink-0 tabular-nums"><strong>{number(s.n)}</strong>{i > 0 && s.share !== null && <span className="text-[#4A4B50]">{steps[0].n < ENOUGH ? ` of ${steps[0].n}` : ` (${part(s.n, steps[0].n)})`}</span>}</span></div>
                      <div aria-hidden="true" className="mt-1 h-3 rounded-r-[4px] bg-[#EEF0F4]"><span className="block h-full rounded-r-[4px]" style={{ background: BLUE, width: `${s.share ?? 100}%`, minWidth: s.n ? 3 : 0, visibility: s.n ? 'visible' : 'hidden' }} /></div>
                      {i === worst && <p className="mt-1 text-sm font-semibold text-[#8A4B00]">Biggest loss: {number(s.lost || 0)} stopped before this step</p>}
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="mon-search" className={panel}>
        <h2 id="mon-search" className={panelTitle}>Searched and not found</h2>
        <p className={`max-w-[68ch] ${quiet}`}>A good list for new courses, products and help answers. Words are shown when they were searched at least three times, and never when they hold the name of somebody with an account.</p>
        {data.searches.length > 0 && <p className="mt-3 text-sm text-black">{data.searches.map((s) => `${PLACES[s.place]}: ${number(s.n)} ${s.n === 1 ? 'search' : 'searches'}, ${number(s.none)} without a result`).join('. ')}.</p>}
        {data.nothing.length ? (
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-left text-[#4A4B50]"><th scope="col" className="py-2 font-semibold">Words</th><th scope="col" className="py-2 font-semibold">Where</th><th scope="col" className="py-2 text-right font-semibold">Times</th><th scope="col" className="py-2"><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>{data.nothing.map((w) => removing === `${w.place}|${w.words}` ? (
              <tr key={`${w.place}${w.words}`} className="border-t border-[#E9EAED]"><td colSpan={4} className="py-3">
                <div className="flex flex-wrap items-center gap-2"><p className="mr-auto basis-52 text-sm font-semibold text-black wrap-anywhere">Remove “{w.words}”? These words will not be shown again.</p><button type="button" onClick={() => remove(w.place, w.words)} className={`${plainButton} !border-red-300 !text-red-700`}>Yes, remove</button><button type="button" onClick={() => setRemoving('')} className={plainButton}>No</button></div>
                {removeProblem && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{removeProblem}</p>}
              </td></tr>
            ) : <tr key={`${w.place}${w.words}`} className="border-t border-[#E9EAED] text-black"><th scope="row" className="py-2.5 pr-3 text-left font-semibold wrap-anywhere">{w.words}</th><td className="py-2.5 pr-3">{PLACES[w.place]}</td><td className="py-2.5 text-right tabular-nums">{number(w.n)}</td><td className="w-11 py-0.5 text-right"><button type="button" onClick={() => { setRemoveProblem(''); setRemoving(`${w.place}|${w.words}`); }} aria-label={`Remove ${w.words}`} className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-[#4A4B50] hover:bg-[#F1F4FF] hover:text-black focus-visible:outline-2 focus-visible:outline-[#245BFF]"><Trash2 className="h-4 w-4" aria-hidden="true" /></button></td></tr>)}</tbody>
          </table>
        ) : <p className={`mt-3 ${quiet}`}>No words were searched three times without a result.</p>}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-3">
        <section aria-labelledby="mon-pages" className={panel}><h2 id="mon-pages" className={panelTitle}>Pages</h2><Bars rows={data.pages.map((p) => ({ name: pageName(p.name), n: p.n }))} empty="No page was counted yet." /></section>
        <section aria-labelledby="mon-courses" className={panel}><h2 id="mon-courses" className={panelTitle}>Courses</h2><Bars rows={data.courses} empty="No course was opened yet." /></section>
        <section aria-labelledby="mon-products" className={panel}><h2 id="mon-products" className={panelTitle}>Products</h2><Bars rows={data.products} empty="No product was opened yet." /></section>
      </div>
    </div>
  );
};
