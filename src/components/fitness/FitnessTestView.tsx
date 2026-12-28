import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Dumbbell, HeartPulse, Lock, ShieldAlert, Trash2 } from 'lucide-react';
import { EXERCISE_EQUIPMENT } from '../../services/fitness/fitnessExercisesService';
import { fitnessTestsService, type FitnessTest } from '../../services/fitness/fitnessTestsService';
import { changeText, isBetter, numberOf, resultProblem, resultText, testProgress, timeOf, type TestResult } from '../../services/fitness/testResults';
import type { Say } from '../../services/fitness/fitnessTexts';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { cardSurface } from '../common/cardStyles';
import { fieldInput, fieldLabel } from '../common/formStyles';
import { FitnessHealthCard, type HealthDate } from './FitnessHealthCard';
import { FitnessHealthDialog } from './FitnessHealthDialog';
import { NeedsText, T, useFitnessLanguage, useTwo } from './FitnessLanguage';
import { FitnessTestTimer } from './FitnessTestTimer';
import { FitnessVideo } from './FitnessVideo';
import { TestProgressLine } from './TestProgressLine';

const FIRST = 5;
const EMPTY = { value: '', minutes: '', seconds: '' };
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Sportech Fitness, piece F12: one test, with its clock, the place for the result, and the own results. */
export const FitnessTestView: React.FC<{ id: string; backTo: string; onBack: () => void }> = ({ id, backTo, onBack }) => {
  const { say } = useFitnessLanguage();
  const two = useTwo();
  // undefined = loading, null = not there (any more)
  const [test, setTest] = useState<FitnessTest | null | undefined>(undefined);
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [failed, setFailed] = useState('');
  const [health, setHealth] = useState<HealthDate>(undefined);
  const [askHealth, setAskHealth] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Array<(say: Say) => string> | null>(null);
  const [more, setMore] = useState(false);
  const [ask, setAsk] = useState<TestResult | null>(null);
  // The same result sent twice after a bad connection counts once.
  const sending = useRef({ id: '', value: -1 });
  const resultField = useRef<HTMLInputElement>(null);

  const loadResults = useCallback(async () => {
    try {
      setResults((await fitnessTestsService.results()).filter((r) => r.testId === id));
    } catch {
      setResults(null);
    }
  }, [id]);
  const load = useCallback(async () => {
    setFailed('');
    try {
      const [all] = await Promise.all([fitnessTestsService.list(), loadResults()]);
      setTest(all.find((t) => t.id === id) ?? null);
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'The test could not be loaded.');
    }
  }, [id, loadResults]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!test) return;
    const before = document.title;
    document.title = `${test.name} | Sportech Fitness`;
    return () => { document.title = before; };
  }, [test]);

  const back = <button type="button" onClick={onBack} className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#C9CAC4] bg-white px-4 text-[14px] font-semibold text-black hover:bg-[#EEF2FF]"><ArrowLeft className="h-4 w-4" aria-hidden="true" /><T k={backTo} /></button>;
  if (failed || test === null) {
    return (
      <div className="space-y-5">{back}
        <section role={failed ? 'alert' : undefined} className={`${cardSurface} p-8 text-center`}>
          <h2 className="text-[18px] font-bold"><T k={failed || 'This test is not available now'} /></h2>
          {failed ? <button type="button" onClick={() => void load()} className="btn-primary mt-4 min-h-[44px] px-5 text-[14px]"><T k="Try again" /></button> : <p className="mt-1 text-[14px] text-[#5E6168]"><T k="Your saved results stay in My fitness. Please choose another test." /></p>}
        </section>
      </div>
    );
  }
  if (!test) return <div className="space-y-5">{back}<div role="status" aria-label={say('Loading')} className={`${cardSurface} h-96 animate-pulse`} /></div>;

  const isTime = test.measure === 'hold' || test.measure === 'race';
  const change = (part: Partial<typeof EMPTY>) => {
    setForm((f) => ({ ...f, ...part }));
    setError('');
    setSaved(null);
  };
  const healthFirst = () => {
    if (health) return true;
    setAskHealth(true);
    return false;
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = isTime ? timeOf(form.minutes, form.seconds) : numberOf(form.value);
    const problem = resultProblem(test.measure, value);
    if (problem || value === null) return setError(problem);
    if (!healthFirst()) return;
    if (sending.current.value !== value || !sending.current.id) sending.current = { id: crypto.randomUUID(), value };
    setBusy(true);
    setError('');
    try {
      await fitnessTestsService.save(sending.current.id, test.id, value);
      sending.current = { id: '', value: -1 };
      const before = results ?? [];
      setSaved([
        (s) => s('Saved: {result}.', { result: resultText(test.measure, value, s) }),
        ...(before.length ? [(s: Say) => `${changeText(test.measure, value, before[0].value, s)}.`] : results ? [(s: Say) => s('This is your first result. Do the test again in about four weeks.')] : []),
        ...(before.length && before.every((r) => isBetter(test.measure, value, r.value)) ? [(s: Say) => s('Your best result so far!')] : []),
      ]);
      setForm(EMPTY);
      await loadResults();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Your result is not saved yet. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const removeResult = async (r: TestResult) => {
    setBusy(true);
    setError('');
    setSaved(null);
    try {
      await fitnessTestsService.removeResult(r.id);
      await loadResults();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The result was not deleted. Please try again.');
    } finally {
      setBusy(false);
      setAsk(null);
    }
  };

  const mine = results?.length ? testProgress(results)[0] : null;
  const list = (title: string, items: string[], Icon: typeof CheckCircle2, colour: string) => (
    <div>
      <h3 className="text-[17px] font-bold"><T k={title} /></h3>
      <ol className="mt-2 space-y-2">{items.map((t) => <li key={t} className="flex items-start gap-2.5 text-[15px] leading-relaxed"><Icon className={`mt-1 h-4 w-4 shrink-0 ${colour}`} aria-hidden="true" /><span className="min-w-0 break-words">{t}</span></li>)}</ol>
    </div>
  );
  const field = (key: keyof typeof EMPTY, label: string, whole: boolean) => (
    <div className="min-w-0 flex-1">
      <label htmlFor={`test-${key}`} className={fieldLabel}><T k={label} /></label>
      <input ref={key === 'minutes' ? undefined : resultField} id={`test-${key}`} type="text" inputMode={whole ? 'numeric' : 'decimal'} autoComplete="off" maxLength={8} value={form[key]} onChange={(e) => change({ [key]: e.target.value })} className={fieldInput({ invalid: Boolean(error) })} />
    </div>
  );

  return (
    <article className="space-y-5">
      {back}
      <header className={`${cardSurface} space-y-4 p-4 sm:p-6 lg:grid lg:grid-cols-2 lg:gap-7 lg:space-y-0`}>
        <div>{test.youtubeId && <FitnessVideo youtubeId={test.youtubeId} name={test.name} />}</div>
        <div className="space-y-5">
          <div>
            <h2 className="break-words text-[24px] font-extrabold leading-tight sm:text-[30px]">{test.name}</h2>
            <p className="mt-2 flex items-start gap-2 text-[15px]"><Dumbbell className="mt-0.5 h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" /><span className="min-w-0 break-words"><NeedsText equipment={EXERCISE_EQUIPMENT[test.equipment]} note={test.equipmentNote} /></span></p>
          </div>
          {list('How to do it', test.steps, CheckCircle2, 'text-[#245BFF]')}
          {list('Stay safe', test.safetyTips, ShieldAlert, 'text-[#8A5A00]')}
        </div>
      </header>

      <p className="flex items-start gap-3 rounded-[16px] bg-[#FFF6E0] p-4 text-[14px] leading-relaxed"><HeartPulse className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5A00]" aria-hidden="true" /><span><strong><T k="Test safely." /></strong> <T k="Stop when something hurts, or when you feel dizzy or very short of breath. If you are ill, injured or pregnant, ask a doctor before you start." /></span></p>
      <FitnessHealthCard date={health} onDate={setHealth} />

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section aria-label={say('Do the test')} className={`${cardSurface} space-y-4 p-4 sm:p-6`}>
          <h3 className="text-[20px] font-extrabold"><T k="Do the test" /></h3>
          {(isTime || test.timeLimit) && (
            <FitnessTestTimer
              measure={test.measure}
              limit={test.timeLimit}
              disabled={health === undefined}
              mayStart={() => { setSaved(null); return healthFirst(); }}
              onTime={(s) => change({ minutes: s >= 60 ? String(Math.floor(s / 60)) : '', seconds: String(Math.round((s % 60) * 10) / 10) })}
              onEnd={() => resultField.current?.focus({ preventScroll: true })}
            />
          )}
          <form noValidate onSubmit={(e) => void save(e)} className="space-y-3">
            <h4 className="text-[16px] font-bold"><T k="Your result" /></h4>
            <div className="flex gap-3">
              {isTime ? <>{field('minutes', 'Minutes', true)}{field('seconds', 'Seconds', false)}</> : field('value', test.measure === 'times' ? 'How many times' : 'Metres', test.measure === 'times')}
            </div>
            {error && <p role="alert" className="rounded-[12px] bg-[#FBE9EA] p-3 text-[14px] font-medium text-[#A5131D]"><T k={error} /></p>}
            {saved && <div role="status" className="rounded-[12px] bg-[#E7F3EC] p-3 text-[15px] text-[#0B5A2C]">{saved.map((t, i) => <p key={i} className={i === 0 ? 'font-bold' : ''}><T of={t} /></p>)}</div>}
            <button type="submit" disabled={busy || health === undefined} className="btn-primary min-h-[50px] w-full text-[16px] disabled:opacity-60"><T k={busy ? 'One moment…' : 'Save my result'} /></button>
          </form>
        </section>

        <section aria-label={say('My results')} className={`${cardSurface} space-y-4 p-4 sm:p-6`}>
          <div>
            <h3 className="text-[20px] font-extrabold"><T k="My results" /></h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-[#5E6168]"><Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><T k="Only you see them." /></p>
          </div>
          {results === null ? (
            <div role="alert" className="text-[14px]"><p><T k="Your results could not be loaded." /></p><button type="button" onClick={() => void loadResults()} className="mt-2 min-h-[44px] cursor-pointer rounded-[12px] border border-[#245BFF] px-4 font-semibold text-[#245BFF] hover:bg-[#EEF2FF]"><T k="Try again" /></button></div>
          ) : !mine ? <p className="text-[15px] text-[#5E6168]"><T k="No results yet. Your first one appears here." /></p> : (
            <>
              <dl className="grid grid-cols-3 gap-2 text-center">
                {([['First', mine.first], ['Best', mine.best], ['Latest', mine.latest]] as const).map(([k, r]) => <div key={k} className="rounded-[12px] bg-[#F7F7F2] px-2 py-3"><dt className="text-[13px] text-[#5E6168]"><T k={k} /></dt><dd className="mt-0.5 break-words text-[16px] font-extrabold leading-tight"><T of={(s) => resultText(r.measure, r.value, s)} /></dd></div>)}
              </dl>
              <TestProgressLine results={mine.results} />
              <ul className="divide-y divide-[#EDEDE8]">
                {(more ? mine.results : mine.results.slice(0, FIRST)).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-1.5 text-[15px]">
                    <span className="text-[#5E6168]">{day(r.doneAt)}</span>
                    <span className="flex items-center gap-1 font-semibold"><T of={(s) => resultText(r.measure, r.value, s)} /><button type="button" disabled={busy} onClick={() => setAsk(r)} aria-label={say('Delete the result {result} of {date}', { result: resultText(r.measure, r.value, say), date: day(r.doneAt) })} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[#5E6168] hover:bg-[#FBE9EA] hover:text-[#D21F2B]"><Trash2 className="h-4 w-4" aria-hidden="true" /></button></span>
                  </li>
                ))}
              </ul>
              {!more && mine.results.length > FIRST && <button type="button" onClick={() => setMore(true)} className="min-h-[44px] w-full cursor-pointer rounded-[12px] border border-[#245BFF] text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]"><T k="Show all {n} results" v={{ n: mine.results.length }} /></button>}
            </>
          )}
        </section>
      </div>

      {askHealth && <FitnessHealthDialog onClose={() => setAskHealth(false)} onDone={(d) => { setHealth(d); setAskHealth(false); }} />}
      <ConfirmDialogModal
        isOpen={ask !== null}
        serviceName="Sportech Fitness"
        title={two('Delete this result?')}
        message={ask ? `${resultText(ask.measure, ask.value, say)}, ${day(ask.doneAt)}. ${two('It is deleted for good.')}` : ''}
        confirmLabel={two('Delete')}
        cancelLabel={two('Cancel')}
        isProcessing={busy}
        onConfirm={() => { if (ask) void removeResult(ask); }}
        onClose={() => setAsk(null)}
      />
    </article>
  );
};
