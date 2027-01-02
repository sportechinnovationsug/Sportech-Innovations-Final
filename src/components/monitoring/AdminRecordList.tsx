import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { securityService } from '../../services/securityService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { searchFields, smartFilter } from '../../utils/smartSearch';
import { AREAS, changeLines, recordLine, type AdminRecord, type RecordArea } from '../../utils/security';
import { field, Loading, panel, panelTitle, plainButton, Problem, quiet, when } from './monitoringUi';

const PAGE = 100;
const SEARCH = searchFields<AdminRecord>([3, (r) => r.actor], [3, (r) => r.title], [2, (r) => r.person || ''], [1, recordLine]);

/** Who changed what. Lines cannot be changed or deleted; after one year they go by themselves. */
export const AdminRecordList: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [area, setArea] = useState<RecordArea | ''>('');
  const [list, setList] = useState<AdminRecord[] | null>(null);
  const [more, setMore] = useState(false);
  const [query, setQuery] = useState('');
  const [problem, setProblem] = useState('');
  const load = useCallback(async (before: number | null) => {
    try {
      const next = await securityService.record(area || null, before);
      setList((old) => (before ? [...(old || []), ...next] : next));
      setMore(next.length === PAGE);
      setProblem('');
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The admin record could not be loaded.'));
    }
  }, [area]);
  useEffect(() => { void load(null); }, [load, refreshKey]);
  const shown = useMemo(() => smartFilter(list || [], query, SEARCH), [list, query]);
  return (
    <section aria-labelledby="mon-record" className={panel}>
      <h2 id="mon-record" className={panelTitle}>Admin record</h2>
      <p className={`mt-1 max-w-[68ch] ${quiet}`}>Everything admins and educators change in prices, rights, marks, payments and accounts. Nobody can change or delete a line, and each one is kept for a year.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="relative block text-sm font-semibold text-black">Search<Search className="pointer-events-none absolute bottom-3.5 left-3 h-4 w-4 text-[#5E6168]" aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, course, product" className={`mt-1.5 !pl-9 ${field}`} /></label>
        <label className="block text-sm font-semibold text-black">Show<select value={area} onChange={(e) => { setList(null); setArea(e.target.value as RecordArea | ''); }} className={`mt-1.5 ${field}`}><option value="">Everything</option>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
      </div>
      {problem && <div className="mt-4"><Problem text={problem} onRetry={() => load(null)} /></div>}
      {!list ? !problem && <div className="mt-4"><Loading what="the record" /></div> : (
        <>
          <ol className="mt-3 divide-y divide-[#E3E5EA]">
            {shown.map((r) => (
              <li key={r.id} className="flex flex-wrap gap-x-6 gap-y-1 py-4">
                <p className={`w-40 shrink-0 ${quiet}`}>{when(r.at)}</p>
                <div className="min-w-0 flex-1 basis-64">
                  <p className="text-sm leading-relaxed text-black wrap-break-word"><strong>{r.actor}</strong> {recordLine(r)}</p>
                  {r.hidden ? <p className={quiet}>Only the super admin sees marks.</p> : r.source !== 'profiles' && (
                    <ul className="mt-1 space-y-0.5">{changeLines(r).map((c) => <li key={c.name} className="text-sm text-[#3A3B40] wrap-break-word">{c.name}: {c.from !== null && c.to !== null ? <>from {c.from} to <strong className="text-black">{c.to}</strong></> : <strong className="text-black">{c.to ?? c.from}</strong>}</li>)}</ul>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {shown.length === 0 && <p className={`mt-4 ${quiet}`}>{list.length ? 'Nothing fits your search.' : 'No change was recorded here yet.'}</p>}
          {more && <button type="button" onClick={() => load(list[list.length - 1].id)} className={`mt-3 ${plainButton}`}>Show older changes</button>}
        </>
      )}
    </section>
  );
};
