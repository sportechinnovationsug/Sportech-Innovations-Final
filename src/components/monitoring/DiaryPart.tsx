import React, { useCallback, useEffect, useState } from 'react';
import { AlertOctagon, CheckCircle2, PencilLine } from 'lucide-react';
import { reportsService } from '../../services/reportsService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dayName, DIARY_WORDS, difference, groupsFor, reportValue, type DiaryCompare, type DiaryDraft, type DiaryEntry, type DiaryList } from '../../utils/reports';
import { Choice, field, Loading, mainButton, panel, panelTitle, plainButton, Problem, quiet } from './monitoringUi';

const TEXTS = ['what', 'cause', 'fix', 'prevent'] as const;
const label = 'block text-sm font-semibold text-black';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala' }).format(new Date());
const blank = (): DiaryDraft => ({ kind: 'incident', title: '', day: today(), what: '', cause: '', fix: '', prevent: '', solvedOn: null, leak: false, officeOn: null });
const Law: React.FC = () => <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-relaxed text-red-900"><strong>Act now.</strong> Tell the super admin. The law of Uganda asks Sportech to tell the Personal Data Protection Office immediately.</p>;

const DiaryForm: React.FC<{ entry: DiaryEntry | null; onSaved: (list: DiaryList) => void; onCancel: () => void }> = ({ entry, onSaved, onCancel }) => {
  const [draft, setDraft] = useState<DiaryDraft>(entry || blank());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const set = (part: Partial<DiaryDraft>) => setDraft({ ...draft, ...part });
  const words = DIARY_WORDS[draft.kind];
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      onSaved(await reportsService.saveDiary(entry?.id ?? null, draft));
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The entry could not be saved. Please try again.'));
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} className={`${panel} space-y-4`}>
      <h2 className={panelTitle}>{entry ? 'Edit the entry' : 'New entry'}</h2>
      {!entry && <Choice label="Kind of entry" options={[{ id: 'incident', label: 'Incident' }, { id: 'change', label: 'Change' }] as const} value={draft.kind} onChange={(kind) => set({ kind })} />}
      <p className={quiet}>{draft.kind === 'incident' ? 'Something that went wrong, for example payments that stopped for an hour.' : 'Something you changed on purpose, for example a new price. After 14 days you can compare the numbers.'} Please do not write names of learners or customers.</p>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label className={label}>Title<input required minLength={3} maxLength={120} value={draft.title} onChange={(e) => set({ title: e.target.value })} className={`mt-1.5 ${field}`} /></label>
        <label className={label}>Day<input type="date" required max={today()} value={draft.day} onChange={(e) => set({ day: e.target.value })} className={`mt-1.5 ${field}`} /></label>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">{TEXTS.map((t) => <label key={t} className={label}>{words[t]}<textarea rows={3} maxLength={2000} value={draft[t]} onChange={(e) => set({ [t]: e.target.value })} className={`mt-1.5 ${field}`} /></label>)}</div>
      {draft.kind === 'incident' && (
        <>
          <label className={`${label} sm:max-w-48`}>Solved on<input type="date" max={today()} value={draft.solvedOn || ''} onChange={(e) => set({ solvedOn: e.target.value || null })} className={`mt-1.5 ${field}`} /></label>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-black"><input type="checkbox" checked={draft.leak} onChange={(e) => set({ leak: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-[#245BFF]" /><span><strong>Personal data may have leaked.</strong> Somebody may have seen names, phone numbers, marks or other details of people that they should not see.</span></label>
          {draft.leak && <><Law /><label className={`${label} sm:max-w-64`}>The Office was told on<input type="date" max={today()} value={draft.officeOn || ''} onChange={(e) => set({ officeOn: e.target.value || null })} className={`mt-1.5 ${field}`} /></label></>}
        </>
      )}
      {problem && <p role="alert" className="text-sm font-semibold text-red-700">{problem}</p>}
      <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy} className={mainButton}>{busy ? 'Saving…' : 'Save'}</button><button type="button" onClick={onCancel} className={plainButton}>Cancel</button></div>
    </form>
  );
};

/** The 14 days before a change and the 14 days from it. */
const Compare: React.FC<{ id: number }> = ({ id }) => {
  const [data, setData] = useState<DiaryCompare | null>(null);
  const [problem, setProblem] = useState('');
  const load = () => { setProblem(''); reportsService.compare(id).then(setData).catch((err) => setProblem(getReadableErrorMessage(err, 'The numbers could not be loaded.'))); };
  if (problem) return <Problem text={problem} onRetry={load} />;
  if (!data) return <button type="button" onClick={load} className={plainButton}>Compare the numbers</button>;
  if ('readyOn' in data) return <p className={quiet}>You can compare the numbers from {dayName(data.readyOn)}, when 14 days are over.</p>;
  const lines = groupsFor(data.after).flatMap((g) => g.lines).filter((l) => l.id !== 'accounts' && (data.before[l.id] || data.after[l.id]));
  return (
    <div className="rounded-xl bg-[#F4F5F7] p-4">
      {lines.length === 0 ? <p className={quiet}>There are no numbers in these days.</p> : (
        <table className="w-full text-sm tabular-nums text-black">
          <thead><tr className="text-[#4A4B50]"><th scope="col" className="pb-2 text-left font-semibold"><span className="sr-only">What</span></th><th scope="col" className="pb-2 pl-3 text-right font-semibold">14 days before</th><th scope="col" className="pb-2 pl-3 text-right font-semibold">14 days after</th></tr></thead>
          <tbody>{lines.map((l) => <tr key={l.id} className="border-t border-[#DADDE3]"><th scope="row" className="py-2 text-left font-normal">{l.label}</th><td className="py-2 pl-3 text-right align-top">{reportValue(l.id, data.before[l.id])}</td><td className="py-2 pl-3 text-right align-top"><strong>{reportValue(l.id, data.after[l.id])}</strong><span className="block text-[13px] text-[#4A4B50]">{difference(l.id, data.after[l.id], data.before[l.id])}</span></td></tr>)}</tbody>
        </table>
      )}
      <p className={`mt-3 ${quiet}`}>Other things may have changed in these days too, such as holidays or an advert.</p>
    </div>
  );
};

/** What went wrong and what was changed, written by the team. */
export const DiaryPart: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [list, setList] = useState<DiaryList | null>(null);
  const [problem, setProblem] = useState('');
  const [edit, setEdit] = useState<DiaryEntry | 'new' | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [actionProblem, setActionProblem] = useState('');
  const load = useCallback(() => {
    reportsService.diary().then((l) => { setList(l); setProblem(''); }).catch((err) => setProblem(getReadableErrorMessage(err, 'The diary could not be loaded.')));
  }, []);
  useEffect(load, [load, refreshKey]);
  const remove = async (id: number) => {
    setActionProblem('');
    try { setList(await reportsService.deleteDiary(id)); setDeleting(null); } catch (err) { setActionProblem(getReadableErrorMessage(err, 'The entry could not be deleted. Please try again.')); }
  };
  if (edit) return <DiaryForm entry={edit === 'new' ? null : edit} onSaved={(l) => { setList(l); setEdit(null); }} onCancel={() => setEdit(null)} />;
  if (!list) return problem ? <Problem text={problem} onRetry={load} /> : <Loading what="the diary" />;
  return (
    <section aria-labelledby="mon-diary" className={panel}>
      {problem && <Problem text={problem} onRetry={load} />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 id="mon-diary" className={panelTitle}>Diary</h2><p className={`max-w-[62ch] ${quiet}`}>Incidents, so that the same problem does not come twice. Changes, so that you know later why a number went up or down.</p></div>
        <button type="button" onClick={() => setEdit('new')} className={mainButton}>New entry</button>
      </div>
      {actionProblem && <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{actionProblem}</p>}
      {list.entries.length === 0 && <p className={`mt-4 ${quiet}`}>The diary is empty.</p>}
      <ul className="mt-2 divide-y divide-[#E3E5EA]">
        {list.entries.map((d) => {
          const words = DIARY_WORDS[d.kind];
          const Icon = d.kind === 'change' ? PencilLine : d.solvedOn ? CheckCircle2 : AlertOctagon;
          return (
            <li key={d.id} className="space-y-3 py-5 last:pb-0">
              <div>
                <p className={`flex items-center gap-1.5 text-sm font-bold ${d.kind === 'change' ? 'text-[#1A46D6]' : d.solvedOn ? 'text-emerald-700' : 'text-red-700'}`}><Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{d.kind === 'change' ? 'Change' : d.solvedOn ? 'Incident, solved' : 'Incident, not solved yet'}</p>
                <h3 className="mt-1 text-base font-bold text-black wrap-break-word">{d.title}</h3>
                <p className={quiet}>{dayName(d.day)}, written by {d.by}{d.changedBy ? `, edited by ${d.changedBy}` : ''}</p>
              </div>
              {d.leak && (d.officeOn ? <p className="text-sm text-black"><strong>Personal data may have leaked.</strong> The Personal Data Protection Office was told on {dayName(d.officeOn)}.</p> : <Law />)}
              {TEXTS.some((t) => d[t]) && <dl className="grid gap-x-8 gap-y-3 lg:grid-cols-2">{TEXTS.filter((t) => d[t]).map((t) => <div key={t}><dt className={quiet}>{words[t]}</dt><dd className="whitespace-pre-line text-sm leading-relaxed text-black wrap-break-word">{d[t]}</dd></div>)}</dl>}
              {d.kind === 'change' && <Compare id={d.id} />}
              {deleting === d.id ? (
                <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold text-black">Delete this entry? This cannot be undone.</p><button type="button" onClick={() => remove(d.id)} className={`${plainButton} !border-red-300 !text-red-700`}>Yes, delete</button><button type="button" onClick={() => setDeleting(null)} className={plainButton}>No</button></div>
              ) : (
                <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setEdit(d)} className={plainButton}>Edit</button>{list.mayDelete && <button type="button" onClick={() => setDeleting(d.id)} className={plainButton}>Delete</button>}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
