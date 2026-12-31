import React, { useState } from 'react';
import { CheckCircle2, GraduationCap, Lock, Play } from 'lucide-react';
import { getReadableErrorMessage } from '../../firebase/errors';
import { FINAL_MARKS, FINAL_PAPER, GATE_OF, finalsService, type FinalPaper, type ModuleFinal } from '../../services/finalsService';
import { gradeLetter, PASS_MARK } from '../../utils/gradeScale';
import { safeFormatDate } from '../../utils/safeHelpers';

const LINES = { quiz: 'Quizzes', assignment: 'Assignments', exercise: 'Exercises' } as const;
const plain = 'inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-[#E2E2DC] bg-white px-4 text-[15px] font-semibold text-black hover:bg-[#F3F3EF] disabled:opacity-60';
const strong = 'inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-[12px] bg-[#245BFF] px-5 text-[16px] font-semibold text-white hover:bg-[#1A46D6] disabled:cursor-wait disabled:opacity-60';

/** "4 of the 16 marks you need": what a learner has, and where it comes from. */
const Gate: React.FC<{ final: ModuleFinal }> = ({ final: { result } }) => {
  const share = Math.min(100, (result.soFar / result.needed) * 100);
  return (
    <section className="space-y-3 rounded-[18px] border border-[#E2E2DC] bg-white p-4 sm:p-5">
      <h4 className="flex items-center gap-2 text-[17px] font-bold text-black">
        {result.isOpen ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" /> : <Lock className="h-5 w-5 shrink-0" aria-hidden="true" />}
        {result.isOpen ? `You have ${result.soFar} of the ${GATE_OF} marks before the final` : `You have ${result.soFar} of the ${result.needed} marks you need`}
      </h4>
      {!result.isOpen && (
        <div className="h-2.5 overflow-hidden rounded-full bg-[#E9E9E4]" role="progressbar" aria-valuemin={0} aria-valuemax={result.needed} aria-valuenow={result.soFar} aria-label="Marks you need">
          <div className="h-full rounded-full bg-[#245BFF]" style={{ width: `${share}%` }} />
        </div>
      )}
      <ul className="divide-y divide-[#E2E2DC] text-[15px] text-black">
        {(['quiz', 'assignment', 'exercise'] as const).map((k) => result.lines?.[k] && (
          <li key={k} className="flex items-baseline justify-between gap-4 py-2"><span>{LINES[k]}</span><strong>{result.lines[k]!.marks} of {result.lines[k]!.of}</strong></li>
        ))}
        <li className="flex items-baseline justify-between gap-4 py-2"><span>Module project</span><strong>{result.project ?? 0} of 20</strong></li>
      </ul>
      {!result.isOpen && <p className="text-[15px] leading-relaxed text-[#3A3D44]">Work that is not handed in or not marked yet counts as 0. Improve your quizzes, hand in your assignments and your project, and this opens by itself.</p>}
    </section>
  );
};

const PaperCard: React.FC<{ paper: FinalPaper; onSent: () => Promise<void> }> = ({ paper, onSent }) => {
  const [link, setLink] = useState(paper.talkLink || '');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^https:\/\/\S+$/.test(link.trim())) return setNote('Paste a link that begins with https://');
    setBusy(true);
    setNote('');
    try {
      await finalsService.sendTalk(paper.id, link.trim());
      await onSent();
      setNote('The link is sent.');
    } catch (err) {
      setNote(getReadableErrorMessage(err, 'The link could not be sent. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="space-y-3 rounded-[18px] border border-[#E2E2DC] bg-white p-4 sm:p-5">
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <strong className="text-[17px] text-black">Paper {paper.attempt}</strong>
        <span className="text-[14px] text-[#5E6168]">{safeFormatDate(paper.handedInAt || paper.startedAt, 'en-GB')}</span>
      </p>
      {paper.state === 'handed_in' && (
        <>
          <p className="text-[16px] font-semibold text-emerald-800">Handed in. Your educator marks it.</p>
          <div className="space-y-2 rounded-[14px] bg-[#F5F8FF] p-4 text-[15px] leading-relaxed text-black">
            <p className="font-bold">One more step: explain two of your answers</p>
            <p>Your educator may call you for 5 minutes, or you record a video of up to 5 minutes. Explain in your own words what you answered here:</p>
            <ol className="list-decimal space-y-1 pl-5">{(paper.talk || []).map((t) => <li key={t} className="whitespace-pre-line wrap-break-word">{t}</li>)}</ol>
            <form noValidate onSubmit={send} className="space-y-2 pt-1">
              <label className="block font-semibold">
                Link to your video <span className="font-normal text-[#5E6168]">(not needed when you have a call)</span>
                <input type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-400 bg-white px-3 text-[16px] font-normal focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20" />
              </label>
              <button type="submit" disabled={busy} className={plain}>{busy ? 'One moment…' : 'Send the link'}</button>
              {note && <p role="status">{note}</p>}
            </form>
          </div>
        </>
      )}
      {paper.state === 'approved' && (
        <>
          <p className="text-[18px] font-extrabold text-black">{paper.marks} of {FINAL_MARKS} marks</p>
          <ul className="divide-y divide-[#E2E2DC] text-[15px] text-black">
            <li className="flex items-baseline justify-between gap-4 py-2"><span>Section A, {FINAL_PAPER.a} short questions</span><strong className="shrink-0">{paper.marksA ?? 0} of 20</strong></li>
            {(paper.lines || []).map((l) => (
              <li key={l.question} className="py-2">
                <p className="flex items-baseline justify-between gap-4"><span className="min-w-0 whitespace-pre-line wrap-break-word">{l.question}</span><strong className="shrink-0">{l.marks ?? 0} of 10</strong></p>
                {l.comment && <p className="wrap-break-word text-[#3A3D44]">{l.comment}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
      {paper.state === 'void' && <p className="text-[16px] font-semibold text-black">This paper does not count.</p>}
      {paper.comment && <p className="whitespace-pre-line wrap-break-word text-[15px] leading-relaxed text-black"><strong>From your educator:</strong> {paper.comment}</p>}
    </li>
  );
};

/** The final assessment of a module, for the learner: what is needed, the rules, the start and the results. */
export const FinalPanel: React.FC<{
  heading: string;
  courseId: string;
  final: ModuleFinal;
  onOpen: (paper: FinalPaper) => void;
  onChanged: () => Promise<void>;
}> = ({ heading, courseId, final, onOpen, onChanged }) => {
  const [isReady, setIsReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const running = final.papers.find((p) => p.state === 'open');
  const { percent } = final.result;

  const start = async () => {
    setBusy(true);
    setProblem('');
    try {
      onOpen(await finalsService.start(courseId, final.moduleId));
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The paper could not be opened. Please try again.'));
      await onChanged().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[13px] font-semibold text-[#245BFF]">
          <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
          {FINAL_MARKS} of the 100 marks
        </span>
        <h3 className="text-[24px] font-extrabold leading-tight tracking-tight text-black sm:text-[30px]">Final assessment</h3>
        <p className="max-w-[70ch] text-[15px] leading-relaxed text-[#5E6168]">{heading}. One paper about the whole module.</p>
      </div>

      {typeof percent === 'number' && (
        <p className={`rounded-[18px] border p-4 text-[18px] font-extrabold ${percent >= PASS_MARK ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-[#E2E2DC] bg-white text-black'}`}>
          Your result for this module: {percent}%, {percent >= PASS_MARK ? `grade ${gradeLetter(percent)}. You passed.` : 'not passed yet. You can take a new paper.'}
        </p>
      )}

      <Gate final={final} />

      {running ? (
        <div className="space-y-3 rounded-[18px] border border-[#245BFF] bg-white p-4 sm:p-5">
          <p className="text-[17px] font-bold text-black">Your paper is open and the time is running.</p>
          <button type="button" disabled={busy} onClick={() => void start()} className={strong}><Play className="h-4 w-4" aria-hidden="true" />{busy ? 'One moment…' : 'Go on with the paper'}</button>
        </div>
      ) : final.block ? (
        final.result.isOpen && <p role="status" className="rounded-[14px] border border-[#E2E2DC] bg-[#F7F7F3] p-4 text-[15px] text-black">{final.block}</p>
      ) : (
        <div className="space-y-3 rounded-[18px] border border-[#245BFF] bg-white p-4 sm:p-5">
          <h4 className="text-[17px] font-bold text-black">Before you start</h4>
          <ul className="list-disc space-y-1.5 pl-5 text-[16px] leading-relaxed text-black">
            <li>You have 2 hours. The clock does not stop when you close the page.</li>
            <li>Section A has {FINAL_PAPER.a} short questions, 1 mark each. Section B has {FINAL_PAPER.b} longer questions, 10 marks each.</li>
            <li>Your answers are saved while you write. When the time is over, the paper is handed in by itself.</li>
            <li>Work alone and without help. Afterwards you explain two of your answers in a call or video.</li>
            <li>If you take another paper later, its questions are different, and your better result counts.</li>
          </ul>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[16px] font-semibold text-black">
            <input type="checkbox" checked={isReady} onChange={(e) => setIsReady(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#245BFF]" />
            I have 2 hours now, and I will work alone
          </label>
          <button type="button" disabled={!isReady || busy} onClick={() => void start()} className={`${strong} disabled:cursor-not-allowed`}><Play className="h-4 w-4" aria-hidden="true" />{busy ? 'One moment…' : 'Start the final assessment'}</button>
        </div>
      )}
      {problem && <p role="alert" className="rounded-[14px] border border-red-200 bg-red-50 p-4 text-[15px] text-red-800">{problem}</p>}

      {final.papers.some((p) => p.state !== 'open') && (
        <section className="space-y-3">
          <h4 className="text-[18px] font-bold text-black">Your papers</h4>
          <ul className="space-y-3">{final.papers.filter((p) => p.state !== 'open').map((p) => <PaperCard key={p.id} paper={p} onSent={onChanged} />)}</ul>
        </section>
      )}
    </div>
  );
};
