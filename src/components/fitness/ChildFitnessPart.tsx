import React, { useState } from 'react';
import { fitnessHealthService, type ChildFitness } from '../../services/fitness/fitnessHealthService';
import { FitnessHealthDialog } from './FitnessHealthDialog';

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kampala' });

/** Sportech Fitness, piece F14: in My children, the parent answers the health questions, sees how often the child trains, and can stop it. */
export const ChildFitnessPart: React.FC<{ child: ChildFitness; name: string; onChanged: () => Promise<void> }> = ({ child, name, onChanged }) => {
  const [open, setOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const stop = async () => {
    setBusy(true);
    setError('');
    try {
      await fitnessHealthService.stopChild(child.id);
      setStopping(false);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This did not work. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={`Sportech Fitness: ${name}`} className="space-y-2 rounded-xl border border-[#E6E6E0] bg-[#F5F5F0] p-3">
      <h3 className="font-bold text-black">Sportech Fitness</h3>
      <p>{child.healthDate
        ? <>Your child may train. You answered the health questions on <strong className="text-black">{day(child.healthDate)}</strong>. We ask again after one year.</>
        : 'Your child cannot train until you answer 7 short health questions.'}</p>
      {(child.healthDate || child.trainings > 0) && <p>{child.trainings === 0 ? 'No finished trainings yet.' : `${child.trainings} finished ${child.trainings === 1 ? 'training' : 'trainings'}${child.lastTraining ? `, the last one on ${day(child.lastTraining)}` : ''}.`}</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}
      {stopping ? (
        <div className="space-y-2 rounded-xl bg-red-50 p-3 text-red-800">
          <p>Stop Fitness? Your child can then not save new trainings or tests, until you answer the health questions again. What is saved stays.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => setStopping(false)} className="btn-secondary min-h-[44px] px-4 text-sm">Keep it</button>
            <button type="button" disabled={busy} onClick={() => void stop()} className="min-h-[44px] rounded-xl bg-[#D92D20] px-4 text-sm font-semibold text-white">Yes, stop</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setOpen(true)} className={`${child.healthDate ? 'btn-secondary' : 'btn-primary'} min-h-[44px] px-4 text-sm`}>{child.healthDate ? 'Answer again' : 'Fitness health questions'}</button>
          {child.healthDate && <button type="button" onClick={() => { setError(''); setStopping(true); }} className="btn-secondary min-h-[44px] px-4 text-sm">Stop Fitness</button>}
        </div>
      )}
      {open && <FitnessHealthDialog child={{ id: child.id, name }} onClose={() => setOpen(false)} onDone={() => { setOpen(false); void onChanged(); }} />}
    </section>
  );
};
