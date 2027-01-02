import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertOctagon, AlertTriangle, ChevronDown, Info, Search } from 'lucide-react';
import { monitoringService } from '../../services/monitoringService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { searchFields, smartFilter } from '../../utils/smartSearch';
import { sectionName, type ErrorState, type MonitorError } from '../../utils/monitoring';
import { Choice, Loading, mainButton, panel, panelTitle, plainButton, Problem, quiet, when } from './monitoringUi';

const SHOW = [{ id: 'open', label: 'To fix' }, { id: 'done', label: 'Fixed' }, { id: 'all', label: 'All' }] as const;
const FIELDS = searchFields<MonitorError>([3, (e) => e.title], [1, (e) => [e.seen, e.place, e.code, e.email, e.note, e.details].filter(Boolean).join(' ')]);
const SEVERITY = {
  error: { word: 'Serious', icon: AlertOctagon, look: 'text-red-700' },
  warning: { word: 'Small', icon: AlertTriangle, look: 'text-amber-800' },
  info: { word: 'Note', icon: Info, look: 'text-[#4A4B50]' },
} as const;
const STATE: Record<ErrorState, string> = { open: 'New', in_progress: 'Being fixed', done: 'Fixed' };
const WHO = { visitor: 'A visitor who was not signed in', child: 'A child (name hidden)', person: 'A signed-in person' } as const;

const ErrorRow: React.FC<{ error: MonitorError; onChanged: (e: MonitorError) => void }> = ({ error: e, onChanged }) => {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(e.note || '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const { word, icon: Icon, look } = SEVERITY[e.severity];
  const save = async (status: ErrorState) => {
    setBusy(true);
    setProblem('');
    try {
      onChanged(await monitoringService.setError(e.id, status, note));
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'This could not be saved. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const facts: [string, string][] = [
    ['Who met it', e.email || WHO[e.who]],
    ['Where', [e.section && sectionName(e.section), e.place].filter(Boolean).join(', ') || 'Not known'],
    ['First time', when(e.at)],
    ['Last time', when(e.last)],
    ...(e.screen ? [['Screen size', e.screen] as [string, string]] : []),
    ...(e.fixedAt ? [['Fixed', `${when(e.fixedAt)}${e.fixedBy ? ` by ${e.fixedBy}` : ''}`] as [string, string]] : []),
  ];
  return (
    <li className="border-t border-[#E3E5EA] first:border-t-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-1.5 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-[#245BFF]">
        <span className={`inline-flex w-24 shrink-0 items-center gap-1.5 text-sm font-bold ${look}`}><Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{word}</span>
        <span className="min-w-0 flex-1 basis-56"><span className="block text-sm font-semibold text-black wrap-break-word">{e.title}</span><span className={quiet}>{STATE[e.status]}, {e.times === 1 ? 'once' : `${e.times} times`}, last on {when(e.last)}</span></span>
        <ChevronDown className={`h-5 w-5 shrink-0 text-[#4A4B50] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="space-y-4 pb-5 sm:pl-28">
          <p className="text-sm text-black"><strong>What the person saw:</strong> {e.seen}</p>
          <p className="text-sm text-black"><strong>What may fix it:</strong> {e.fix}</p>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">{facts.map(([name, text]) => <div key={name}><dt className={quiet}>{name}</dt><dd className="text-sm font-semibold text-black wrap-break-word">{text}</dd></div>)}</dl>
          <details><summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold text-[#1A46D6]">Technical details</summary><pre className="max-h-64 overflow-auto rounded-xl bg-[#F4F5F7] p-3 text-xs whitespace-pre-wrap wrap-break-word text-black">{[e.code && `Code: ${e.code}`, e.details].filter(Boolean).join('\n')}</pre></details>
          <label className="block text-sm font-semibold text-black">Note for the team
            <textarea value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={1000} rows={2} className="mt-1.5 block w-full rounded-xl border border-[#CDD2DC] bg-white p-3 text-base font-normal text-black focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 sm:text-sm" />
          </label>
          {problem && <p role="alert" className="text-sm font-semibold text-red-700">{problem}</p>}
          <div className="flex flex-wrap gap-2">
            {e.status !== 'done' && <button type="button" disabled={busy} onClick={() => save('done')} className={mainButton}>Mark as fixed</button>}
            {e.status === 'open' && <button type="button" disabled={busy} onClick={() => save('in_progress')} className={plainButton}>I am working on it</button>}
            {e.status === 'done' && <button type="button" disabled={busy} onClick={() => save('open')} className={plainButton}>Open it again</button>}
            {note.trim() !== (e.note || '') && <button type="button" disabled={busy} onClick={() => save(e.status)} className={plainButton}>Save the note only</button>}
          </div>
        </div>
      )}
    </li>
  );
};

export const ErrorsSection: React.FC<{ refreshKey: number; onChanged: () => void }> = ({ refreshKey, onChanged }) => {
  const [errors, setErrors] = useState<MonitorError[] | null>(null);
  const [problem, setProblem] = useState('');
  const [show, setShow] = useState<(typeof SHOW)[number]['id']>('open');
  const [search, setSearch] = useState('');
  const load = useCallback(async () => {
    try {
      setErrors(await monitoringService.errors());
      setProblem('');
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The errors could not be loaded.'));
    }
  }, []);
  useEffect(() => { void load(); }, [load, refreshKey]);
  const shown = useMemo(() => smartFilter(errors || [], search, FIELDS).filter((e) => show === 'all' || (show === 'done') === (e.status === 'done')), [errors, search, show]);
  if (problem && !errors) return <Problem text={problem} onRetry={load} />;
  if (!errors) return <Loading what="the errors" />;
  return (
    <section aria-labelledby="mon-errors" className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="mon-errors" className={panelTitle}>Errors people met</h2>
        <Choice label="Show" options={SHOW} value={show} onChange={setShow} />
      </div>
      <div className="relative mt-4">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6168]" aria-hidden="true" />
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search errors" aria-label="Search errors" className="min-h-11 w-full rounded-xl border border-[#CDD2DC] bg-white pl-10 pr-3 text-base text-black placeholder-[#5E6168] focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 sm:text-sm" />
      </div>
      {problem && <div className="mt-4"><Problem text={problem} onRetry={load} /></div>}
      {shown.length === 0 ? <p className={`mt-5 ${quiet}`}>{search ? 'No error matches these words.' : show === 'open' ? 'No error is waiting to be fixed.' : 'Nothing here yet.'}</p> : (
        <ul className="mt-3">{shown.map((e) => <ErrorRow key={e.id} error={e} onChanged={(next) => { setErrors((list) => (list || []).map((x) => (x.id === next.id ? next : x))); onChanged(); }} />)}</ul>
      )}
    </section>
  );
};
