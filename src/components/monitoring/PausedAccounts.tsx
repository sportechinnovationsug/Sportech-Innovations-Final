import React, { useCallback, useEffect, useState } from 'react';
import { PauseCircle } from 'lucide-react';
import { securityService } from '../../services/securityService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { cardName, KIND_NAMES, type AccountCard } from '../../utils/security';
import { field, Loading, mainButton, panel, panelTitle, plainButton, Problem, quiet, when } from './monitoringUi';

/** One account with the button to pause it or to open it again. A reason is always needed. */
export const AccountPause: React.FC<{ account: AccountCard; onChanged: (account: AccountCard) => void }> = ({ account: a, onChanged }) => {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      const next = await (a.paused ? securityService.open(a.uid, reason) : securityService.pause(a.uid, reason));
      setAsking(false);
      setReason('');
      onChanged(next);
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'This could not be saved. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const least = a.paused ? 5 : 10;
  return (
    <div className="rounded-xl bg-[#F4F5F7] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-sm font-bold text-black wrap-break-word">{cardName(a)}</p>
          <p className={`${quiet} wrap-break-word`}>{[KIND_NAMES[a.kind], a.name && a.email].filter(Boolean).join(', ')}{a.earlier > 0 ? `. Paused ${a.earlier === 1 ? 'once' : `${a.earlier} times`} before` : ''}</p>
          {a.paused && <p className="mt-2 flex items-start gap-1.5 text-sm text-black"><PauseCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" /><span>{a.pause ? <><strong>Paused by {a.pause.by}</strong>, {when(a.pause.at)}{a.pause.reason ? `: ${a.pause.reason}` : ''}</> : <strong>Paused on another admin page</strong>}</span></p>}
        </div>
        {!a.whyNot && !asking && <button type="button" onClick={() => setAsking(true)} className={plainButton}>{a.paused ? 'Open the account again' : 'Pause this account'}</button>}
      </div>
      {a.whyNot && <p className={`mt-2 ${quiet}`}>{a.whyNot}</p>}
      {asking && (
        <form onSubmit={save} className="mt-3 space-y-3 border-t border-[#DADDE3] pt-3">
          <p className="text-sm leading-relaxed text-black">{a.paused ? 'The person can sign in again and gets an email.' : `The person is signed out on every device and cannot sign in until the account is opened again. ${a.kind === 'admin' ? 'All admin rights stop at once. ' : ''}Nothing is deleted. The person gets an email without the reason.`}</p>
          <label className="block text-sm font-semibold text-black">{a.paused ? 'Why does it open again?' : 'Why do you pause it?'}<textarea required minLength={least} maxLength={1000} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} className={`mt-1.5 ${field}`} /></label>
          <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy || reason.trim().length < least} className={mainButton}>{a.paused ? 'Open the account' : 'Pause the account'}</button><button type="button" onClick={() => setAsking(false)} className={plainButton}>Cancel</button></div>
          {problem && <p role="alert" className="text-sm font-semibold text-red-700">{problem}</p>}
        </form>
      )}
    </div>
  );
};

export const PausedAccounts: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [list, setList] = useState<AccountCard[] | null>(null);
  const [email, setEmail] = useState('');
  const [found, setFound] = useState<AccountCard | 'none' | null>(null);
  const [problem, setProblem] = useState('');
  const [findProblem, setFindProblem] = useState('');
  const load = useCallback(() => {
    securityService.paused().then((l) => { setList(l); setProblem(''); }).catch((err) => setProblem(getReadableErrorMessage(err, 'The paused accounts could not be loaded.')));
  }, []);
  useEffect(load, [load, refreshKey]);
  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    setFindProblem('');
    try {
      setFound((await securityService.find(email)) || 'none');
    } catch (err) {
      setFindProblem(getReadableErrorMessage(err, 'The search did not work. Please try again.'));
    }
  };
  return (
    <div className="space-y-5">
      <section aria-labelledby="mon-find" className={panel}>
        <h2 id="mon-find" className={panelTitle}>Find an account</h2>
        <form onSubmit={find} className="mt-3 flex flex-wrap items-end gap-2">
          <label className="min-w-0 flex-1 basis-60 text-sm font-semibold text-black">The whole email address<input type="email" required value={email} onChange={(e) => { setEmail(e.target.value); setFound(null); }} className={`mt-1.5 ${field}`} /></label>
          <button type="submit" className={mainButton}>Find</button>
        </form>
        {findProblem && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{findProblem}</p>}
        {found === 'none' && <p role="status" className={`mt-3 ${quiet}`}>There is no account with this email address.</p>}
        {found && found !== 'none' && <div className="mt-4"><AccountPause key={`${found.uid}-${found.paused}`} account={found} onChanged={(a) => { setFound(a); load(); }} /></div>}
      </section>
      {problem && <Problem text={problem} onRetry={load} />}
      {!list ? !problem && <Loading what="paused accounts" /> : (
        <section aria-labelledby="mon-paused" className={panel}>
          <h2 id="mon-paused" className={panelTitle}>Paused now</h2>
          {list.length ? <ul className="mt-3 space-y-3">{list.map((a) => <li key={`${a.uid}-${a.paused}`}><AccountPause account={a} onChanged={load} /></li>)}</ul> : <p className={`mt-2 ${quiet}`}>No account is paused.</p>}
        </section>
      )}
    </div>
  );
};
