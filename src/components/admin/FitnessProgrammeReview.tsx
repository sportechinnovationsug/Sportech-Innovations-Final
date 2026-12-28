import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, OctagonX, Undo2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EXERCISE_LEVELS, fitnessExercisesService, type FitnessExercise } from '../../services/fitness/fitnessExercisesService';
import {
  PROGRAMME_AUDIENCES, PROGRAMME_GOALS, PROGRAMME_STATUS, fitnessProgrammesService, otherLanguages, type FitnessProgramme,
} from '../../services/fitness/fitnessProgrammesService';
import { SESSION_LANGUAGES } from '../../services/fitness/fitnessLanguages';
import { fieldInput, fieldLabel } from '../common/formStyles';
import { FitnessPlanLine } from '../fitness/FitnessPlanLine';

const box = 'space-y-4 rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6';

/** Sportech Fitness, piece F6: the whole programme to read, and for a checker: approve it or send it back. */
export const FitnessProgrammeReview: React.FC<{ programme: FitnessProgramme; isChecker: boolean; owners: number; onClose: (done: string) => void }> = ({ programme: p, isChecker, owners, onClose }) => {
  const { user, isSuperAdmin } = useAuth();
  const [library, setLibrary] = useState<Map<string, FitnessExercise> | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [looked, setLooked] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [closing, setClosing] = useState(false);
  const [reason, setReason] = useState('');
  const [closeError, setCloseError] = useState('');
  const own = !isSuperAdmin && p.changedBy === user?.uid;

  useEffect(() => {
    let left = false;
    setLoadError('');
    fitnessExercisesService.list().then((l) => !left && setLibrary(new Map(l.map((e) => [e.id, e])))).catch((e: Error) => !left && setLoadError(e.message));
    return () => { left = true; };
  }, [attempt]);

  const decide = async (approve: boolean) => {
    if (approve && !looked) return setError('Please look at all exercises first, then tick the box.');
    if (!approve && note.trim().length < 3) return setError('Please write what must be changed.');
    setBusy(true);
    setError('');
    try {
      await fitnessProgrammesService.check(p.id, approve, note, p.updatedAt);
      onClose(approve ? `“${p.name}” is approved. Press Show when people may see it.` : `“${p.name}” is sent back with your note.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This did not work. Please try again.');
      setBusy(false);
    }
  };

  const closeForAll = async () => {
    if (reason.trim().length < 3) return setCloseError('Please write what is not safe.');
    setBusy(true);
    setCloseError('');
    try {
      await fitnessProgrammesService.close(p.id, reason);
      onClose(`“${p.name}” is closed for everyone. After a change and a new approval it opens again.`);
    } catch (err) {
      setCloseError(err instanceof Error ? err.message : 'This did not work. Please try again.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => onClose('')} aria-label="Back to all programmes" className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#C9CAC4] bg-white hover:bg-[#F7F7F2]"><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
        <h3 className="min-w-0 break-words text-[18px] font-bold text-black">{p.name}</h3>
      </div>
      <section className={box}>
        {p.picture && <img src={p.picture} alt="" className="aspect-video w-full max-w-md rounded-[14px] object-cover" />}
        <p className="whitespace-pre-line text-[15px] text-black">{p.summary || 'No text yet.'}</p>
        <p className="text-[14px] text-[#5E6168]">{EXERCISE_LEVELS[p.level]} · {PROGRAMME_GOALS[p.goal]} · {PROGRAMME_AUDIENCES[p.audience]} · {SESSION_LANGUAGES[p.language]}</p>
        {library && otherLanguages(p, library) && <p className="rounded-[12px] bg-[#FFF6E0] p-3 text-[14px] text-[#6B4500]">{otherLanguages(p, library)}</p>}
        <p className="text-[14px] text-black"><strong>{PROGRAMME_STATUS[p.status]}</strong>{p.checkedByName && p.checkedAt ? ` by ${p.checkedByName}, ${new Date(p.checkedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</p>
        {p.note && <p className="whitespace-pre-line rounded-[12px] bg-[#F7F7F2] p-3 text-[14px] text-black">{p.note}</p>}
      </section>

      {!library ? (
        <section className={`${box} text-center text-[14px]`}>{loadError ? <><p role="alert">{loadError}</p><button type="button" onClick={() => setAttempt((n) => n + 1)} className="btn-primary min-h-[44px] px-5 text-[14px]">Try again</button></> : <p role="status">Loading the exercises…</p>}</section>
      ) : (
        <>
          {p.plan.map((week, w) => (
            <section key={week.id} className={box}>
              <h4 className="text-[17px] font-bold text-black">Week {w + 1}</h4>
              {week.days.map((day, d) => (
                <div key={day.id} className="space-y-2 rounded-[14px] bg-[#F7F7F2] p-3">
                  <h5 className="text-[15px] font-bold text-black">Day {d + 1}{day.title ? `: ${day.title}` : ''}</h5>
                  {day.rest ? <p className="text-[14px] text-[#5E6168]">Rest day</p> : <ol className="space-y-2">{day.items.map((item, i) => <FitnessPlanLine key={item.id} number={i + 1} item={item} exercise={library.get(item.exercise)} note={library.get(item.exercise)?.isShown === false ? ' (hidden)' : ''} />)}</ol>}
                </div>
              ))}
            </section>
          ))}

          {p.status === 'waiting' && isChecker && (
            <section className={box}>
              <h4 className="text-[17px] font-bold text-black">Your decision</h4>
              {own ? <p className="rounded-[12px] bg-[#FFF6E0] p-3 text-[14px] text-[#6B4500]">You changed this programme yourself, so someone else must approve it. You can still send it back.</p> : (
                <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-[15px] text-black">
                  <input type="checkbox" checked={looked} onChange={(e) => { setLooked(e.target.checked); setError(''); }} className="mt-0.5 h-5 w-5 shrink-0 accent-[#245BFF]" />
                  <span>I looked at all videos, steps and safety tips, and this programme is safe for the people it is made for.</span>
                </label>
              )}
              <div>
                <label htmlFor="check-note" className={fieldLabel}>Note (needed when you send it back)</label>
                <textarea id="check-note" rows={3} maxLength={500} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} className={fieldInput({ extra: '!h-auto min-h-[88px] py-2.5' })} />
              </div>
              {error && <p role="alert" className="rounded-[12px] bg-[#FBE9EA] p-3 text-[14px] font-medium text-[#A5131D]">{error}</p>}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                {!own && <button type="button" disabled={busy} onClick={() => void decide(true)} className="btn-primary min-h-[46px] gap-2 px-6 text-[14px] disabled:opacity-60"><Check className="h-4 w-4" aria-hidden="true" />Approve</button>}
                <button type="button" disabled={busy} onClick={() => void decide(false)} className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#D21F2B]/40 px-6 text-[14px] font-semibold text-[#D21F2B] hover:bg-[#FBE9EA] disabled:opacity-60"><Undo2 className="h-4 w-4" aria-hidden="true" />Send back</button>
              </div>
            </section>
          )}
        </>
      )}

      {isChecker && p.keptAt && !p.closedAt && (
        <section aria-label="Close for everyone" className={box}>
          <div>
            <h4 className="text-[17px] font-bold text-black">Is something in it not safe?</h4>
            <p className="mt-1 text-[14px] text-[#5E6168]">Hide only takes a programme off the list: people who bought it keep it. This closes it for them too, at once{owners > 0 ? ` (${owners} ${owners === 1 ? 'person' : 'people'})` : ''}. They get a message under the bell, without your reason.</p>
          </div>
          {!closing ? (
            <button type="button" onClick={() => setClosing(true)} className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#D21F2B]/40 px-6 text-[14px] font-semibold text-[#D21F2B] hover:bg-[#FBE9EA]"><OctagonX className="h-4 w-4" aria-hidden="true" />Close for everyone</button>
          ) : (
            <>
              <div>
                <label htmlFor="close-reason" className={fieldLabel}>What is not safe? (for your team)</label>
                <textarea id="close-reason" rows={3} maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setCloseError(''); }} className={fieldInput({ extra: '!h-auto min-h-[88px] py-2.5' })} />
              </div>
              {closeError && <p role="alert" className="rounded-[12px] bg-[#FBE9EA] p-3 text-[14px] font-medium text-[#A5131D]">{closeError}</p>}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button type="button" disabled={busy} onClick={() => void closeForAll()} className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-[12px] bg-[#A5131D] px-6 text-[14px] font-semibold text-white hover:bg-[#8A0F18] disabled:opacity-60"><OctagonX className="h-4 w-4" aria-hidden="true" />{busy ? 'One moment…' : 'Yes, close it now'}</button>
                <button type="button" disabled={busy} onClick={() => { setClosing(false); setCloseError(''); }} className="min-h-[46px] cursor-pointer rounded-[12px] border border-[#C9CAC4] px-6 text-[14px] font-semibold text-black hover:bg-[#F7F7F2]">Keep it open</button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};
