import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { fitnessCheckersService, type FitnessCheckerCandidate } from '../../services/fitness/fitnessCheckersService';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { fieldInput, fieldLabel } from '../common/formStyles';

const box = 'rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6';

const Person: React.FC<{ person: FitnessCheckerCandidate; busy: boolean; onApprove: (training: string) => void; onRemove: () => void }> = ({ person, busy, onApprove, onRemove }) => {
  const [training, setTraining] = useState(person.training);
  useEffect(() => setTraining(person.training), [person.training]);
  const checker = person.training !== '';
  const ready = training.trim().length >= 3 && training.trim() !== person.training;
  return (
    <li className={`${box} space-y-4`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0"><h4 className="break-words text-[16px] font-bold text-black">{person.name}</h4><p className="break-all text-[13px] text-[#5E6168]">{person.email}</p></div>
        <span className={`rounded-full px-3 py-1 text-[12px] font-bold ${checker ? 'bg-[#0B7A3B] text-white' : 'bg-[#EDEDE8] text-black'}`}>{checker ? 'Checker' : 'Not a checker'}</span>
      </div>
      <div>
        <label htmlFor={`tr-${person.id}`} className={fieldLabel}>Training or certificate of this person</label>
        <input id={`tr-${person.id}`} value={training} maxLength={160} placeholder="For example: CAF C licence, 5 years coach" onChange={(e) => setTraining(e.target.value)} className={fieldInput()} />
      </div>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button type="button" disabled={busy || !ready} onClick={() => onApprove(training)} className="btn-primary min-h-[44px] px-5 text-[14px] disabled:opacity-50">{checker ? 'Save' : 'Make this person a checker'}</button>
        {checker && <button type="button" disabled={busy} onClick={onRemove} className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[12px] border border-[#D21F2B]/40 px-5 text-[14px] font-semibold text-[#D21F2B] hover:bg-[#FBE9EA] disabled:opacity-50">Take the right away</button>}
      </div>
    </li>
  );
};

/** Sportech Fitness, piece F6: the owner chooses which trainers may approve programmes. */
export const FitnessCheckersSection: React.FC = () => {
  const [people, setPeople] = useState<FitnessCheckerCandidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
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
    <div className="space-y-5">
      <section className={`${box} space-y-2`}>
        <h3 className="flex items-center gap-2 text-[17px] font-bold text-black"><ShieldCheck className="h-5 w-5 text-[#245BFF]" aria-hidden="true" />Checkers</h3>
        <p className="text-[14px] leading-relaxed text-black">A checker looks at a programme and approves it, so people get safe training. You can always approve. Here you choose trainers who may do it too.</p>
        <p className="text-[14px] leading-relaxed text-[#5E6168]">A trainer first needs an administrator account for Sportech Fitness (Admin Passwords). Trainers cannot approve a programme that they changed themselves.</p>
      </section>
      {note && <p role={note.ok ? 'status' : 'alert'} className={`flex items-start gap-2 rounded-[12px] p-3 text-[14px] font-medium ${note.ok ? 'bg-[#E7F3EC] text-[#0B5A2C]' : 'bg-[#FBE9EA] text-[#A5131D]'}`}>{note.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}{note.text}</p>}
      {!people ? (note ? <button type="button" onClick={() => { setNote(null); void load(); }} className="btn-primary min-h-[44px] px-5 text-[14px]">Try again</button> : <p role="status" className="text-[14px] text-[#5E6168]">Loading…</p>)
        : people.length === 0 ? <section className={`${box} text-center text-[14px] text-[#5E6168]`}>There are no Fitness administrators yet. Until you add one, you are the only checker.</section>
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
