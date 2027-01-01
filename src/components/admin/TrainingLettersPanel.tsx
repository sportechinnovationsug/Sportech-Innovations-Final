import { searchFields, smartFilter } from '../../utils/smartSearch';
import React, { useEffect, useId, useState } from 'react';
import type { ServiceId } from '../../types';
import { documentDate } from '../../documents/certificateLayout';
import type { TrainingLetter } from '../../documents/trainingLetterLayout';
import { getReadableErrorMessage } from '../../firebase/errors';
import { trainingLetterService } from '../../services/trainingLetterService';
import { DocumentModal } from '../education/DocumentModal';

const LETTER_FIELDS = searchFields<TrainingLetter>([10, (l) => l.studentName], [10, (l) => l.number], [6, (l) => [l.workplace, l.town]]);

const button = 'inline-flex min-h-[44px] cursor-pointer items-center rounded-[12px] border border-[#C9CAC2] bg-white px-4 text-[15px] font-semibold text-black hover:border-black disabled:cursor-wait disabled:opacity-60';

/** All introductory letters for industrial training. An administrator can cancel one, or bring it back. */
export const TrainingLettersPanel: React.FC<{ selectedService: ServiceId | 'all'; onVerify: (number: string) => void }> = ({ selectedService, onVerify }) => {
  const id = useId();
  const [letters, setLetters] = useState<TrainingLetter[] | null>(null);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<TrainingLetter | null>(null);
  const [cancelId, setCancelId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let active = true;
    trainingLetterService.all().then((list) => active && setLetters(list)).catch((err) => {
      if (!active) return;
      setLetters([]);
      setProblem(getReadableErrorMessage(err, 'The letters could not be loaded. Please try again.'));
    });
    return () => {
      active = false;
    };
  }, []);

  const change = async (letter: TrainingLetter, isActive: boolean) => {
    setBusy(letter.id);
    setProblem('');
    try {
      const saved = await trainingLetterService.setActive(letter.id, isActive, reason);
      setLetters((old) => (old || []).map((l) => (l.id === saved.id ? saved : l)));
      setCancelId('');
      setReason('');
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'This could not be saved. Please try again.'));
    } finally {
      setBusy('');
    }
  };

  const shown = smartFilter(letters || [], search, LETTER_FIELDS).filter((l) => selectedService === 'all' || l.serviceId === selectedService);

  return (
    <section className="space-y-4 rounded-2xl border border-stone-200 bg-white p-4 sm:p-6">
      <div>
        <h3 className="text-[19px] font-extrabold text-black">Letters for industrial training</h3>
        <p className="mt-1 max-w-[70ch] text-[15px] leading-relaxed text-[#3A3D44]">Learners make these letters themselves. Cancel a letter when something in it is wrong. Then the check page says that it is not valid.</p>
      </div>
      <label className="block text-[15px] font-semibold text-black">
        Search by learner, workplace, town or number
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} className="mt-1 block min-h-[44px] w-full rounded-xl border border-slate-400 bg-white px-3 text-[16px] font-normal" />
      </label>
      {problem && <p role="alert" className="rounded-[14px] border border-red-200 bg-red-50 p-3 text-[15px] text-red-800">{problem}</p>}
      {!letters ? (
        <p className="py-6 text-[15px] text-[#5E6168]">One moment…</p>
      ) : !shown.length ? (
        <p className="py-6 text-[15px] text-[#5E6168]">{search.trim() ? 'No letter fits this search.' : 'No letters yet. They appear here when learners ask for them.'}</p>
      ) : (
        <ul className="divide-y divide-[#DEDED6]">
          {shown.map((l) => (
            <li key={l.id} className="space-y-3 py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 text-[15px] text-black">
                  <strong className="wrap-break-word text-[16px]">{l.studentName}</strong>
                  <span className="block wrap-break-word">{l.workplace}, {l.town}</span>
                  <span className="block text-[14px] text-[#5E6168]">{l.moduleTitle}, {documentDate(l.from)} to {documentDate(l.until)}</span>
                  <span className="block break-all text-[14px] text-[#5E6168]">{l.number}</span>
                  {l.status === 'revoked' && <span className="block wrap-break-word font-semibold text-[#A3121D]">Cancelled: {l.revokedReason}</span>}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setOpen(l)} aria-label={`Open letter of ${l.studentName}`} className={button}>Open letter</button>
                  {l.status === 'active' ? (
                    cancelId !== l.id && <button type="button" onClick={() => { setCancelId(l.id); setReason(''); }} aria-label={`Cancel letter of ${l.studentName}`} className={`${button} text-[#A3121D]`}>Cancel letter</button>
                  ) : (
                    <button type="button" disabled={busy === l.id} onClick={() => void change(l, true)} aria-label={`Make the letter of ${l.studentName} valid again`} className={button}>Make valid again</button>
                  )}
                </div>
              </div>
              {cancelId === l.id && (
                <form onSubmit={(e) => { e.preventDefault(); void change(l, false); }} className="space-y-3 rounded-[14px] bg-[#FBE9EA] p-4">
                  <label htmlFor={`${id}-why`} className="block text-[15px] font-semibold text-black">Why do you cancel it? The learner sees this.</label>
                  <input id={`${id}-why`} type="text" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="block min-h-[44px] w-full rounded-xl border border-slate-400 bg-white px-3 text-[16px]" />
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={busy === l.id || reason.trim().length < 3} className="inline-flex min-h-[44px] cursor-pointer items-center rounded-[12px] bg-[#A3121D] px-4 text-[15px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">Cancel this letter</button>
                    <button type="button" onClick={() => setCancelId('')} className={button}>Keep it</button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && <DocumentModal letter={open} onClose={() => setOpen(null)} onVerify={onVerify} />}
    </section>
  );
};
