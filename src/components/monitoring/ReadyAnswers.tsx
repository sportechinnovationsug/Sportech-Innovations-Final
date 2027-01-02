import React, { useState } from 'react';
import { helpDeskService } from '../../services/helpDeskService';
import { getReadableErrorMessage } from '../../firebase/errors';
import type { ReadyAnswer } from '../../utils/helpDesk';
import { field, mainButton, panel, panelTitle, plainButton, quiet } from './monitoringUi';

/** The answers that are ready to use. Everybody of the team can add, change and delete them. */
export const ReadyAnswers: React.FC<{ answers: ReadyAnswer[]; onChanged: (list: ReadyAnswer[]) => void; onClose: () => void }> = ({ answers, onChanged, onClose }) => {
  const [edit, setEdit] = useState<ReadyAnswer | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const save = async (id: string, title: string, body: string) => {
    setBusy(true);
    setProblem('');
    try {
      onChanged(await helpDeskService.saveReady(id || null, title, body));
      setEdit(null);
      setDeleting(null);
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'This could not be saved. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="mon-ready" className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="mon-ready" className={panelTitle}>Ready answers</h2><p className={quiet}>You choose one while you answer, and you can change it before you send it.</p></div>
        <div className="flex flex-wrap gap-2">
          {!edit && <button type="button" onClick={() => setEdit({ id: '', title: '', body: '' })} className={mainButton}>New ready answer</button>}
          <button type="button" onClick={onClose} className={plainButton}>Back to the messages</button>
        </div>
      </div>
      {problem && <p role="alert" className="mt-4 text-sm font-semibold text-red-700">{problem}</p>}
      {edit && (
        <form onSubmit={(e) => { e.preventDefault(); void save(edit.id, edit.title, edit.body); }} className="mt-5 space-y-3 rounded-xl bg-[#F4F5F7] p-4">
          <label className="block text-sm font-semibold text-black">Name<input required maxLength={80} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} className={`mt-1.5 ${field}`} /></label>
          <label className="block text-sm font-semibold text-black">Answer<textarea required maxLength={3000} rows={6} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} className={`mt-1.5 ${field}`} /></label>
          <div className="flex flex-wrap gap-2"><button type="submit" disabled={busy || !edit.title.trim() || !edit.body.trim()} className={mainButton}>Save</button><button type="button" onClick={() => setEdit(null)} className={plainButton}>Cancel</button></div>
        </form>
      )}
      <ul className="mt-4 divide-y divide-[#E3E5EA]">
        {answers.map((a) => (
          <li key={a.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-4">
            <div className="min-w-0 flex-1 basis-64"><h3 className="text-sm font-bold text-black">{a.title}</h3><p className={`mt-1 whitespace-pre-line ${quiet}`}>{a.body}</p></div>
            {deleting === a.id ? (
              <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-black">Delete it?</span><button type="button" disabled={busy} onClick={() => save(a.id, a.title, '')} className={`${plainButton} !border-red-300 !text-red-700`}>Yes, delete</button><button type="button" onClick={() => setDeleting(null)} className={plainButton}>No</button></div>
            ) : (
              <div className="flex gap-2"><button type="button" onClick={() => setEdit(a)} className={plainButton}>Change</button><button type="button" onClick={() => setDeleting(a.id)} className={plainButton}>Delete</button></div>
            )}
          </li>
        ))}
        {answers.length === 0 && <li className={`py-4 ${quiet}`}>There is no ready answer yet.</li>}
      </ul>
    </section>
  );
};
