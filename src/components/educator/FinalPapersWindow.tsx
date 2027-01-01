import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCircle2, ChevronRight, ExternalLink, X } from 'lucide-react';
import { getReadableErrorMessage } from '../../firebase/errors';
import { FINAL_MARKS, finalsService, type FinalLines, type StaffPaper, type StaffPaperFull } from '../../services/finalsService';
import { safeFormatDateTime } from '../../utils/safeHelpers';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { AdminBadge, AdminWindow, adminCancel, adminError, adminPlain, adminPrimary, type AdminTone } from '../admin/fitnessAdminUi';
import { QuestionText } from '../education/NoteText';

const big = 'min-h-[44px] !text-[14px]';
const field = 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-[15px] text-black focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20';
const STATE: Record<StaffPaper['state'], { text: string; tone: AdminTone }> = {
  handed_in: { text: 'To mark', tone: 'amber' },
  marked: { text: 'Waiting for approval', tone: 'blue' },
  approved: { text: 'Finished', tone: 'green' },
  void: { text: 'Does not count', tone: 'slate' },
};

/** Educators mark the long answers of the final assessments; an administrator approves the marks. */
export const FinalPapersWindow: React.FC<{ isAdmin: boolean; onClose: () => void }> = ({ isAdmin, onClose }) => {
  const top = useRef<HTMLDivElement>(null);
  const [list, setList] = useState<StaffPaper[] | null>(null);
  const [paper, setPaper] = useState<StaffPaperFull | null>(null);
  const [lines, setLines] = useState<FinalLines>({});
  const [talkOk, setTalkOk] = useState<boolean | null>(null);
  const [comment, setComment] = useState('');
  const [note, setNote] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [leave, setLeave] = useState<'paper' | 'window' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState('');

  const load = useCallback(async () => {
    try {
      setList(await finalsService.papers());
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The papers could not be loaded. Please try again.'));
    }
  }, []);
  useEffect(() => void load(), [load]);
  const openId = paper?.id;
  useEffect(() => {
    top.current?.parentElement?.scrollTo({ top: 0 });
  }, [openId, done]);

  const show = (p: StaffPaperFull | null) => {
    setPaper(p);
    setLines(p?.lines || {});
    setTalkOk(p?.talkOk ?? null);
    setComment(p?.comment || '');
    setNote('');
    setIsDirty(false);
    setProblem('');
  };
  const run = async (job: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setProblem('');
    try {
      await job();
      show(null);
      setDone(message);
      await load();
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'This could not be saved. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const open = async (id: string) => {
    setBusy(true);
    setProblem('');
    setDone('');
    try {
      show(await finalsService.paper(id));
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The paper could not be opened. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const long = (paper?.questions || []).filter((q) => q.section === 'B');
  const short = (paper?.questions || []).filter((q) => q.section === 'A');
  const sum = long.reduce((n, q) => n + (lines[q.id]?.marks ?? 0), 0);
  const setLine = (id: string, change: { marks?: number; comment?: string }) => {
    setLines((l) => ({ ...l, [id]: { ...l[id], ...change } }));
    setIsDirty(true);
  };
  const save = () => {
    if (!paper) return;
    if (talkOk === null) return setProblem('Say whether the learner explained the two answers.');
    if (talkOk) {
      for (const [i, q] of long.entries()) {
        const m = lines[q.id]?.marks;
        if (m === undefined) return setProblem(`Give marks for question ${short.length + i + 1}. Use 0 when there is nothing.`);
        if (!(m >= 0 && m <= 10) || m * 2 !== Math.floor(m * 2)) return setProblem(`Question ${short.length + i + 1} can have 0 to 10 marks, whole or half.`);
      }
    } else if (comment.trim().length < 10) return setProblem('Tell the learner why the paper does not count.');
    void run(() => finalsService.mark(paper.id, lines, talkOk, comment), isAdmin ? 'The marks are saved, and the learner sees them.' : 'The marks are sent to an Education admin for approval.');
  };

  return (
    <>
      <AdminWindow eyebrow="Sportech Education" title="Final assessment papers" wide locked={busy} onClose={() => (isDirty ? setLeave('window') : onClose())}>
        <div ref={top} className="!mt-0" />
        {done && !paper && <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[14px] text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />{done}</p>}
        {problem && !paper && <p role="alert" className={`${adminError} !text-[14px]`}>{problem}</p>}

        {!paper ? (
          !list ? <p className="text-[14px] text-slate-600">Loading…</p> : list.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-[15px] text-slate-700">No papers yet. When a learner hands in a final assessment, it stands here.</p>
          ) : (
            <ul className="space-y-2">
              {list.map((p) => (
                <li key={p.id} className="rounded-xl border border-slate-200">
                  <button type="button" disabled={busy} onClick={() => void open(p.id)} className="flex min-h-[56px] w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50">
                    <span className="min-w-0 flex-1">
                      <span className="block wrap-break-word text-[15px] font-semibold text-slate-900">{p.learnerName}</span>
                      <span className="block wrap-break-word text-[13px] text-slate-600">{p.moduleTitle}, {p.examYear ? `${p.examYear} examination, ` : ''}paper {p.attempt}. {p.courseTitle}</span>
                      <span className="block text-[13px] text-slate-600">{safeFormatDateTime(p.handedInAt || '', 'en-GB')}{p.marks !== undefined && p.state !== 'void' ? `. ${p.marks} of ${FINAL_MARKS}` : ''}</span>
                    </span>
                    <AdminBadge tone={STATE[p.state].tone}>{STATE[p.state].text}</AdminBadge>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                  </button>
                  {p.adminNote && <p className="border-t border-slate-200 px-3.5 py-2 text-[14px] text-slate-700"><strong>Sent back:</strong> {p.adminNote}</p>}
                  {p.needsMeeting && (
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3.5 py-2.5">
                      <p className="text-[14px] text-slate-700">Three results below 50. Meet the learner first.</p>
                      <button type="button" disabled={busy} onClick={() => void run(() => finalsService.permit(p.id), 'The learner can take a new paper.')} className={`${adminPlain} ${big}`}>We met: open a new try</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )
        ) : (
          <div className="space-y-5">
            <button type="button" onClick={() => (isDirty ? setLeave('paper') : show(null))} className={`${adminPlain} ${big}`}><ArrowLeft className="h-4 w-4" aria-hidden="true" />All papers</button>
            <div>
              <h4 className="wrap-break-word text-[19px] font-bold text-black">{paper.learnerName}</h4>
              <p className="wrap-break-word text-[14px] text-slate-600">{paper.moduleTitle}, {paper.examYear ? `${paper.examYear} examination, ` : ''}paper {paper.attempt}. Handed in {safeFormatDateTime(paper.handedInAt || '', 'en-GB')}</p>
            </div>

            <section className="space-y-3">
              <h5 className="text-[17px] font-bold text-black">Section B: give marks</h5>
              {long.map((q, i) => (
                <div key={q.id} className="space-y-3 rounded-[14px] border border-[#E2E2DC] p-3.5 sm:p-4">
                  <div className="flex gap-2 text-[16px]"><strong className="shrink-0 text-black">{short.length + i + 1}.</strong><QuestionText text={q.question} className="flex-1" /></div>
                  <p className="whitespace-pre-line wrap-break-word rounded-[12px] bg-[#F7F7F3] p-3 text-[16px] leading-relaxed text-black">{String(paper.answers[q.id] ?? '').trim() || 'No answer.'}</p>
                  {q.note && <details className="rounded-[12px] border border-[#C9D6FF] bg-[#F5F8FF] p-3"><summary className="cursor-pointer text-[14px] font-bold text-black">Marking guide</summary><p className="mt-2 whitespace-pre-line wrap-break-word text-[15px] text-black">{q.note}</p></details>}
                  <label className="flex items-center gap-2 text-[15px] font-semibold text-black">
                    Marks
                    <input type="number" inputMode="decimal" min={0} max={10} step={0.5} value={lines[q.id]?.marks ?? ''} onChange={(e) => setLine(q.id, { marks: e.target.value === '' ? undefined : Number(e.target.value) })} className="min-h-[44px] w-[80px] rounded-xl border border-slate-400 bg-white px-2 text-center text-[17px] font-bold text-black focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20" />
                    of 10
                  </label>
                  <input type="text" maxLength={1000} aria-label={`Comment on question ${short.length + i + 1}`} placeholder="Comment for the learner" value={lines[q.id]?.comment || ''} onChange={(e) => setLine(q.id, { comment: e.target.value })} className={`${field} min-h-[44px]`} />
                </div>
              ))}
            </section>

            <details className="rounded-[14px] border border-[#E2E2DC] p-3.5 sm:p-4">
              <summary className="cursor-pointer text-[16px] font-bold text-black">Section A: {paper.marksA ?? 0} of {short.length} right, marked by the app</summary>
              <ol className="mt-3 space-y-2.5">
                {short.map((q, i) => {
                  const a = paper.answers[q.id];
                  const isRight = a === q.correct;
                  return (
                    <li key={q.id} className="flex gap-2 text-[15px] text-black">
                      {isRight ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-label="Right" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-label="Wrong" />}
                      <div className="min-w-0 flex-1 wrap-break-word"><div className="flex gap-1.5"><span className="shrink-0">{i + 1}.</span><QuestionText text={q.question} className="flex-1" /></div><span className="block text-[#5E6168]">Answer: {typeof a === 'number' ? q.options?.[a] : 'none'}{!isRight && `. Right: ${q.options?.[q.correct ?? 0]}`}</span></div>
                    </li>
                  );
                })}
              </ol>
            </details>

            <fieldset className="space-y-3 rounded-[14px] border border-[#E2E2DC] p-3.5 sm:p-4">
              <legend className="px-1 text-[16px] font-bold text-black">Did the learner explain these answers?</legend>
              <ul className="list-disc space-y-1 pl-5 text-[15px] text-black">
                {(paper.questions || []).map((q, i) => paper.talk.includes(q.id) && <li key={q.id}>Question {i + 1}</li>)}
              </ul>
              {paper.talkLink ? (
                <a href={paper.talkLink} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center gap-2 text-[15px] font-semibold text-[#245BFF] underline"><ExternalLink className="h-4 w-4" aria-hidden="true" />Open the video of the learner</a>
              ) : <p className="text-[15px] text-slate-700">No video yet. Call the learner for 5 minutes, or wait for the video.</p>}
              {([[true, 'Yes, it is the learner’s own work'], [false, 'No, the learner takes a new paper']] as const).map(([value, words]) => (
                <label key={words} className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px] text-black">
                  <input type="radio" name="final-talk" checked={talkOk === value} onChange={() => { setTalkOk(value); setIsDirty(true); }} className="h-5 w-5 shrink-0 accent-[#245BFF]" />
                  {words}
                </label>
              ))}
            </fieldset>

            <label className="block text-[15px] font-semibold text-black">
              Message for the learner {talkOk === false ? '*' : <span className="font-normal text-slate-600">(if you want)</span>}
              <textarea rows={3} maxLength={4000} value={comment} onChange={(e) => { setComment(e.target.value); setIsDirty(true); }} className={`${field} mt-1 font-normal`} />
            </label>
            <p role="status" className="flex items-baseline justify-between gap-3 rounded-[14px] bg-black px-4 py-3 text-[17px] font-bold text-white"><span>Total</span><span>{talkOk === false ? 'Does not count' : `${(paper.marksA ?? 0) + sum} of ${FINAL_MARKS}`}</span></p>
            {problem && <p role="alert" className={`${adminError} !text-[15px]`}>{problem}</p>}

            {paper.state === 'marked' && paper.canApprove && !isDirty ? (
              <div className="space-y-3 rounded-[14px] border border-[#C9D6FF] bg-[#F5F8FF] p-4">
                <p className="text-[15px] text-black">Marked by {paper.markedByName || 'an educator'}. Approve these marks, or change them above.</p>
                <input type="text" maxLength={1000} aria-label="Note for the educator" placeholder="Note for the educator, if you send it back" value={note} onChange={(e) => setNote(e.target.value)} className={`${field} min-h-[44px]`} />
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" disabled={busy} onClick={() => void run(() => finalsService.approve(paper.id, false, note), 'The paper is sent back to the educator.')} className={`${adminCancel} ${big}`}>Send back</button>
                  <button type="button" disabled={busy} onClick={() => void run(() => finalsService.approve(paper.id, true), 'The marks are approved, and the learner sees them.')} className={`${adminPrimary} ${big}`}>{busy ? 'One moment…' : 'Approve the marks'}</button>
                </div>
              </div>
            ) : ((paper.state !== 'approved' && paper.state !== 'void') || paper.canApprove) && (
              <div className="flex justify-end"><button type="button" disabled={busy} onClick={save} className={`${adminPrimary} ${big}`}>{busy ? 'Saving…' : isAdmin ? 'Save the marks' : 'Send for approval'}</button></div>
            )}
          </div>
        )}
      </AdminWindow>
      <ConfirmDialogModal isOpen={Boolean(leave)} variant="warning" serviceName="Sportech Education" title="Leave without saving?" message="The marks are not saved yet." confirmLabel="Leave without saving" cancelLabel="Keep marking" onClose={() => setLeave(null)} onConfirm={() => { const all = leave === 'window'; setLeave(null); show(null); if (all) onClose(); }} />
    </>
  );
};
