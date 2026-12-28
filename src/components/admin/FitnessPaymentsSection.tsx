import React, { useCallback, useEffect, useState } from 'react';
import { Trash2, UserCheck } from 'lucide-react';
import { ACCESS_SOURCES, fitnessAccessService, type AccessUse, type FitnessAccess } from '../../services/fitness/fitnessAccessService';
import { fitnessProgrammesService, type FitnessProgramme } from '../../services/fitness/fitnessProgrammesService';
import { REFUND_RULE, refundFacts } from '../../services/fitness/refundRule';
import { formatUGX } from '../../services/shop/shopFormat';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { fieldInput, fieldLabel, fieldSelect } from '../common/formStyles';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';

const box = 'rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6';
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Sportech Fitness, piece F15: mark a programme as paid, see who has what, and the online payments with refunds. */
export const FitnessPaymentsSection: React.FC = () => {
  const [paid, setPaid] = useState<FitnessProgramme[] | null>(null);
  const [people, setPeople] = useState<FitnessAccess[]>([]);
  const [use, setUse] = useState<AccessUse[]>([]);
  const [loadError, setLoadError] = useState('');
  const [programme, setProgramme] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [ask, setAsk] = useState<FitnessAccess | null>(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [programmes, access] = await Promise.all([fitnessProgrammesService.list(), fitnessAccessService.list()]);
      setPeople(access);
      // Only extra information: the page works without it.
      setUse(await fitnessAccessService.use().catch(() => []));
      setPaid(programmes.filter((p) => p.priceUgx > 0));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'This could not be loaded.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const rule = (u: AccessUse | undefined) => (u ? refundFacts(u.openedAt, u.trainingDays, new Date()).text : null);

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    setNote(null);
    try {
      setNote({ ok: true, text: await work() });
      await load();
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'This did not work. Please try again.' });
    } finally {
      setBusy(false);
    }
  };
  const give = (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = paid?.find((p) => p.id === programme);
    if (!chosen) return setNote({ ok: false, text: 'Please choose a programme.' });
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setNote({ ok: false, text: 'Please enter the email address of the Sportech account.' });
    void run(async () => {
      await fitnessAccessService.give(chosen.id, email);
      setEmail('');
      return `“${chosen.name}” is open for ${email.trim()}.`;
    });
  };

  return (
    <div className="space-y-5">
      {loadError ? (
        <section role="alert" className={`${box} text-center`}><p className="text-[14px]">{loadError}</p><button type="button" onClick={() => void load()} className="btn-primary mt-4 min-h-[44px] px-5 text-[14px]">Try again</button></section>
      ) : !paid ? <section role="status" className={`${box} text-[14px] text-[#5E6168]`}>Loading…</section> : (
        <section className={`${box} space-y-4`}>
          <div>
            <h3 className="text-[17px] font-bold text-black">Mark as paid</h3>
            <p className="mt-1 text-[14px] text-[#5E6168]">When someone paid in another way, for example in cash, open the programme here. For a child, use the email address of the child.</p>
          </div>
          {paid.length === 0 ? <p className="rounded-[12px] bg-[#F7F7F2] p-3 text-[14px]">There is no paid programme yet. Set a price under Programmes.</p> : (
            <form onSubmit={give} noValidate className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div>
                <label htmlFor="fa-programme" className={fieldLabel}>Programme</label>
                <select id="fa-programme" value={programme} onChange={(e) => setProgramme(e.target.value)} className={fieldSelect()}><option value="">Choose…</option>{paid.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatUGX(p.priceUgx)})</option>)}</select>
              </div>
              <div>
                <label htmlFor="fa-email" className={fieldLabel}>Email address of the account</label>
                <input id="fa-email" type="email" autoComplete="off" value={email} maxLength={200} onChange={(e) => setEmail(e.target.value)} className={fieldInput()} />
              </div>
              <button type="submit" disabled={busy} className="btn-primary min-h-[46px] gap-2 px-5 text-[14px] disabled:opacity-60"><UserCheck className="h-4 w-4" aria-hidden="true" />{busy ? 'One moment…' : 'Mark as paid'}</button>
            </form>
          )}
          {note && <p role={note.ok ? 'status' : 'alert'} className={`rounded-[12px] p-3 text-[14px] font-medium ${note.ok ? 'bg-[#E7F3EC] text-[#0B5A2C]' : 'bg-[#FBE9EA] text-[#A5131D]'}`}>{note.text}</p>}
          <div>
            <h4 className="text-[15px] font-bold text-black">People with a paid programme ({people.length})</h4>
            {people.length === 0 ? <p className="mt-1 text-[14px] text-[#5E6168]">Nobody yet.</p> : (
              <ul className="mt-2 max-h-[480px] divide-y divide-[#EDEDE8] overflow-y-auto">
                {people.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                    <div className="min-w-0"><p className="break-words font-semibold text-black">{a.programme}</p><p className="break-all text-black">{a.name ? `${a.name} · ` : ''}{a.email}</p><p className="text-[13px] text-[#5E6168]">{ACCESS_SOURCES[a.source]}{a.givenBy ? ` by ${a.givenBy}` : ''}, {day(a.at)}</p>{a.source === 'admin' && <p className="text-[13px] text-[#5E6168]">{rule(use.find((u) => u.accessId === a.id))}</p>}</div>
                    {a.source === 'admin' && <button type="button" disabled={busy} onClick={() => setAsk(a)} aria-label={`Close ${a.programme} for ${a.email}`} className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border border-[#D21F2B]/40 text-[#D21F2B] hover:bg-[#FBE9EA]"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
      <p className="rounded-2xl border border-[#C9D6FF] bg-[#EEF2FF] p-4 text-[14px] leading-relaxed text-black"><strong>Your refund rule, as buyers read it:</strong> {REFUND_RULE} A payment that opened nothing new is always refunded.</p>
      <AdminPaymentsPanel service="fitness" noteFor={(id) => rule(use.find((u) => u.paymentId === id))} />
      <ConfirmDialogModal
        isOpen={ask !== null}
        serviceName="Sportech Fitness"
        title="Close this programme for this person?"
        message={ask ? `“${ask.programme}” closes for ${ask.email}. You can mark it as paid again later.` : ''}
        confirmLabel="Close it"
        isProcessing={busy}
        onConfirm={() => { if (ask) void run(async () => { await fitnessAccessService.take(ask.id); return `“${ask.programme}” is closed for ${ask.email}.`; }).then(() => setAsk(null)); }}
        onClose={() => setAsk(null)}
      />
    </div>
  );
};
