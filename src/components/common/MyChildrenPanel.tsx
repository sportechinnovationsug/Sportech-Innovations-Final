import React, { useCallback, useEffect, useState } from 'react';
import { fitnessHealthService, type ChildFitness } from '../../services/fitness/fitnessHealthService';
import { closeChildAccount, consentMessage, myChildren, renewChild, setChildChat, type ChildRow } from '../../services/parentConsentService';
import { ChildFitnessPart } from '../fitness/ChildFitnessPart';

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kampala' }) : '';

/** A parent's view of the accounts they gave permission for (task 10.5c). */
export const MyChildrenPanel: React.FC<{ hideWhenEmpty?: boolean }> = ({ hideWhenEmpty = false }) => {
  const [fitness, setFitness] = useState<ChildFitness[]>([]);
  const [rows, setRows] = useState<ChildRow[] | null>(null);
  const [asking, setAsking] = useState<{ id: string; what: 'close' | 'renew' } | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFitness = useCallback(async () => {
    // Fitness is an extra here: without it, the rest of the panel works as always.
    setFitness(await fitnessHealthService.children().catch(() => []));
  }, []);
  const load = useCallback(async () => {
    try {
      const children = await myChildren();
      setRows(children);
      if (children.some((c) => c.status === 'approved' && c.has_account)) void loadFitness();
    } catch {
      setRows([]);
      if (!hideWhenEmpty) setError('This could not be loaded. Please try again.');
    }
  }, [hideWhenEmpty, loadFitness]);
  useEffect(() => void load(), [load]);

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setAsking(null);
      await load();
    } catch (err) {
      setError(consentMessage(err, 'This did not work. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  const ask = (id: string, what: 'close' | 'renew') => {
    setAgreed(false);
    setError(null);
    setAsking({ id, what });
  };

  if (!rows) return hideWhenEmpty ? null : <p className="text-sm text-slate-500">Loading…</p>;
  if (hideWhenEmpty && rows.length === 0) return null;

  return (
    <section aria-label="My children" className="space-y-3 text-sm leading-relaxed text-slate-700">
      <h2 className="text-lg font-bold text-black">My children</h2>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}
      {rows.length === 0 && <p>There is no child&rsquo;s account that you gave permission for.</p>}
      {rows.map((r) => {
        const closed = r.status === 'closed';
        const waiting = r.status === 'waiting';
        const inFitness = r.status === 'approved' ? fitness.find((f) => f.id === r.id) : undefined;
        return (
          <article key={r.id} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div>
              <p className="font-bold text-black">{r.child_name}</p>
              <p className="break-all text-[13px] text-slate-500">Born {day(`${r.child_birth_date}T12:00:00Z`)} · {r.child_email}</p>
            </div>
            {waiting && <p>Sportech will phone you before this account can open.</p>}
            {!waiting && !closed && (
              <p>
                You agreed on {day(r.consented_at)}. Your permission lasts until <strong className="text-black">{day(r.valid_until)}</strong>.
                {!r.has_account && ' The child has not created the account yet.'}
              </p>
            )}
            {closed && (
              <p>
                <strong className="text-black">This account is closed.</strong> Everything about the child is deleted on {day(r.delete_on)}.
              </p>
            )}
            {r.status === 'approved' && (
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" checked={r.allow_chat} disabled={busy} onChange={(e) => void act(() => setChildChat(r.id, e.target.checked))} className="mt-0.5 h-5 w-5 shrink-0" />
                <span>The child may write messages in Podcast chats and live classes. Other people can read them.</span>
              </label>
            )}
            {inFitness && <ChildFitnessPart child={inFitness} name={r.child_name} onChanged={loadFitness} />}
            {asking?.id === r.id && asking.what === 'close' && (
              <div className="space-y-2 rounded-xl bg-red-50 p-3 text-red-800">
                <p>
                  {waiting
                    ? 'Withdraw this request? The child’s details are deleted at once.'
                    : 'Withdraw your permission? The account closes at once. After 30 days everything is deleted, also results and certificates.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy} onClick={() => setAsking(null)} className="btn-secondary min-h-[44px] px-4 text-sm">Keep it</button>
                  <button type="button" disabled={busy} onClick={() => void act(() => closeChildAccount(r.id))} className="min-h-[44px] rounded-xl bg-[#D92D20] px-4 text-sm font-semibold text-white">Yes, withdraw</button>
                </div>
              </div>
            )}
            {asking?.id === r.id && asking.what === 'renew' && (
              <div className="space-y-3 rounded-xl border border-[#E6E6E0] bg-[#F5F5F0] p-3">
                <label className="flex cursor-pointer items-start gap-3">
                  <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
                  <span>I am the parent or legal guardian, and I agree for one more year that Sportech keeps and uses the details of this child, as the Privacy Policy explains.</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy || !agreed} onClick={() => void act(() => renewChild(r.id, agreed))} className="btn-primary min-h-[44px] px-4 text-sm disabled:opacity-50">I agree</button>
                  <button type="button" disabled={busy} onClick={() => setAsking(null)} className="btn-secondary min-h-[44px] px-4 text-sm">Not now</button>
                </div>
              </div>
            )}
            {asking?.id !== r.id && (
              <div className="flex flex-wrap gap-2">
                {(r.renew_now || r.may_reopen) && (
                  <button type="button" onClick={() => ask(r.id, 'renew')} className="btn-primary min-h-[44px] px-4 text-sm">{closed ? 'Open the account again' : 'Renew for one more year'}</button>
                )}
                {!closed && <button type="button" onClick={() => ask(r.id, 'close')} className="btn-secondary min-h-[44px] px-4 text-sm">{waiting ? 'Withdraw this request' : 'Withdraw my permission'}</button>}
              </div>
            )}
          </article>
        );
      })}
      {rows.length > 0 && <p className="text-[13px] text-slate-500">Is a detail wrong? Write to sportechinnovationsug@gmail.com and we correct it.</p>}
    </section>
  );
};
