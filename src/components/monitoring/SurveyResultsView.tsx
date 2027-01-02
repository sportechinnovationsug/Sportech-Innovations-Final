import React, { useCallback, useEffect, useState } from 'react';
import { surveyService } from '../../services/surveyService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { answerRows, promoterScore, resultsCsv, type QuestionResult, type SurveyQuestion, type SurveyResults } from '../../utils/surveys';
import { Choice, field, Loading, panel, panelTitle, plainButton, Problem, quiet } from './monitoringUi';

const TIMES = [{ id: '30', label: '30 days' }, { id: '365', label: '1 year' }, { id: 'all', label: 'All' }] as const;
type Time = (typeof TIMES)[number]['id'];
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** One question: a bar for each answer with its number, or what people wrote. */
const Result: React.FC<{ q: SurveyQuestion; r: QuestionResult }> = ({ q, r }) => {
  const [all, setAll] = useState(false);
  const texts = r.texts || [];
  const score = q.kind === 'score' ? promoterScore(r.counts || {}) : null;
  return (
    <section className={panel}>
      <h3 className="text-base font-bold leading-snug text-black">{q.text}</h3>
      <p className={`mt-1 ${quiet}`}>{r.answered} {r.answered === 1 ? 'person' : 'people'} answered{r.average !== null ? `, ${r.average} out of ${q.kind === 'stars' ? 5 : 10} on average` : ''}{q.kind === 'choices' ? ', several choices each' : ''}.</p>
      {score !== null && <p className="mt-2 text-sm text-black"><strong className="tabular-nums">Recommendation score {score > 0 ? `+${score}` : score}</strong>, from −100 to +100: people who gave 9 or 10, minus people who gave 0 to 6. Above 0 is good, above 50 is excellent.</p>}
      {q.kind !== 'text' ? (
        <dl className="mt-4 space-y-2.5">
          {answerRows(q).map((a) => {
            const n = r.counts?.[a.key] || 0;
            const share = r.answered ? Math.round((n / r.answered) * 100) : 0;
            return (
              <div key={a.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_5.5rem]">
                <dt className="text-sm text-black">{a.label}</dt>
                <dd className="text-right text-sm tabular-nums text-black sm:order-3"><strong>{n}</strong> <span className="text-[#4A4B50]">({share}%)</span></dd>
                <dd aria-hidden="true" className="col-span-2 h-3 self-center sm:order-2 sm:col-span-1"><span className="block h-full rounded-r-[4px] bg-[#245BFF]" style={{ width: `${share}%`, minWidth: n ? 4 : 0 }} /></dd>
              </div>
            );
          })}
        </dl>
      ) : texts.length ? (
        <>
          <ul className="mt-4 divide-y divide-[#E3E5EA]">{(all ? texts : texts.slice(0, 8)).map((t, i) => <li key={i} className="py-3"><p className="whitespace-pre-line break-words text-sm leading-relaxed text-black">{t.text}</p><p className="mt-1 text-xs text-[#4A4B50]">{day(t.day)}</p></li>)}</ul>
          {texts.length > 8 && !all && <button type="button" onClick={() => setAll(true)} className={plainButton}>Show all {texts.length}</button>}
        </>
      ) : <p className={`mt-3 ${quiet}`}>Nobody wrote something yet.</p>}
    </section>
  );
};

export const SurveyResultsView: React.FC<{ id: string; refreshKey: number; onBack: () => void }> = ({ id, refreshKey, onBack }) => {
  const [time, setTime] = useState<Time>('all');
  const [about, setAbout] = useState('');
  const [results, setResults] = useState<SurveyResults | null>(null);
  const [problem, setProblem] = useState('');
  const load = useCallback(() => {
    surveyService.results(id, time === 'all' ? null : Number(time), about || null).then((r) => { setResults(r); setProblem(''); }).catch((err) => setProblem(getReadableErrorMessage(err, 'The results could not be loaded.')));
  }, [id, time, about]);
  useEffect(load, [load, refreshKey]);
  const download = () => {
    const url = URL.createObjectURL(new Blob([resultsCsv(results!)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${results!.survey.title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}-results.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const { survey, total, abouts } = results || {};
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className={panelTitle}>{survey?.title || 'Results'}</h2>
        <div className="flex flex-wrap gap-2">{!!total && <button type="button" onClick={download} className={plainButton}>Download for Excel</button>}<button type="button" onClick={onBack} className={plainButton}>Back to the surveys</button></div>
      </div>
      {problem && <Problem text={problem} onRetry={load} />}
      {!results ? !problem && <Loading what="results" /> : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Choice label="Answers from" options={TIMES} value={time} onChange={setTime} />
            {!!abouts?.length && <label className="flex min-w-0 flex-1 basis-60 items-center gap-2 text-sm font-semibold text-black">Course<select value={about} onChange={(e) => setAbout(e.target.value)} className={field}><option value="">All courses</option>{abouts.map((a) => <option key={a.about} value={a.about}>{a.title} ({a.answers})</option>)}</select></label>}
          </div>
          <p className={quiet}><strong className="text-black">{total} {total === 1 ? 'answer' : 'answers'}</strong>{total && total < 10 ? '. Few people answered so far, so read the percentages with care.' : '.'}</p>
          {total ? survey!.questions.map((q) => { const r = results.questions.find((x) => x.id === q.id); return r ? <Result key={q.id} q={q} r={r} /> : null; }) : <p className={`${panel} ${quiet}`}>There are no answers in this time.</p>}
        </>
      )}
    </div>
  );
};
