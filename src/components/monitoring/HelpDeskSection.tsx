import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { helpDeskService } from '../../services/helpDeskService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { serviceName, waited, type CaseFull, type CaseList, type CaseRow, type CaseShow, type ReadyAnswer } from '../../utils/helpDesk';
import { searchFields, smartFilter } from '../../utils/smartSearch';
import { CaseView } from './CaseView';
import { ReadyAnswers } from './ReadyAnswers';
import { Choice, field, Loading, panel, plainButton, Problem, quiet, when } from './monitoringUi';

const FIELDS = searchFields<CaseRow>([3, (c) => c.subject], [3, (c) => c.name, 'name'], [2, (c) => `number ${c.number} ${c.number}`], [2, (c) => `${serviceName(c.service)} ${c.handlerName || ''}`], [1, (c) => c.start]);
const EMPTY: Record<CaseShow, string> = { waiting: 'Nobody is waiting for an answer.', answered: 'No answered message yet.', closed: 'No closed message yet.' };

const Row: React.FC<{ item: CaseRow; open: boolean; waiting: boolean; onOpen: () => void }> = ({ item: c, open, waiting, onOpen }) => (
  <li>
    <button type="button" onClick={onOpen} aria-current={open ? 'true' : undefined} className={`w-full cursor-pointer border-l-4 px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#245BFF] ${open ? 'border-[#245BFF] bg-[#F1F4FF]' : 'border-transparent hover:bg-[#F7F8FA]'}`}>
      <span className="flex items-baseline justify-between gap-3 text-sm"><strong className="min-w-0 text-black wrap-break-word">{c.name}</strong><span className="shrink-0 text-[#4A4B50]">{serviceName(c.service)}</span></span>
      <span className="mt-0.5 block text-sm font-semibold text-black wrap-break-word">{c.subject}</span>
      <span className={`mt-0.5 block wrap-break-word ${quiet}`}>{c.start}</span>
      <span className="mt-1.5 flex flex-wrap gap-x-3 text-sm">
        {waiting ? <strong className={c.urgent || c.late ? 'text-red-700' : 'font-normal text-[#4A4B50]'}>{c.urgent ? 'Urgent, waiting' : c.late ? 'Late, waiting' : 'Waiting'} for {waited(c.waitingSince)}</strong> : <span className="text-[#4A4B50]">{when(c.lastAt)}</span>}
        {c.wroteBack && <span className="text-[#4A4B50]">Wrote back</span>}
        <span className={c.handlerName ? 'text-[#4A4B50]' : 'font-semibold text-black'}>{c.mine ? 'You handle it' : c.handlerName ? `With ${c.handlerName}` : 'Nobody has it yet'}</span>
      </span>
    </button>
  </li>
);

export const HelpDeskSection: React.FC<{ refreshKey: string; onChanged: () => void }> = ({ refreshKey, onChanged }) => {
  const [show, setShow] = useState<CaseShow>('waiting');
  const [list, setList] = useState<CaseList | null>(null);
  const [ready, setReady] = useState<ReadyAnswer[]>([]);
  const [open, setOpen] = useState<CaseFull | null>(null);
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState('');
  const [problem, setProblem] = useState('');
  const view = useRef<HTMLDivElement>(null);
  const load = useCallback(async () => {
    try {
      setList(await helpDeskService.list(show));
      setProblem('');
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The messages could not be loaded.'));
    }
  }, [show]);
  useEffect(() => { void load(); }, [load, refreshKey]);
  useEffect(() => { helpDeskService.ready().then(setReady).catch(() => {}); }, []);
  const openCase = async (id: string) => {
    try {
      setOpen(await helpDeskService.open(id));
      setProblem('');
      requestAnimationFrame(() => {
        if (window.matchMedia('(max-width: 1023px)').matches) window.scrollTo({ top: 0 });
        view.current?.querySelector<HTMLElement>('#mon-case')?.focus({ preventScroll: true });
      });
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'This message could not be opened.'));
      void load();
    }
  };
  const shown = useMemo(() => smartFilter(list?.cases || [], search, FIELDS), [list, search]);
  if (!list) return problem ? <Problem text={problem} onRetry={load} /> : <Loading what="the messages" />;
  if (editing) return <ReadyAnswers answers={ready} onChanged={setReady} onClose={() => setEditing(false)} />;
  const options = (['waiting', 'answered', 'closed'] as const).map((id) => ({ id, label: `${{ waiting: 'Waiting', answered: 'Answered', closed: 'Closed' }[id]} (${list.counts[id]})` }));
  return (
    <div className="space-y-5">
      {problem && <Problem text={problem} onRetry={load} />}
      <div className={`flex flex-wrap items-center justify-between gap-3 ${open ? 'max-lg:hidden' : ''}`}>
        <Choice label="Show" options={options} value={show} onChange={(id) => { setShow(id); setOpen(null); }} />
        <button type="button" onClick={() => setEditing(true)} className={plainButton}>Ready answers</button>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Messages" className={`${panel} !p-0 overflow-hidden ${open ? 'max-lg:hidden' : ''}`}>
          <div className="relative border-b border-[#E3E5EA] p-3">
            <Search className="pointer-events-none absolute left-6.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E6168]" aria-hidden="true" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search messages" aria-label="Search messages" className={`!pl-10 ${field}`} />
          </div>
          {shown.length === 0 ? <p className={`p-4 ${quiet}`}>{search ? 'No message matches these words.' : EMPTY[show]}</p> : (
            <ul className="divide-y divide-[#E3E5EA]">{shown.map((c) => <Row key={c.id} item={c} open={open?.id === c.id} waiting={show === 'waiting'} onOpen={() => openCase(c.id)} />)}</ul>
          )}
        </section>
        <div ref={view} className={open ? '' : 'max-lg:hidden'}>
          {open ? <CaseView key={open.id} item={open} team={list.team} ready={ready} onChanged={(next) => { setOpen(next); void load(); onChanged(); }} onReload={() => openCase(open.id)} onBack={() => setOpen(null)} /> : <p className={`${panel} ${quiet}`}>Choose a message to read it and to answer.</p>}
        </div>
      </div>
    </div>
  );
};
