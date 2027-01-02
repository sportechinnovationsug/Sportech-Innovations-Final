import React, { useCallback, useEffect, useState } from 'react';
import { AlertOctagon, CheckCircle2, Hourglass } from 'lucide-react';
import { securityService } from '../../services/securityService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { cardName, countryName, securityText, type SecurityEvent } from '../../utils/security';
import { AccountPause, PausedAccounts } from './PausedAccounts';
import { AdminRecordList } from './AdminRecordList';
import { Choice, field, Loading, mainButton, panel, panelTitle, plainButton, Problem, quiet, when } from './monitoringUi';

const PARTS = [{ id: 'events', label: 'Events' }, { id: 'record', label: 'Admin record' }, { id: 'paused', label: 'Paused accounts' }] as const;
type Part = (typeof PARTS)[number]['id'];

const EventRow: React.FC<{ event: SecurityEvent; onSaved: (list: SecurityEvent[]) => void; onReload: () => void }> = ({ event: e, onSaved, onReload }) => {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const text = securityText({ ...e, who: e.person ? cardName(e.person) : null }) || { title: e.kind, advice: '', urgent: false };
  const Icon = e.doneAt ? CheckCircle2 : text.urgent ? AlertOctagon : Hourglass;
  const save = async (open: boolean) => {
    setBusy(true);
    setProblem('');
    try {
      onSaved(await securityService.done(e.id, open ? e.note || '' : note, open));
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'This could not be saved. Please try again.'));
      setBusy(false);
    }
  };
  return (
    <li className="py-5 first:pt-4 last:pb-0">
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        <span className={`inline-flex w-24 shrink-0 items-center gap-1.5 self-start text-sm font-bold leading-6 ${e.doneAt ? 'text-emerald-700' : text.urgent ? 'text-red-700' : 'text-[#4A4B50]'}`}><Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{e.doneAt ? 'Done' : text.urgent ? 'Look now' : 'Look'}</span>
        <div className="min-w-0 flex-1 basis-64 space-y-3">
          <div>
            <h3 className="text-base font-bold leading-snug text-black wrap-break-word">{text.title}</h3>
            <p className={`mt-0.5 ${quiet}`}>{e.times > 1 ? `${e.times} times, last on ` : ''}{when(e.last)}{e.country && e.kind !== 'new_country' ? `, from ${countryName(e.country)}` : ''}</p>
          </div>
          {e.doneAt ? (
            <>
              <p className="text-sm text-black"><strong>{e.doneBy}:</strong> {e.note}</p>
              <button type="button" disabled={busy} onClick={() => save(true)} className={plainButton}>Open again</button>
            </>
          ) : (
            <>
              <p className="max-w-[68ch] text-sm leading-relaxed text-black">{text.advice}</p>
              {e.person && e.person.kind !== 'owner' && <AccountPause account={e.kind === 'wrong_password' && !e.person.whyNot && !e.person.paused ? { ...e.person, whyNot: 'If you must pause it anyway, use Paused accounts above.' } : e.person} onChanged={onReload} />}
              <form onSubmit={(ev) => { ev.preventDefault(); void save(false); }} className="space-y-2">
                <label className="block text-sm font-semibold text-black">What did you find?<textarea required minLength={3} maxLength={1000} rows={2} value={note} onChange={(ev) => setNote(ev.target.value)} className={`mt-1.5 ${field}`} /></label>
                <button type="submit" disabled={busy || note.trim().length < 3} className={mainButton}>Mark as done</button>
              </form>
            </>
          )}
          {problem && <p role="alert" className="text-sm font-semibold text-red-700">{problem}</p>}
        </div>
      </div>
    </li>
  );
};

/** What may be an attack, what admins changed, and which accounts are paused. */
export const SecuritySection: React.FC<{ refreshKey: number; onChanged: () => void }> = ({ refreshKey, onChanged }) => {
  const [part, setPart] = useState<Part>('events');
  const [events, setEvents] = useState<SecurityEvent[] | null>(null);
  const [problem, setProblem] = useState('');
  const load = useCallback(() => {
    securityService.events().then((l) => { setEvents(l); setProblem(''); }).catch((err) => setProblem(getReadableErrorMessage(err, 'The security events could not be loaded.')));
  }, []);
  useEffect(load, [load, refreshKey]);
  const open = events?.filter((e) => !e.doneAt) || [];
  const done = events?.filter((e) => e.doneAt) || [];
  const saved = (list: SecurityEvent[]) => { setEvents(list); onChanged(); };
  return (
    <div className="space-y-5">
      <Choice label="Part of security" options={PARTS} value={part} onChange={setPart} />
      {part === 'record' && <AdminRecordList refreshKey={refreshKey} />}
      {part === 'paused' && <PausedAccounts refreshKey={refreshKey} />}
      {part === 'events' && (
        <>
          {problem && <Problem text={problem} onRetry={load} />}
          {!events ? !problem && <Loading what="security events" /> : (
            <>
              <section aria-labelledby="mon-sec-open" className={panel}>
                <h2 id="mon-sec-open" className={panelTitle}>To look at</h2>
                {open.length ? <ul className="divide-y divide-[#E3E5EA]">{open.map((e) => <EventRow key={e.id} event={e} onSaved={saved} onReload={load} />)}</ul> : <p className={`mt-2 max-w-[68ch] ${quiet}`}>Nothing to look at. Here you see many wrong passwords for one account, staff who sign in from a new country, new admin rights and very many changes at once.</p>}
              </section>
              {done.length > 0 && <section aria-labelledby="mon-sec-done" className={panel}><h2 id="mon-sec-done" className={panelTitle}>Done</h2><ul className="divide-y divide-[#E3E5EA]">{done.map((e) => <EventRow key={e.id} event={e} onSaved={saved} onReload={load} />)}</ul></section>}
            </>
          )}
        </>
      )}
    </div>
  );
};
