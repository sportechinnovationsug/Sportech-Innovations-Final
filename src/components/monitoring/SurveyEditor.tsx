import React, { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { surveyService } from '../../services/surveyService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { AUDIENCES, KINDS, MOMENTS, type QuestionKind, type SurveyAnswers, type SurveyAudience, type SurveyMoment, type SurveyQuestion, type SurveyRow } from '../../utils/surveys';
import { SurveyFields } from '../surveys/SurveyFields';
import { field, mainButton, panel, panelTitle, plainButton, quiet } from './monitoringUi';

const label = 'block text-sm font-semibold text-black';
const newId = () => `q${Math.random().toString(36).slice(2, 10)}`;
const blank = (): SurveyQuestion => ({ id: newId(), kind: 'stars', text: '', must: false });
const hasOptions = (kind: QuestionKind) => kind === 'choice' || kind === 'choices';
/** Empty lines go away only when saving, so that one can type a new line. */
const cleaned = (list: SurveyQuestion[]) => list.map((q) => ({ ...q, options: hasOptions(q.kind) ? (q.options || []).map((o) => o.trim()).filter(Boolean) : undefined }));

/** Writes a survey. Once people answered, only its name, text and last day can change. */
export const SurveyEditor: React.FC<{ survey: SurveyRow | null; onDone: () => void }> = ({ survey, onDone }) => {
  const [title, setTitle] = useState(survey?.title || '');
  const [intro, setIntro] = useState(survey?.intro || '');
  const [moment, setMoment] = useState<SurveyMoment>(survey?.moment || 'app');
  const [audience, setAudience] = useState<SurveyAudience>(survey?.audience || 'everyone');
  const [again, setAgain] = useState(String(survey?.againDays || ''));
  const [endsOn, setEndsOn] = useState(survey?.endsOn || '');
  const [questions, setQuestions] = useState<SurveyQuestion[]>(survey?.questions || [blank()]);
  const [tried, setTried] = useState<SurveyAnswers>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const locked = (survey?.answers || 0) > 0;
  const change = (i: number, part: Partial<SurveyQuestion>) => { setQuestions(questions.map((q, n) => (n === i ? { ...q, ...part } : q))); setTried({}); };
  const move = (i: number, by: number) => { const next = [...questions]; [next[i], next[i + by]] = [next[i + by], next[i]]; setQuestions(next); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      await surveyService.save(survey?.id || null, { title, intro, moment, audience, endsOn: endsOn || null, againDays: Number(again) || null, questions: locked ? survey!.questions : cleaned(questions) });
      onDone();
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The survey could not be saved. Please try again.'));
      setBusy(false);
    }
  };
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <form onSubmit={save} className={`${panel} space-y-5`}>
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className={panelTitle}>{survey ? 'Change the survey' : 'New survey'}</h2><button type="button" onClick={onDone} className={plainButton}>Back to the surveys</button></div>
        {locked && <p className="rounded-xl bg-[#FFF6E5] p-3 text-sm text-black">People answered this survey already, so its questions stay as they are. To change them, go back and press Copy.</p>}
        <label className={label}>Name, as people see it<input required minLength={3} maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} className={`mt-1.5 ${field}`} /></label>
        <label className={label}>Short text above the questions<textarea rows={3} maxLength={300} value={intro} onChange={(e) => setIntro(e.target.value)} className={`mt-1.5 ${field}`} /></label>
        <label className={label}>When people are asked
          <select disabled={locked} value={moment} onChange={(e) => setMoment(e.target.value as SurveyMoment)} className={`mt-1.5 ${field}`}>{(Object.keys(MOMENTS) as SurveyMoment[]).map((m) => <option key={m} value={m}>{MOMENTS[m].name}</option>)}</select>
          <span className={`mt-1.5 block font-normal ${quiet}`}>{MOMENTS[moment].text}</span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          {moment === 'app' && <label className={label}>Who is asked<select value={audience} onChange={(e) => setAudience(e.target.value as SurveyAudience)} className={`mt-1.5 ${field}`}>{(Object.keys(AUDIENCES) as SurveyAudience[]).map((a) => <option key={a} value={a}>{AUDIENCES[a]}</option>)}</select></label>}
          {moment === 'app' && <label className={label}>How often<select value={again} onChange={(e) => setAgain(e.target.value)} className={`mt-1.5 ${field}`}><option value="">Once</option><option value="90">Every 3 months</option><option value="180">Every 6 months</option><option value="365">Every year</option></select></label>}
          <label className={label}>Last day, if it ends<input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className={`mt-1.5 ${field}`} /></label>
        </div>
        {!locked && (
          <div className="space-y-4">
            <h3 className="text-base font-bold text-black">Questions</h3>
            <p className={quiet}>Two to five questions get the most answers. Do not ask for names, phone numbers or ages.</p>
            {questions.map((q, i) => (
              <fieldset key={q.id} className="space-y-3 rounded-xl bg-[#F4F5F7] p-4">
                <legend className="sr-only">Question {i + 1}</legend>
                <label className={label}>Question {i + 1}<input required minLength={3} maxLength={200} value={q.text} onChange={(e) => change(i, { text: e.target.value })} className={`mt-1.5 ${field}`} /></label>
                <label className={label}>Kind of answer<select value={q.kind} onChange={(e) => change(i, { kind: e.target.value as QuestionKind })} className={`mt-1.5 ${field}`}>{(Object.keys(KINDS) as QuestionKind[]).map((k) => <option key={k} value={k}>{KINDS[k]}</option>)}</select></label>
                {hasOptions(q.kind) && <label className={label}>Choices, one on each line<textarea required rows={4} value={(q.options || []).join('\n')} onChange={(e) => change(i, { options: e.target.value.split('\n') })} className={`mt-1.5 ${field}`} /></label>}
                <div className="flex flex-wrap items-center gap-2">
                  <label className="mr-auto flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-black"><input type="checkbox" checked={q.must} onChange={(e) => change(i, { must: e.target.checked })} className="h-5 w-5 accent-[#245BFF]" />Must be answered</label>
                  <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move question ${i + 1} up`} className={`${plainButton} !px-3`}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                  <button type="button" disabled={i === questions.length - 1} onClick={() => move(i, 1)} aria-label={`Move question ${i + 1} down`} className={`${plainButton} !px-3`}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                  <button type="button" disabled={questions.length === 1} onClick={() => setQuestions(questions.filter((_, n) => n !== i))} className={plainButton}>Remove</button>
                </div>
              </fieldset>
            ))}
            {questions.length < 12 && <button type="button" onClick={() => setQuestions([...questions, blank()])} className={plainButton}>Add a question</button>}
          </div>
        )}
        {problem && <p role="alert" className="text-sm font-semibold text-red-700">{problem}</p>}
        <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={mainButton}>{busy ? 'Saving…' : survey?.status === 'closed' ? 'Save' : 'Save as draft'}</button><button type="button" onClick={onDone} className={plainButton}>Cancel</button></div>
      </form>
      <section aria-labelledby="mon-s-preview" className={`${panel} xl:sticky xl:top-24`}>
        <h2 id="mon-s-preview" className={panelTitle}>How people see it</h2>
        <p className={`mb-5 ${quiet}`}>You can try it. Nothing is saved here.</p>
        <h3 className="text-[20px] font-bold text-black">{title || 'Name of the survey'}</h3>
        {intro && <p className="mb-6 mt-1 text-[15px] leading-relaxed text-[#3A3B40]">{intro}</p>}
        <div className="mt-5"><SurveyFields questions={cleaned(questions).map((q) => ({ ...q, text: q.text || 'Your question' }))} answers={tried} onChange={setTried} /></div>
      </section>
    </div>
  );
};
