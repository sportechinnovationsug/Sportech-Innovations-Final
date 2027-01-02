import React, { useCallback, useEffect, useState } from 'react';
import { surveyService } from '../../services/surveyService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { AUDIENCES, MOMENTS, surveyLink, type SurveyList, type SurveyRow } from '../../utils/surveys';
import { getSiteOrigin } from '../../utils/siteOrigin';
import { SurveyEditor } from './SurveyEditor';
import { SurveyResultsView } from './SurveyResultsView';
import { Loading, mainButton, panel, panelTitle, plainButton, Problem, quiet } from './monitoringUi';

const GROUPS: { status: SurveyRow['status']; title: string; empty: string }[] = [
  { status: 'live', title: 'Shown now', empty: 'No survey is shown at the moment.' },
  { status: 'draft', title: 'Drafts, nobody sees them yet', empty: 'There is no draft.' },
  { status: 'closed', title: 'Stopped', empty: '' },
];

/** Surveys: what people are asked, and what they answered. Names are never part of an answer. */
export const SurveysSection: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [list, setList] = useState<SurveyList | null>(null);
  const [problem, setProblem] = useState('');
  const [actionProblem, setActionProblem] = useState('');
  const [view, setView] = useState<{ kind: 'list' } | { kind: 'edit'; survey: SurveyRow | null } | { kind: 'results'; id: string }>({ kind: 'list' });
  const [asking, setAsking] = useState<{ id: string; action: 'publish' | 'delete' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const load = useCallback(() => {
    surveyService.list().then((l) => { setList(l); setProblem(''); }).catch((err) => setProblem(getReadableErrorMessage(err, 'The surveys could not be loaded.')));
  }, []);
  useEffect(load, [load, refreshKey]);
  const act = async (id: string, action: 'publish' | 'stop' | 'copy' | 'delete') => {
    setBusy(true);
    setActionProblem('');
    try {
      setList(await surveyService.act(id, action));
      setAsking(null);
    } catch (err) {
      setActionProblem(getReadableErrorMessage(err, 'This could not be done. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const copyLink = async (key: string) => {
    try { await navigator.clipboard.writeText(surveyLink(key, getSiteOrigin())); setCopied(key); } catch { setActionProblem('The link could not be copied. Press and hold it to copy it.'); }
  };
  const back = () => { setView({ kind: 'list' }); load(); window.scrollTo({ top: 0 }); };

  if (view.kind === 'edit') return <SurveyEditor survey={view.survey} onDone={back} />;
  if (view.kind === 'results') return <SurveyResultsView id={view.id} refreshKey={refreshKey} onBack={back} />;
  if (!list) return problem ? <Problem text={problem} onRetry={load} /> : <Loading what="surveys" />;

  const row = (s: SurveyRow) => (
    <li key={s.id} className="py-5 first:pt-4 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-base font-bold text-black">{s.title}</h3>
          <p className={`mt-1 ${quiet}`}>{MOMENTS[s.moment].name}{s.moment === 'app' ? `: ${AUDIENCES[s.audience].toLowerCase()}` : ''}. {s.questions.length} {s.questions.length === 1 ? 'question' : 'questions'}{s.endsOn ? `, last day ${s.endsOn}` : ''}.</p>
          {s.ended && <p className="mt-1 text-sm font-semibold text-[#8A4B00]">The last day is over, so nobody is asked any more.</p>}
        </div>
        <p className="text-sm text-[#4A4B50]"><span className="text-2xl font-bold tabular-nums text-black">{s.answers}</span> {s.answers === 1 ? 'answer' : 'answers'}{s.asked !== null && s.asked > 0 ? <span className="block">{s.asked} asked</span> : null}</p>
      </div>
      {s.key && s.status === 'live' && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#F4F5F7] p-3">
          <span className="min-w-0 flex-1 basis-56 select-all break-all text-sm text-black">{surveyLink(s.key, getSiteOrigin())}</span>
          <button type="button" onClick={() => copyLink(s.key!)} className={plainButton}>{copied === s.key ? 'Copied' : 'Copy link'}</button>
        </div>
      )}
      {asking?.id === s.id ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#CDD2DC] p-3">
          <p className="mr-auto basis-64 text-sm font-semibold text-black">{asking.action === 'publish' ? 'People will see this survey from now on. Publish it?' : `Delete this survey${s.answers ? ` and its ${s.answers} ${s.answers === 1 ? 'answer' : 'answers'}` : ''}? This cannot be undone.`}</p>
          <button type="button" disabled={busy} onClick={() => act(s.id, asking.action)} className={asking.action === 'publish' ? mainButton : `${plainButton} !border-red-300 !text-red-700`}>{asking.action === 'publish' ? 'Yes, publish' : 'Yes, delete'}</button>
          <button type="button" onClick={() => setAsking(null)} className={plainButton}>No</button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {s.status !== 'draft' && <button type="button" onClick={() => setView({ kind: 'results', id: s.id })} className={mainButton}>Results</button>}
          {s.status !== 'live' && list.mayPublish && <button type="button" onClick={() => { setActionProblem(''); setAsking({ id: s.id, action: 'publish' }); }} className={s.status === 'draft' ? mainButton : plainButton}>Publish</button>}
          {s.status !== 'live' && <button type="button" onClick={() => setView({ kind: 'edit', survey: s })} className={plainButton}>{s.status === 'draft' ? 'Read and change' : 'Change'}</button>}
          {s.status === 'live' && <button type="button" disabled={busy} onClick={() => act(s.id, 'stop')} className={plainButton}>Stop</button>}
          <button type="button" disabled={busy} onClick={() => act(s.id, 'copy')} className={plainButton}>Copy</button>
          {s.status !== 'live' && list.mayPublish && <button type="button" onClick={() => { setActionProblem(''); setAsking({ id: s.id, action: 'delete' }); }} className={plainButton}>Delete</button>}
        </div>
      )}
    </li>
  );
  return (
    <div className="space-y-5">
      {problem && <Problem text={problem} onRetry={load} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`max-w-[62ch] ${quiet}`}>Only adults are asked, at most once in 14 days, and answers are saved without a name.{list.mayPublish ? '' : ' You can write a survey. The super admin publishes it.'}</p>
        <button type="button" onClick={() => setView({ kind: 'edit', survey: null })} className={mainButton}>New survey</button>
      </div>
      {actionProblem && <p role="alert" className="text-sm font-semibold text-red-700">{actionProblem}</p>}
      {GROUPS.map((g) => {
        const rows = list.surveys.filter((s) => s.status === g.status);
        if (!rows.length && !g.empty) return null;
        return <section key={g.status} aria-labelledby={`mon-s-${g.status}`} className={panel}><h2 id={`mon-s-${g.status}`} className={panelTitle}>{g.title}</h2>{rows.length ? <ul className="divide-y divide-[#E3E5EA]">{rows.map(row)}</ul> : <p className={`mt-2 ${quiet}`}>{g.empty}</p>}</section>;
      })}
    </div>
  );
};
