import React, { useEffect, useId, useState } from 'react';
import { FileText, Printer } from 'lucide-react';
import { documentDate } from '../../documents/certificateLayout';
import type { TrainingLetter } from '../../documents/trainingLetterLayout';
import { getReadableErrorMessage } from '../../firebase/errors';
import { useAccountRules } from '../../hooks/useAccountRules';
import type { TrainingPaper } from './DocumentModal';
import { LETTERS_PER_TRAINING, daysLater, lastTrainingDay, todayInUganda, trainingLetterService } from '../../services/trainingLetterService';

const field = 'mt-1 block min-h-[44px] w-full rounded-xl border border-slate-400 bg-white px-3 text-[16px] font-normal text-black focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20';
const plain = 'inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-[#E2E2DC] bg-white px-4 text-[15px] font-semibold text-black hover:bg-[#F3F3EF]';
const strong = 'inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-[#245BFF] px-4 text-[15px] font-semibold text-white hover:bg-[#1A46D6] disabled:cursor-wait disabled:opacity-60 sm:w-auto';

/** The learner gets the letter of Sportech for a workplace, before the industrial training. */
export const TrainingLetterCard: React.FC<{
  courseId: string;
  moduleId: string;
  /** Why the learner cannot ask now, for example in the free days. */
  block?: string;
  onOpen: (letter: TrainingLetter, paper?: TrainingPaper) => void;
}> = ({ courseId, moduleId, block, onOpen }) => {
  const id = useId();
  const { isChild } = useAccountRules();
  const [letters, setLetters] = useState<TrainingLetter[]>([]);
  const [place, setPlace] = useState({ workplace: '', town: '', from: '' });
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const fill = (change: Partial<typeof place>) => {
    setPlace({ ...place, ...change });
    setProblem('');
  };
  const today = todayInUganda();
  const isDate = place.from >= today && place.from <= daysLater(today, 365);

  useEffect(() => {
    let active = true;
    trainingLetterService.mine(courseId, moduleId).then((list) => active && setLetters(list)).catch(() => {});
    return () => {
      active = false;
    };
  }, [courseId, moduleId]);

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (place.workplace.trim().length < 3 || place.town.trim().length < 2) return setProblem('Write the name and the town of the workplace.');
    if (!isDate) return setProblem('Choose a first day from today up to one year from now.');
    setBusy(true);
    setProblem('');
    try {
      const letter = await trainingLetterService.make(courseId, moduleId, place);
      setLetters((old) => [letter, ...old.filter((l) => l.id !== letter.id)]);
      setPlace({ workplace: '', town: '', from: '' });
      setIsOpen(false);
      onOpen(letter);
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The letter could not be made. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby={`${id}-head`} className="space-y-4 rounded-[18px] border border-[#245BFF] bg-[#F5F8FF] p-4 sm:p-5">
      <div className="space-y-1.5">
        <h4 id={`${id}-head`} className="text-[19px] font-bold leading-snug text-black">Your letter for the workplace</h4>
        <p className="max-w-[70ch] text-[15px] leading-relaxed text-black">Sportech asks the workplace for a place for you. Print both pages and take them there. The workplace answers on page 2. Under <strong>Papers to print</strong> are the form for your supervisor, your logbook and the list of skills.</p>
        {isChild && <p className="max-w-[70ch] text-[15px] font-semibold leading-relaxed text-black">You are under 18, so your parent or guardian must sign part 3 on page 2 before you begin.</p>}
      </div>

      {letters.length > 0 && (
        <ul className="divide-y divide-[#C9D6FF] rounded-[14px] border border-[#C9D6FF] bg-white px-4">
          {letters.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 text-[15px] text-black">
                <strong className="wrap-break-word">{l.workplace}, {l.town}</strong>
                <span className="block text-[14px] text-[#5E6168]">{documentDate(l.from)} to {documentDate(l.until)}</span>
                {l.status === 'revoked' && <span className="block wrap-break-word text-[14px] font-semibold text-[#A3121D]">Cancelled, not valid. {l.revokedReason}</span>}
              </div>
              {l.status === 'active' && <div className="flex flex-wrap gap-2"><button type="button" onClick={() => onOpen(l)} aria-label={`Open letter for ${l.workplace}`} className={plain}><FileText className="h-4 w-4" aria-hidden="true" /> Open letter</button><button type="button" onClick={() => onOpen(l, 'form')} aria-label={`Papers to print for ${l.workplace}`} className={plain}><Printer className="h-4 w-4" aria-hidden="true" /> Papers to print</button></div>}
            </li>
          ))}
        </ul>
      )}

      {block ? (
        <p className="text-[15px] font-semibold text-black">{block}</p>
      ) : letters.length >= LETTERS_PER_TRAINING ? (
        <p className="text-[15px] text-black">You have made {LETTERS_PER_TRAINING} letters. Please write to us if you need another one.</p>
      ) : letters.length > 0 && !isOpen ? (
        <button type="button" onClick={() => setIsOpen(true)} className={plain}>Letter for another workplace</button>
      ) : (
        <form onSubmit={(e) => void ask(e)} noValidate className="grid gap-4 sm:grid-cols-2">
          <label className="text-[15px] font-semibold text-black sm:col-span-2">
            Name of the workplace
            <input type="text" maxLength={120} autoComplete="organization" value={place.workplace} onChange={(e) => fill({ workplace: e.target.value })} className={field} />
          </label>
          <label className="text-[15px] font-semibold text-black">
            Town
            <input type="text" maxLength={60} autoComplete="address-level2" value={place.town} onChange={(e) => fill({ town: e.target.value })} className={field} />
          </label>
          <label className="text-[15px] font-semibold text-black">
            First day
            <input type="date" min={today} max={daysLater(today, 365)} value={place.from} onChange={(e) => fill({ from: e.target.value })} aria-describedby={`${id}-last`} className={field} />
          </label>
          <p id={`${id}-last`} className="text-[15px] text-black sm:col-span-2">{isDate ? <>Last day: <strong>{documentDate(lastTrainingDay(place.from))}</strong>, after six weeks.</> : 'The training takes at least six weeks. We work out the last day.'}</p>
          {problem && <p role="alert" className="rounded-[14px] border border-red-200 bg-red-50 p-3 text-[15px] text-red-800 sm:col-span-2">{problem}</p>}
          <div className="sm:col-span-2">
            <button type="submit" disabled={busy} className={strong}>{busy ? 'One moment…' : 'Get my introductory letter'}</button>
          </div>
        </form>
      )}
    </section>
  );
};
