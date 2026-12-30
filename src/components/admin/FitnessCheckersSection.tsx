import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { fitnessCheckersService, type FitnessCheckerCandidate } from '../../services/fitness/fitnessCheckersService';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { AdminBadge, AdminEmpty, AdminHead, AdminNotice, AdminWaiting, adminCard, adminDelete, adminPrimary, fieldInput, fieldLabel, type AdminNote } from './fitnessAdminUi';


const Person: React.FC<{ person: FitnessCheckerCandidate; busy: boolean; onApprove: (training: string) => void; onRemove: () => void }> = ({ person, busy, onApprove, onRemove }) => {
  const [training, setTraining] = useState(person.training);
  useEffect(() => setTraining(person.training), [person.training]);
  const checker = person.training !== '';
  const ready = training.trim().length >= 3 && training.trim() !== person.training;
  return (
    <li className={adminCard}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h4 className="break-words text-sm font-bold text-slate-900">{person.name}</h4><p className="break-all text-xs text-slate-500">{person.email}</p></div>
        <AdminBadge tone={checker ? 'green' : 'slate'}>{checker ? 'Checker' : 'Not a checker'}</AdminBadge>
      </div>
      <div>
        <label htmlFor={`tr-${person.id}`} className={fieldLabel}>Training or certificate of this person</label>
        <input id={`tr-${person.id}`} value={training} maxLength={160} placeholder="For example: CAF C licence, 5 years coach" onChange={(e) => setTraining(e.target.value)} className={fieldInput()} />
      </div>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button type="button" disabled={busy || !ready} onClick={() => onApprove(training)} className={adminPrimary}>{checker ? 'Save' : 'Make this person a checker'}</button>
        {checker && <button type="button" disabled={busy} onClick={onRemove} className={`${adminDelete} !px-4 !py-2`}>Take the right away</button>}
      </div>
    </li>
  );
};

/** Sportech Fitness, piece F6: the owner chooses which trainers may approve programmes. */
export const FitnessCheckersSection: React.FC = () => {
  const [people, setPeople] = useState<FitnessCheckerCandidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<AdminNote>(null);
  const [ask, setAsk] = useState<FitnessCheckerCandidate | null>(null);

  const load = useCallback(async () => {
    try {
      setPeople(await fitnessCheckersService.list());
      setNote((n) => (n?.ok === false ? null : n));
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'The list could not be loaded.' });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (job: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await job();
      setNote({ ok: true, text: done });
      await load();
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'This did not work. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <AdminHead
        title="Programme Checkers"
        badges={people && <AdminBadge tone="blue">{people.filter((p) => p.training !== '').length} {people.filter((p) => p.training !== '').length === 1 ? 'Checker' : 'Checkers'}</AdminBadge>}
        text="A checker looks at a programme and approves it, so people get safe training. You can always approve. Here you choose trainers who may do it too."
      />
      <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">A trainer first needs an administrator account for Sportech Fitness (Admin Passwords). Trainers cannot approve a programme that they changed themselves.</p>
      {people && <AdminNotice note={note} onClose={() => setNote(null)} />}
      {!people ? <AdminWaiting error={note?.text ?? ''} text="Loading…" onRetry={() => { setNote(null); void load(); }} />
        : people.length === 0 ? <AdminEmpty icon={ShieldCheck} title="No Fitness administrators yet" text="Until you add one, you are the only checker." />
        : <ul className="grid gap-4 lg:grid-cols-2">{people.map((p) => <Person key={p.id} person={p} busy={busy} onApprove={(t) => void run(() => fitnessCheckersService.approve(p.id, t), `${p.name} can now check and approve programmes.`)} onRemove={() => setAsk(p)} />)}</ul>}
      <ConfirmDialogModal
        isOpen={ask !== null}
        serviceName="Sportech Fitness"
        title="Take the right away?"
        message={`${ask?.name} can no longer approve programmes. Programmes that are already approved stay approved. The person stays a Fitness administrator.`}
        confirmLabel="Take away"
        isProcessing={busy}
        onConfirm={() => { if (ask) void run(() => fitnessCheckersService.remove(ask.id), `${ask.name} is no longer a checker.`).then(() => setAsk(null)); }}
        onClose={() => setAsk(null)}
      />
    </div>
  );
};
