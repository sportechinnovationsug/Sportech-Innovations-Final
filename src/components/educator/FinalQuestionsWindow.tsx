import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronRight, Copy, Edit3, Plus, Trash2 } from 'lucide-react';
import type { Course } from '../../types';
import { getReadableErrorMessage } from '../../firebase/errors';
import { FINAL_BANK, FINAL_PAPER, countOfYear, examYears, finalsService, isFullYear, thisExamYear, type BankQuestion, type ModuleYears } from '../../services/finalsService';
import { orderedModules } from '../../utils/academicStructure';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { AdminBadge, AdminWindow, adminCancel, adminDelete, adminEdit, adminError, adminPlain, adminPrimary } from '../admin/fitnessAdminUi';
import { QuestionText } from '../education/NoteText';

const label = 'block text-[14px] font-semibold text-slate-900';
const field = 'mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-[15px] font-normal text-slate-900 focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20';
const big = 'min-h-[44px] !text-[14px]';
type Form = { id?: string; section: 'A' | 'B'; question: string; options: string[]; correct: number; note: string };
const empty = (section: 'A' | 'B'): Form => ({ section, question: '', options: ['', '', '', ''], correct: -1, note: '' });

/** The questions of the final assessment of each module, by examination year. Learners never see this list; the app picks a paper from it. */
export const FinalQuestionsWindow: React.FC<{ courses: Course[]; startCourseId?: string; isAdmin: boolean; onClose: () => void }> = ({ courses, startCourseId, isAdmin, onClose }) => {
  const id = useId();
  const top = useRef<HTMLDivElement>(null);
  const withModules = courses.filter((c) => orderedModules(c).some((m) => !m.marking));
  const [courseId, setCourseId] = useState(() => (withModules.some((c) => c.id === startCourseId) ? startCourseId! : withModules.length === 1 ? withModules[0].id : ''));
  const [moduleId, setModuleId] = useState('');
  const [year, setYear] = useState(thisExamYear);
  const [toUse, setToUse] = useState(false);
  const [counts, setCounts] = useState<Record<string, ModuleYears>>({});
  const [list, setList] = useState<BankQuestion[] | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [leave, setLeave] = useState<'form' | 'window' | null>(null);
  const [toDelete, setToDelete] = useState<BankQuestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState('');

  const course = withModules.find((c) => c.id === courseId);
  const modules = orderedModules(course);
  const module = modules.find((m) => m.id === moduleId);
  const name = module ? `Module ${modules.indexOf(module) + 1}: ${module.title}` : '';

  const load = useCallback(async () => {
    if (!courseId) return;
    try {
      if (moduleId) setList(await finalsService.questions(courseId, moduleId, year));
      setCounts(await finalsService.counts(courseId));
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The questions could not be loaded. Please try again.'));
    }
  }, [courseId, moduleId, year]);
  useEffect(() => {
    setList(null);
    void load();
  }, [load]);
  const isWriting = Boolean(form);
  useEffect(() => {
    top.current?.parentElement?.scrollTo({ top: 0 });
  }, [isWriting, moduleId, year, problem, done]);

  const set = (change: Partial<Form>) => {
    setForm((f) => (f ? { ...f, ...change } : f));
    setIsDirty(true);
  };
  const show = (f: Form | null) => {
    setForm(f);
    setIsDirty(false);
    setProblem('');
    setDone('');
  };
  const run = async (job: () => Promise<unknown>, message: string, fallback: string) => {
    setBusy(true);
    setProblem('');
    try {
      await job();
      await load();
      setForm(null);
      setIsDirty(false);
      setDone(message);
    } catch (err) {
      setProblem(getReadableErrorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (form.question.trim().length < 5) return setProblem('Please write the question.');
    let answers: Pick<BankQuestion, 'options' | 'correct'> = {};
    if (form.section === 'A') {
      const kept = form.options.map((o, i) => ({ o: o.trim(), i })).filter(({ o }) => o);
      if (kept.length < 2) return setProblem('Write at least two answers.');
      if (new Set(kept.map(({ o }) => o.toLowerCase())).size < kept.length) return setProblem('Two answers are the same.');
      const correct = kept.findIndex(({ i }) => i === form.correct);
      if (correct < 0) return setProblem('Mark which answer is right.');
      answers = { options: kept.map(({ o }) => o), correct };
    }
    void run(() => finalsService.saveQuestion(courseId, moduleId, year, { id: form.id, section: form.section, question: form.question.trim(), note: form.note, ...answers }),
      isAdmin ? 'The question is saved.' : 'The question is saved. It is used when an Education admin approves it.', 'The question could not be saved. Please try again.');
  };

  const now = thisExamYear();
  const years = counts[moduleId];
  const inUse = years?.inUse || null;
  const count = countOfYear(years, year);
  const isEmpty = !count.a && !count.b && !count.waiting;
  // The newest earlier year with questions can be the start of an empty year.
  const copyFrom = years?.years.find((y) => y.year !== year && (y.a > 0 || y.b > 0))?.year;
  const openModule = (m: string) => {
    setYear(counts[m]?.inUse || thisExamYear());
    setModuleId(m);
    setDone('');
    setProblem('');
  };

  return (
    <>
      <AdminWindow eyebrow="Sportech Education" title="Final assessment questions" wide locked={busy} onClose={() => (isDirty ? setLeave('window') : onClose())}>
        <div ref={top} className="!mt-0" />
        {problem && <p role="alert" className={`${adminError} !text-[14px]`}>{problem}</p>}
        {done && <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[14px] text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />{done}</p>}

        {form && module ? (
          <form noValidate onSubmit={save} className="space-y-4">
            <p className="text-[14px] text-slate-600">{name}, {year} examination. {form.section === 'A' ? 'Section A: a short question, 1 mark.' : 'Section B: a longer question, 10 marks.'}</p>
            <label className={label}>
              Question *
              <textarea autoFocus rows={form.section === 'A' ? 3 : 6} maxLength={4000} value={form.question} onChange={(e) => set({ question: e.target.value })} className={field} />
            </label>
            {form.section === 'A' && (
              <fieldset className="space-y-2">
                <legend className={label}>Answers * <span className="font-normal text-slate-600">Press the circle of the right one. The app changes their order in every paper.</span></legend>
                {form.options.map((o, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <input type="radio" name={`${id}-right`} aria-label={`Answer ${i + 1} is right`} checked={form.correct === i} onChange={() => set({ correct: i })} className="h-5 w-5 shrink-0 accent-[#245BFF]" />
                    <input type="text" maxLength={500} aria-label={`Answer ${i + 1}`} value={o} onChange={(e) => set({ options: form.options.map((x, n) => (n === i ? e.target.value : x)) })} className={`${field} !mt-0`} />
                  </div>
                ))}
              </fieldset>
            )}
            <label className={label}>
              {form.section === 'A' ? 'Why this answer is right' : 'Marking guide'} <span className="font-normal text-slate-600">(only staff can read it)</span>
              <textarea rows={form.section === 'A' ? 2 : 5} maxLength={8000} value={form.note} onChange={(e) => set({ note: e.target.value })} className={field} />
            </label>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => (isDirty ? setLeave('form') : show(null))} className={`${adminCancel} ${big}`}>Cancel</button>
              <button type="submit" disabled={busy} className={`${adminPrimary} ${big}`}>{busy ? 'Saving…' : 'Save question'}</button>
            </div>
          </form>
        ) : module ? (
          <div className="space-y-4">
            <button type="button" onClick={() => { setModuleId(''); setDone(''); setProblem(''); }} className={`${adminPlain} ${big}`}><ArrowLeft className="h-4 w-4" aria-hidden="true" />All modules</button>
            <div>
              <h4 className="wrap-break-word text-[18px] font-bold text-slate-900">{name}</h4>
            </div>
            <section aria-label="Examination year" className="space-y-3 rounded-xl border border-slate-200 p-3.5">
              <div className="flex flex-wrap items-end gap-3">
                <label className={`${label} min-w-0 flex-1 basis-56`}>
                  Examination year
                  <select value={year} onChange={(e) => { setYear(Number(e.target.value)); setDone(''); setProblem(''); }} className={field}>
                    {examYears(years, now).map((y) => <option key={y} value={y}>{y}{y === inUse ? ' (in use)' : ''}</option>)}
                  </select>
                </label>
                {isAdmin && year !== inUse && isFullYear(count) && <button type="button" disabled={busy} onClick={() => setToUse(true)} className={`${adminPrimary} ${big}`}>Use the {year} examination</button>}
                {isAdmin && list && isEmpty && copyFrom && (
                  <button type="button" disabled={busy} onClick={() => void run(() => finalsService.copyYear(courseId, moduleId, copyFrom, year), `The questions of ${copyFrom} are copied into ${year}. Now change them as you like.`, 'The questions could not be copied. Please try again.')} className={`${adminPlain} ${big}`}>
                    <Copy className="h-4 w-4" aria-hidden="true" />Copy the questions of {copyFrom}
                  </button>
                )}
              </div>
              <p className="text-[14px] leading-relaxed text-slate-600">
                {year} has {count.a} short and {count.b} long questions. It needs at least {FINAL_BANK.a} and {FINAL_BANK.b}. {year === inUse ? (isFullYear(count) ? 'Learners get their papers from this year.' : 'This year is in use, but it has too few questions, so no new paper can start.') : isFullYear(count) ? 'Learners get them when this year is in use.' : 'Learners can get this year when it has enough approved questions.'}
              </p>
              {inUse && inUse < now ? <p className="text-[14px] text-amber-800">It is {now}, and the {inUse} examination is still in use.</p> : !inUse ? <p className="text-[14px] text-amber-800">No year is in use yet, so learners cannot start the final assessment.</p> : null}
            </section>
            {count.waiting > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-[14px] text-amber-900">{count.waiting} {count.waiting === 1 ? 'question waits' : 'questions wait'} for approval.</p>
                {isAdmin && <button type="button" disabled={busy} onClick={() => void run(() => finalsService.approveQuestions(courseId, moduleId, year), 'The questions are approved.', 'The questions could not be approved. Please try again.')} className={`${adminPrimary} ${big}`}>Approve all</button>}
              </div>
            )}
            {(['A', 'B'] as const).map((s) => (
              <section key={s} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-[16px] font-bold text-slate-900">Section {s}: {s === 'A' ? 'short questions' : 'long questions'}</h5>
                  <button type="button" onClick={() => show(empty(s))} className={`${adminPlain} ${big}`}><Plus className="h-4 w-4" aria-hidden="true" />Add a {s === 'A' ? 'short' : 'long'} question</button>
                </div>
                {!list ? <p className="text-[14px] text-slate-600">Loading…</p> : (
                  <ol className="space-y-2">
                    {list.filter((q) => q.section === s).map((q, i) => (
                      <li key={q.id} className="flex flex-col gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex gap-1.5 text-[15px]"><strong className="shrink-0 text-slate-900">{i + 1}.</strong><QuestionText text={q.question} className="flex-1" /></div>
                          {q.options && typeof q.correct === 'number' && <p className="wrap-break-word text-[14px] text-emerald-800">Right: {q.options[q.correct]}</p>}
                          {!q.isApproved && <AdminBadge tone="amber">Waiting for approval</AdminBadge>}
                        </div>
                        {q.canChange && (
                          <div className="flex shrink-0 gap-2">
                            <button type="button" aria-label={`Edit question ${i + 1} of section ${s}`} onClick={() => show({ id: q.id, section: s, question: q.question, options: [...(q.options || []), '', '', '', ''].slice(0, Math.max(4, q.options?.length || 0)), correct: q.correct ?? -1, note: q.note || '' })} className={`${adminEdit} ${big}`}><Edit3 className="h-4 w-4" aria-hidden="true" />Edit</button>
                            <button type="button" aria-label={`Delete question ${i + 1} of section ${s}`} onClick={() => { setDone(''); setToDelete(q); }} className={`${adminDelete} ${big}`}><Trash2 className="h-4 w-4" aria-hidden="true" />Delete</button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-[14px] leading-relaxed text-slate-600">Every module has an examination for each year, and you choose which year is in use. A paper takes {FINAL_PAPER.a} short and {FINAL_PAPER.b} long questions of that year by chance, so a year needs at least {FINAL_BANK.a} short and {FINAL_BANK.b} long questions. Learners never see the list.</p>
            <label className={label}>
              Course
              <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className={field}>
                <option value="">Choose the course</option>
                {withModules.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
            <ul className="space-y-2">
              {modules.map((m, i) => {
                if (m.marking) return null;
                const used = counts[m.id]?.inUse;
                const c = countOfYear(counts[m.id], used || now);
                const isReady = Boolean(used) && isFullYear(c);
                return (
                <li key={m.id}>
                  <button type="button" onClick={() => openModule(m.id)} className="flex min-h-[56px] w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-left hover:border-[#245BFF]">
                    <span className="min-w-0 flex-1">
                      <span className="block wrap-break-word text-[15px] font-semibold text-slate-900">Module {i + 1}: {m.title}</span>
                      <span className="block text-[13px] text-slate-600">{used || now}: {c.a} short, {c.b} long{c.waiting ? `, ${c.waiting} to approve` : ''}</span>
                    </span>
                    <AdminBadge tone={isReady ? 'green' : 'amber'}>{isReady ? `${used} in use` : 'Not ready'}</AdminBadge>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                  </button>
                </li>
                );
              })}
            </ul>
          </div>
        )}
      </AdminWindow>
      <ConfirmDialogModal isOpen={Boolean(leave)} variant="warning" serviceName="Sportech Education" title="Leave without saving?" message="Your changes are not saved yet." confirmLabel="Leave without saving" cancelLabel="Keep editing" onClose={() => setLeave(null)} onConfirm={() => { const all = leave === 'window'; setLeave(null); show(null); if (all) onClose(); }} />
      <ConfirmDialogModal isOpen={toUse} variant="primary" serviceName="Sportech Education" title={`Use the ${year} examination?`} message={`From now on, every new paper of this module takes questions of ${year}. A learner who has already started keeps the same paper. Results of other years do not change.`} confirmLabel={`Use ${year}`} cancelLabel="Not yet" isProcessing={busy} onClose={() => setToUse(false)} onConfirm={() => { setToUse(false); void run(() => finalsService.useYear(courseId, moduleId, year), `The ${year} examination is in use.`, 'The year could not be changed. Please try again.'); }} />
      <ConfirmDialogModal isOpen={Boolean(toDelete)} variant="danger" serviceName="Sportech Education" title="Delete this question?" message="It is deleted for good. Papers that already have it keep it." confirmLabel="Delete question" cancelLabel="Keep it" isProcessing={busy} onClose={() => setToDelete(null)} onConfirm={() => { const q = toDelete!; setToDelete(null); void run(() => finalsService.deleteQuestion(q.id), 'The question is deleted.', 'The question could not be deleted. Please try again.'); }} />
    </>
  );
};
