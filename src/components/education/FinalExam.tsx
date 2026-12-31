import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, CloudOff, Send } from 'lucide-react';
import { getReadableErrorMessage } from '../../firebase/errors';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { usePrintGuard } from '../../hooks/useContentDownloads';
import { clock, finalsService, isAnswered, type FinalAnswers, type FinalPaper } from '../../services/finalsService';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { ProjectTextView } from './ModuleProjectPanel';

const keep = (id: string) => `sportech-final-${id}`;
const kept = (id: string): FinalAnswers => {
  try {
    return JSON.parse(localStorage.getItem(keep(id)) || '{}') as FinalAnswers;
  } catch {
    return {};
  }
};

/** The paper itself: a clock, all the questions, and answers that are saved while the learner writes. */
export const FinalExam: React.FC<{ paper: FinalPaper; heading: string; onDone: () => void }> = ({ paper, heading, onDone }) => {
  const questions = paper.questions || [];
  const [answers, setAnswers] = useState<FinalAnswers>(() => ({ ...paper.answers, ...kept(paper.id) }));
  const [left, setLeft] = useState(paper.secondsLeft || 0);
  const [saved, setSaved] = useState<'yes' | 'no' | 'saving'>('yes');
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(answers);
  const dirty = useRef(false);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  const [end] = useState(() => performance.now() + (paper.secondsLeft || 0) * 1000);
  useDialogA11y(box, { active: !asking, onClose: () => {} });
  usePrintGuard(true);

  const save = useCallback(async () => {
    if (!dirty.current) return;
    dirty.current = false;
    setSaved('saving');
    try {
      await finalsService.save(paper.id, latest.current);
      setSaved(dirty.current ? 'no' : 'yes');
    } catch {
      dirty.current = true;
      setSaved('no');
    }
  }, [paper.id]);

  const handIn = useCallback(async () => {
    setSending(true);
    setProblem('');
    try {
      await finalsService.save(paper.id, latest.current, true);
      try {
        localStorage.removeItem(keep(paper.id));
      } catch {
        // Nothing was kept on this device.
      }
      done.current();
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'Your paper could not be sent. Check your internet and press the button again. Your answers are kept on this device.'));
      setSending(false);
    }
  }, [paper.id]);

  useEffect(() => {
    let isSent = false;
    const tick = window.setInterval(() => {
      const rest = (end - performance.now()) / 1000;
      setLeft(rest);
      if (rest <= 0 && !isSent) {
        isSent = true;
        void handIn();
      }
    }, 1000);
    const saver = window.setInterval(() => void save(), 8000);
    const leave = (e: BeforeUnloadEvent) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', leave);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(saver);
      window.removeEventListener('beforeunload', leave);
    };
  }, [end, handIn, save]);

  const set = (id: string, value: number | string) => {
    const next = { ...latest.current, [id]: value };
    latest.current = next;
    dirty.current = true;
    setAnswers(next);
    setSaved('no');
    try {
      localStorage.setItem(keep(paper.id), JSON.stringify(next));
    } catch {
      // The answers still go to the server every few seconds.
    }
  };

  const open = questions.map((q, i) => ({ q, n: i + 1 })).filter(({ q }) => !isAnswered(q, answers)).map(({ n }) => n);
  const minutes = Math.ceil(left / 60);
  const warn = [30, 15, 5, 1].find((m) => minutes === m);

  return (
    <div ref={box} role="dialog" aria-modal="true" aria-label={`Final assessment, ${heading}`} className="fixed inset-0 z-[80] flex flex-col bg-[#F7F7F3]">
      <header className="shrink-0 border-b border-[#E2E2DC] bg-white px-4 py-3">
        <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <h2 data-autofocus tabIndex={-1} className="text-[17px] font-extrabold text-black outline-none">Final assessment</h2>
            <p className="wrap-break-word text-[14px] text-[#5E6168]">{heading}</p>
          </div>
          <div className="flex items-center gap-4">
            <p className={`flex items-center gap-1.5 text-[19px] font-extrabold tabular-nums ${left < 900 ? 'text-[#B42318]' : 'text-black'}`} role="timer">
              <Clock className="h-5 w-5" aria-hidden="true" />
              <span className="sr-only">Time left </span>
              {clock(left)}
            </p>
            <p className="text-[14px] font-semibold text-[#3A3D44]">{questions.length - open.length} of {questions.length} answered</p>
          </div>
        </div>
        <p className="sr-only" aria-live="assertive">{warn ? `${warn} ${warn === 1 ? 'minute' : 'minutes'} left` : ''}</p>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5">
        <ol className="mx-auto max-w-[820px] space-y-4">
          {questions.map((q, i) => (
            <React.Fragment key={q.id}>
              {(i === 0 || questions[i - 1].section !== q.section) && (
                <li className="pt-2">
                  <h3 className="text-[22px] font-extrabold text-black">Section {q.section}</h3>
                  <p className="text-[15px] text-[#3A3D44]">{q.section === 'A' ? 'Choose one answer. Each question has 1 mark.' : 'Answer in your own words. Each question has 10 marks.'}</p>
                </li>
              )}
              <li className="space-y-3 rounded-[18px] border border-[#E2E2DC] bg-white p-4 sm:p-5">
                <div id={`final-${q.id}`} className="flex gap-3">
                  <strong className="shrink-0 text-[17px] text-black">{i + 1}.</strong>
                  <div className="min-w-0 flex-1"><ProjectTextView text={q.question} /></div>
                </div>
                {q.section === 'A' ? (
                  <div role="radiogroup" aria-labelledby={`final-${q.id}`} className="space-y-2">
                    {(q.options || []).map((o, n) => (
                      <label key={n} className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-[12px] border px-3 py-2 text-[16px] leading-snug text-black ${answers[q.id] === n ? 'border-[#245BFF] bg-[#EEF2FF]' : 'border-[#E2E2DC] bg-white hover:border-[#245BFF]'}`}>
                        <input type="radio" name={`final-${q.id}`} checked={answers[q.id] === n} onChange={() => set(q.id, n)} className="h-5 w-5 shrink-0 accent-[#245BFF]" />
                        <span className="min-w-0 wrap-break-word">{o}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <textarea aria-labelledby={`final-${q.id}`} rows={9} maxLength={8000} value={String(answers[q.id] ?? '')} onChange={(e) => set(q.id, e.target.value)} className="w-full rounded-[12px] border border-slate-400 bg-white px-3 py-2.5 text-[17px] leading-relaxed text-black focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20" />
                )}
              </li>
            </React.Fragment>
          ))}
        </ol>
      </div>

      <footer className="shrink-0 border-t border-[#E2E2DC] bg-white px-4 py-3">
        <div className="mx-auto flex max-w-[820px] flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[14px] text-[#3A3D44]" role="status">
            {saved === 'no' && <CloudOff className="h-4 w-4" aria-hidden="true" />}
            {saved === 'yes' ? 'All answers are saved' : saved === 'saving' ? 'Saving…' : 'Not saved yet'}
          </p>
          <button type="button" disabled={sending} onClick={() => setAsking(true)} className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-[12px] bg-[#245BFF] px-5 text-[16px] font-semibold text-white hover:bg-[#1A46D6] disabled:opacity-60">
            <Send className="h-4 w-4" aria-hidden="true" />
            {sending ? 'Sending…' : 'Hand in the paper'}
          </button>
          {problem && <p role="alert" className="w-full rounded-[12px] border border-red-200 bg-red-50 px-3 py-2 text-[15px] text-red-800">{problem}</p>}
        </div>
      </footer>
      <ConfirmDialogModal
        isOpen={asking}
        variant="primary"
        serviceName="Sportech Education"
        title="Hand in the paper?"
        message={open.length ? `You have not answered ${open.length === 1 ? 'question' : 'questions'} ${open.join(', ')}. After handing in, you cannot change anything.` : 'You answered every question. After handing in, you cannot change anything.'}
        confirmLabel="Hand in"
        cancelLabel="Go on writing"
        onClose={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          void handIn();
        }}
      />
    </div>
  );
};
