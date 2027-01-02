import React, { useState } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { helpDeskService } from '../../services/helpDeskService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { addReadyAnswer, isWaiting, serviceName, waited, type CaseAction, type CaseEntry, type CaseFull, type CaseList, type ReadyAnswer } from '../../utils/helpDesk';
import { field, mainButton, panel, plainButton, quiet, when } from './monitoringUi';

const MAIL = { waiting: 'The email goes out in a few minutes', sent: 'Email sent', failed: 'The email did not go out' } as const;

const Entry: React.FC<{ entry: CaseEntry; person: string }> = ({ entry: e, person }) => {
  if (e.kind === 'event') return <li className={`text-center ${quiet}`}>{e.body}{e.by ? ` (${e.by})` : ''}, {when(e.at)}</li>;
  const look = { person: 'mr-6 bg-[#F4F5F7] sm:mr-16', answer: 'ml-6 bg-[#E9EFFF] sm:ml-16', note: 'ml-6 border border-amber-300 bg-amber-50 sm:ml-16' }[e.kind];
  return (
    <li className={`rounded-2xl p-4 ${look}`}>
      <p className="flex flex-wrap items-center gap-x-2 text-sm"><strong className="text-black">{e.kind === 'person' ? person : e.by}</strong>{e.kind === 'note' && <span className="inline-flex items-center gap-1 font-semibold text-amber-900"><Lock className="h-3.5 w-3.5" aria-hidden="true" />Private note</span>}<span className="text-[#4A4B50]">{when(e.at)}</span></p>
      <p className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-black wrap-break-word">{e.body}</p>
      {e.kind === 'answer' && e.email && <p className={`mt-2 text-sm ${e.email === 'failed' ? 'font-semibold text-red-700' : 'text-[#4A4B50]'}`}>{MAIL[e.email]}</p>}
    </li>
  );
};

/** One conversation: who wrote, what was said, and everything the team can do with it. */
export const CaseView: React.FC<{ item: CaseFull; team: CaseList['team']; ready: ReadyAnswer[]; onChanged: (c: CaseFull) => void; onReload: () => Promise<void>; onBack: () => void }> = ({ item: c, team, ready, onChanged, onReload, onBack }) => {
  const [mode, setMode] = useState<'answer' | 'note'>('answer');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const run = async (work: () => Promise<CaseFull>, done?: () => void) => {
    setBusy(true);
    setProblem('');
    try {
      onChanged(await work());
      done?.();
    } catch (err) {
      const message = getReadableErrorMessage(err, 'This could not be saved. Please try again.');
      setProblem(message);
      // A colleague was faster: show what is new, and keep what was typed.
      if (/read it again/.test(message)) await onReload();
    } finally {
      setBusy(false);
    }
  };
  const act = (action: CaseAction, to?: string) => run(() => helpDeskService.act(c.id, action, to));
  const send = (close: boolean) => run(() => (mode === 'note' ? helpDeskService.note(c.id, text) : helpDeskService.answer(c.id, text, c.lastAt, close)), () => setText(''));
  const waiting = isWaiting(c);
  return (
    <article aria-labelledby="mon-case" className={`${panel} space-y-5`}>
      <div>
        <button type="button" onClick={onBack} className="mb-2 inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-semibold text-[#1A46D6] lg:hidden"><ArrowLeft className="h-4 w-4" aria-hidden="true" />All messages</button>
        <h2 id="mon-case" tabIndex={-1} className="text-xl font-bold text-black outline-none wrap-break-word">{c.subject}</h2>
        <p className={`mt-1 ${quiet}`}>Number {c.number}, {serviceName(c.service)}. {waiting ? <strong className={c.urgent || c.late ? 'text-red-700' : 'text-black'}>{c.urgent ? 'Urgent: waiting' : c.late ? 'Late: waiting' : 'Waiting'} for {waited(c.waitingSince)}</strong> : c.status === 'responded' ? 'Answered' : 'Closed'}</p>
      </div>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        <div><dt className={quiet}>From</dt><dd className="text-sm font-semibold text-black wrap-break-word">{c.name}{c.child && <span className="block font-normal text-[#4A4B50]">The name and address of a child are hidden. Your answer still arrives.</span>}</dd></div>
        {c.email && <div><dt className={quiet}>Email</dt><dd className="text-sm font-semibold text-black wrap-anywhere">{c.email}</dd></div>}
        {c.phone && <div><dt className={quiet}>Phone</dt><dd className="text-sm font-semibold text-black">{c.phone}</dd></div>}
        {c.others > 0 && <div><dt className={quiet}>Other messages</dt><dd className="text-sm font-semibold text-black">{c.others === 1 ? 'Wrote once more' : `Wrote ${c.others} more times`}</dd></div>}
      </dl>
      <div className="flex flex-wrap items-end gap-2 border-y border-[#E3E5EA] py-4">
        <label className="min-w-0 flex-1 basis-56 text-sm font-semibold text-black">Handled by
          <select value={c.handler || ''} disabled={busy} onChange={(e) => e.target.value && act('give', e.target.value)} className={`mt-1.5 cursor-pointer ${field}`}>
            {!c.handler && <option value="">Nobody yet</option>}
            {c.handler && !team.some((t) => t.uid === c.handler) && <option value={c.handler}>{c.handlerName} (left the team)</option>}
            {team.map((t) => <option key={t.uid} value={t.uid}>{t.name}</option>)}
          </select>
        </label>
        {!c.mine && <button type="button" disabled={busy} onClick={() => act('take')} className={plainButton}>I take it</button>}
        <button type="button" disabled={busy} onClick={() => act(c.urgent ? 'normal' : 'urgent')} className={plainButton}>{c.urgent ? 'Not urgent' : 'Mark as urgent'}</button>
        {waiting ? <button type="button" disabled={busy} onClick={() => act('close')} className={plainButton}>{c.firstAnswerAt ? 'Close' : 'Close without answer'}</button> : <button type="button" disabled={busy} onClick={() => act('open')} className={plainButton}>Open again</button>}
        {c.status === 'responded' && <button type="button" disabled={busy} onClick={() => act('close')} className={plainButton}>Close</button>}
      </div>
      <ol className="space-y-3">
        <Entry person={c.name} entry={{ id: 'first', kind: 'person', body: c.message, by: null, at: c.sentAt, email: null }} />
        {c.entries.map((e) => <Entry key={e.id} person={c.name} entry={e} />)}
      </ol>
      <form onSubmit={(e) => { e.preventDefault(); void send(false); }} className="space-y-3 border-t border-[#E3E5EA] pt-5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1" role="radiogroup" aria-label="What do you write">
          {([['answer', 'Answer to the person'], ['note', 'Private note for the team']] as const).map(([id, label]) => <label key={id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-black"><input type="radio" name="mon-mode" checked={mode === id} onChange={() => setMode(id)} className="h-5 w-5 accent-[#245BFF]" />{label}</label>)}
        </div>
        {mode === 'answer' && !c.canEmail ? <p className={quiet}>This person left no working email address, so an answer cannot be sent{c.phone ? '. You can phone them' : ''}.</p> : (
          <>
            {mode === 'answer' && ready.length > 0 && (
              <label className="block text-sm font-semibold text-black">Start from a ready answer
                <select value="" onChange={(e) => { const a = ready.find((r) => r.id === e.target.value); if (a) setText((t) => addReadyAnswer(t, a.body).slice(0, 4000)); }} className={`mt-1.5 cursor-pointer ${field}`}><option value="">Choose one</option>{ready.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select>
              </label>
            )}
            <label className="block text-sm font-semibold text-black">{mode === 'answer' ? 'Your answer' : 'Your note'}
              <textarea rows={6} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} className={`mt-1.5 leading-relaxed ${field} ${mode === 'note' ? '!bg-amber-50' : ''}`} />
            </label>
            <p className={quiet}>{mode === 'answer' ? 'It goes out by email from Sportech Innovations, with a greeting and a button to write back. Never ask for a password or a PIN.' : 'Only the team sees it. It is never sent.'}</p>
            {problem && <p role="alert" className="text-sm font-semibold text-red-700">{problem}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={busy || text.trim().length < 2} className={mainButton}>{busy ? 'One moment…' : mode === 'answer' ? 'Send answer' : 'Save note'}</button>
              {mode === 'answer' && <button type="button" disabled={busy || text.trim().length < 2} onClick={() => send(true)} className={plainButton}>Send and close</button>}
            </div>
          </>
        )}
      </form>
    </article>
  );
};
