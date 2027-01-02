import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Circle, CircleHelp } from 'lucide-react';
import { getPaymentsMode } from '../../services/paymentsService';
import { reportsService } from '../../services/reportsService';
import { getReadableErrorMessage } from '../../firebase/errors';
import type { SiteCheck } from '../../utils/monitoring';
import { dayName, LAUNCH, launchScore, stateOf, type LaunchChecks, type LaunchFacts } from '../../utils/reports';
import { Loading, panel, panelTitle, Problem, quiet } from './monitoringUi';

const ICON = { done: { icon: CheckCircle2, look: 'text-emerald-700', word: 'Ready' }, open: { icon: Circle, look: 'text-[#5E6168]', word: 'Open' }, unknown: { icon: CircleHelp, look: 'text-amber-800', word: 'Not known' } };

/** What must be ready before the launch. The application looks at what it can see itself; people tick the rest. */
export const LaunchPart: React.FC<{ refreshKey: number; site: SiteCheck | null }> = ({ refreshKey, site }) => {
  const [facts, setFacts] = useState<LaunchFacts | null>(null);
  const [payments, setPayments] = useState<LaunchChecks['payments']>(null);
  const [problem, setProblem] = useState('');
  const [tickProblem, setTickProblem] = useState('');
  const [busy, setBusy] = useState('');
  const load = useCallback(() => {
    reportsService.launch().then((f) => { setFacts(f); setProblem(''); }).catch((err) => setProblem(getReadableErrorMessage(err, 'The checklist could not be loaded.')));
    getPaymentsMode().then((m) => setPayments(m?.mode || null)).catch(() => {});
  }, []);
  useEffect(load, [load, refreshKey]);
  const tick = async (id: string, done: boolean) => {
    setBusy(id);
    setTickProblem('');
    try { setFacts(await reportsService.tick(id, done)); } catch (err) { setTickProblem(getReadableErrorMessage(err, 'This could not be saved. Please try again.')); } finally { setBusy(''); }
  };
  if (!facts) return problem ? <Problem text={problem} onRetry={load} /> : <Loading what="the checklist" />;
  const checks: LaunchChecks = { facts, site, payments };
  const score = launchScore(checks);
  return (
    <div className="space-y-5">
      {problem && <Problem text={problem} onRetry={load} />}
      <section aria-label="Ready for the launch" className={panel}>
        <h2 className="text-2xl font-bold text-black">{score.done === score.all ? 'Ready to launch' : `${score.done} of ${score.all} ready`}</h2>
        <div role="progressbar" aria-label="Ready for the launch" aria-valuemin={0} aria-valuemax={score.all} aria-valuenow={score.done} className="mt-4 h-3 rounded-[4px] bg-[#EEF0F4]"><span className="block h-full rounded-[4px] bg-[#245BFF]" style={{ width: `${(score.done / score.all) * 100}%` }} /></div>
        <p className={`mt-3 max-w-[68ch] ${quiet}`}>The application checks the points with a round sign by itself. You tick the square ones when they are really done. The name of the person who ticked is kept.</p>
        {tickProblem && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{tickProblem}</p>}
      </section>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {LAUNCH.map((g) => (
          <section key={g.title} aria-label={g.title} className={panel}>
            <h3 className={panelTitle}>{g.title}</h3>
            <ul className="mt-1 divide-y divide-[#E9EAED]">
              {g.items.map((item) => {
                const { state, now } = stateOf(item, checks);
                const { icon: Icon, look, word } = ICON[state];
                const by = facts.done[item.id];
                const body = (
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug text-black">{item.label}</span>
                    {item.check && <span className={`block text-sm ${state === 'done' ? 'text-[#4A4B50]' : 'text-black'}`}>{now}</span>}
                    {!item.check && by && <span className={`block ${quiet}`}>{by.by}, {dayName(by.at)}</span>}
                    {state !== 'done' && item.help && <span className={`block ${quiet}`}>{item.help}</span>}
                  </span>
                );
                return (
                  <li key={item.id} className="py-3">
                    {item.check ? <div className="flex items-start gap-3"><Icon className={`mt-px h-5 w-5 shrink-0 ${look}`} aria-hidden="true" /><span className="sr-only">{word}:</span>{body}</div>
                      : <label className="flex cursor-pointer items-start gap-3"><input type="checkbox" checked={state === 'done'} disabled={busy === item.id} onChange={(e) => tick(item.id, e.target.checked)} className="mt-px h-5 w-5 shrink-0 accent-[#245BFF]" />{body}</label>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
};
