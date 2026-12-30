import React, { useEffect, useState } from 'react';
import { Check, OctagonX, Undo2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { EXERCISE_LEVELS, fitnessExercisesService, type FitnessExercise } from '../../services/fitness/fitnessExercisesService';
import {
  PROGRAMME_AUDIENCES, PROGRAMME_GOALS, PROGRAMME_STATUS, fitnessProgrammesService, otherLanguages, type FitnessProgramme,
} from '../../services/fitness/fitnessProgrammesService';
import { SESSION_LANGUAGES } from '../../services/fitness/fitnessLanguages';
import { AdminWindow, adminDelete, adminError, adminPanel, adminPlain, adminPrimary, adminWarn, fieldInput, fieldLabel } from './fitnessAdminUi';
import { FitnessPlanLine } from '../fitness/FitnessPlanLine';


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
    <AdminWindow wide eyebrow={p.status === 'waiting' && isChecker ? 'Programme Check' : 'Programme Overview'} title={p.name} locked={busy} onClose={() => onClose('')}>
      <section className={adminPanel}>
        {p.picture && <img src={p.picture} alt="" className="aspect-video w-full max-w-md rounded-xl object-cover" />}
        <p className="whitespace-pre-line text-xs text-slate-900">{p.summary || 'No text yet.'}</p>
        <p className="text-xs text-slate-500">{EXERCISE_LEVELS[p.level]} · {PROGRAMME_GOALS[p.goal]} · {PROGRAMME_AUDIENCES[p.audience]} · {SESSION_LANGUAGES[p.language]}</p>
        {library && otherLanguages(p, library) && <p className={adminWarn}>{otherLanguages(p, library)}</p>}
        <p className="text-xs text-slate-900"><strong>{PROGRAMME_STATUS[p.status]}</strong>{p.checkedByName && p.checkedAt ? ` by ${p.checkedByName}, ${new Date(p.checkedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</p>
        {p.note && <p className="whitespace-pre-line rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-900">{p.note}</p>}
      </section>

      {!library ? (
        <section className={`${adminPanel} text-center text-xs`}>{loadError ? <><p role="alert">{loadError}</p><button type="button" onClick={() => setAttempt((n) => n + 1)} className={adminPrimary}>Try again</button></> : <p role="status">Loading the exercises…</p>}</section>
      ) : (
        <>
          {p.plan.map((week, w) => (
            <section key={week.id} className={adminPanel}>
              <h4 className="text-sm font-bold text-slate-900">Week {w + 1}</h4>
              {week.days.map((day, d) => (
                <div key={day.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                  <h5 className="text-xs font-bold text-slate-900">Day {d + 1}{day.title ? `: ${day.title}` : ''}</h5>
                  {day.rest ? <p className="text-xs text-slate-500">Rest day</p> : <ol className="space-y-2">{day.items.map((item, i) => <FitnessPlanLine key={item.id} number={i + 1} item={item} exercise={library.get(item.exercise)} note={library.get(item.exercise)?.isShown === false ? ' (hidden)' : ''} />)}</ol>}
                </div>
              ))}
            </section>
          ))}

          {p.status === 'waiting' && isChecker && (
            <section className={adminPanel}>
              <h4 className="text-sm font-bold text-slate-900">Your decision</h4>
              {own ? <p className={adminWarn}>You changed this programme yourself, so someone else must approve it. You can still send it back.</p> : (
                <label className="flex cursor-pointer items-start gap-3 text-xs text-slate-900">
                  <input type="checkbox" checked={looked} onChange={(e) => { setLooked(e.target.checked); setError(''); }} className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" />
                  <span>I looked at all videos, steps and safety tips, and this programme is safe for the people it is made for.</span>
                </label>
              )}
              <div>
                <label htmlFor="check-note" className={fieldLabel}>Note (needed when you send it back)</label>
                <textarea id="check-note" rows={3} maxLength={500} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} className={fieldInput({ extra: 'min-h-[64px]' })} />
              </div>
              {error && <p role="alert" className={adminError}>{error}</p>}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                {!own && <button type="button" disabled={busy} onClick={() => void decide(true)} className={adminPrimary}><Check className="h-4 w-4" aria-hidden="true" />Approve</button>}
                <button type="button" disabled={busy} onClick={() => void decide(false)} className={`${adminDelete} !px-4 !py-2`}><Undo2 className="h-4 w-4" aria-hidden="true" />Send back</button>
              </div>
            </section>
          )}
        </>
      )}

      {isChecker && p.keptAt && !p.closedAt && (
        <section aria-label="Close for everyone" className={adminPanel}>
          <div>
            <h4 className="text-sm font-bold text-slate-900">Is something in it not safe?</h4>
            <p className="mt-1 text-xs text-slate-500">Hide only takes a programme off the list: people who bought it keep it. This closes it for them too, at once{owners > 0 ? ` (${owners} ${owners === 1 ? 'person' : 'people'})` : ''}. They get a message under the bell, without your reason.</p>
          </div>
          {!closing ? (
            <button type="button" onClick={() => setClosing(true)} className={`${adminDelete} !px-4 !py-2`}><OctagonX className="h-4 w-4" aria-hidden="true" />Close for everyone</button>
          ) : (
            <>
              <div>
                <label htmlFor="close-reason" className={fieldLabel}>What is not safe? (for your team)</label>
                <textarea id="close-reason" rows={3} maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setCloseError(''); }} className={fieldInput({ extra: 'min-h-[64px]' })} />
              </div>
              {closeError && <p role="alert" className={adminError}>{closeError}</p>}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button type="button" disabled={busy} onClick={() => void closeForAll()} className={`${adminPrimary} !bg-red-600 hover:!bg-red-700`}><OctagonX className="h-4 w-4" aria-hidden="true" />{busy ? 'One moment…' : 'Yes, close it now'}</button>
                <button type="button" disabled={busy} onClick={() => { setClosing(false); setCloseError(''); }} className={`${adminPlain} !px-4 !py-2`}>Keep it open</button>
              </div>
            </>
          )}
        </section>
      )}
    </AdminWindow>
  );
};
