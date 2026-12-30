import React, { useCallback, useEffect, useState } from 'react';
import { Trash2, UserCheck } from 'lucide-react';
import { ACCESS_SOURCES, fitnessAccessService, type AccessUse, type FitnessAccess } from '../../services/fitness/fitnessAccessService';
import { fitnessProgrammesService, type FitnessProgramme } from '../../services/fitness/fitnessProgrammesService';
import { REFUND_RULE, refundFacts } from '../../services/fitness/refundRule';
import { formatUGX } from '../../services/shop/shopFormat';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { AdminHead, AdminNotice, AdminRefresh, AdminWaiting, adminCard, adminIconRed, adminPrimary, fieldInput, fieldLabel, fieldSelect, type AdminNote } from './fitnessAdminUi';
import { AdminPaymentsPanel } from './AdminPaymentsPanel';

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
  const [note, setNote] = useState<AdminNote>(null);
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
    <div className="space-y-6">
      <AdminHead title="Payments and Access" text="Mark programmes as paid, see who has a paid programme, and manage online payments and refunds."><AdminRefresh onClick={() => void load()} /></AdminHead>
      {loadError || !paid ? <AdminWaiting error={loadError} text="Loading…" onRetry={() => void load()} /> : (
        <section className={adminCard}>
          <div>
            <h3 className="text-base font-bold text-slate-900">Mark as paid</h3>
            <p className="mt-1 text-xs text-slate-500">When someone paid in another way, for example in cash, open the programme here. For a child, use the email address of the child.</p>
          </div>
          {paid.length === 0 ? <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">There is no paid programme yet. Set a price under Programmes.</p> : (
            <form onSubmit={give} noValidate className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div>
                <label htmlFor="fa-programme" className={fieldLabel}>Programme</label>
                <select id="fa-programme" value={programme} onChange={(e) => setProgramme(e.target.value)} className={fieldSelect()}><option value="">Choose…</option>{paid.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatUGX(p.priceUgx)})</option>)}</select>
              </div>
              <div>
                <label htmlFor="fa-email" className={fieldLabel}>Email address of the account</label>
                <input id="fa-email" type="email" autoComplete="off" value={email} maxLength={200} onChange={(e) => setEmail(e.target.value)} className={fieldInput()} />
              </div>
              <button type="submit" disabled={busy} className={adminPrimary}><UserCheck className="h-4 w-4" aria-hidden="true" />{busy ? 'One moment…' : 'Mark as paid'}</button>
            </form>
          )}
          <AdminNotice note={note} onClose={() => setNote(null)} />
          <div>
            <h4 className="text-xs font-bold text-slate-900">People with a paid programme ({people.length})</h4>
            {people.length === 0 ? <p className="mt-1 text-xs text-slate-500">Nobody yet.</p> : (
              <ul className="mt-2 max-h-[480px] divide-y divide-slate-100 overflow-y-auto">
                {people.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="min-w-0"><p className="break-words font-semibold text-slate-900">{a.programme}</p><p className="break-all text-slate-900">{a.name ? `${a.name} · ` : ''}{a.email}</p><p className="text-xs text-slate-500">{ACCESS_SOURCES[a.source]}{a.givenBy ? ` by ${a.givenBy}` : ''}, {day(a.at)}</p>{a.source === 'admin' && <p className="text-xs text-slate-500">{rule(use.find((u) => u.accessId === a.id))}</p>}</div>
                    {a.source === 'admin' && <button type="button" disabled={busy} onClick={() => setAsk(a)} aria-label={`Close ${a.programme} for ${a.email}`} className={adminIconRed}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
      <p className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs leading-relaxed text-slate-900"><strong>Your refund rule, as buyers read it:</strong> {REFUND_RULE} A payment that opened nothing new is always refunded.</p>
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
