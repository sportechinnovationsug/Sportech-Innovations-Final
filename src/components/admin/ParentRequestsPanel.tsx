import React, { useCallback, useEffect, useState } from 'react';
import { closeChildAccount, consentMessage, decideParentRequest, listParentRequests, type ParentRequestRow } from '../../services/parentConsentService';

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Kampala' }) : '';

/** Parents who agreed and wait for Sportech's call (task 10.5b). Super admin and Education admins only. */
export const ParentRequestsPanel: React.FC<{ hideWhenEmpty?: boolean }> = ({ hideWhenEmpty = false }) => {
  const [rows, setRows] = useState<ParentRequestRow[] | null>(null);
  const [phoned, setPhoned] = useState<Record<string, boolean>>({});
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listParentRequests());
    } catch (err) {
      setRows([]);
      setError(consentMessage(err, 'The requests could not be loaded.'));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      setAsking(null);
      await load();
    } catch (err) {
      setError(consentMessage(err, 'This could not be saved. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const decide = (id: string, approve: boolean) => act(() => decideParentRequest(id, approve, Boolean(phoned[id])));

  if (!rows) return hideWhenEmpty ? null : <p className="text-sm text-slate-500">Loading…</p>;
  const waiting = rows.filter((r) => r.status === 'waiting');
  const approved = rows.filter((r) => r.status === 'approved');
  const closed = rows.filter((r) => r.status === 'closed');
  if (hideWhenEmpty && rows.length === 0) return null;

  return (
    <section aria-label="Parent requests" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Parent requests ({waiting.length} waiting)</h2>
        <p className="text-sm text-slate-600">Phone the parent, check that they really are the parent or guardian, then decide. Requests are deleted after 30 days without a decision.</p>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}
      {waiting.length === 0 && <p className="text-sm text-slate-500">Nobody is waiting.</p>}
      {waiting.map((r) => (
        <article key={r.id} className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm text-slate-700">
          <div>
            <p className="font-bold text-slate-900">{r.parent_name} <span className="font-normal text-slate-500">({r.relationship})</span></p>
            <p><a href={`tel:${r.parent_phone.replace(/\s/g, '')}`} className="font-semibold text-[#245BFF] underline underline-offset-4">{r.parent_phone}</a></p>
            <p className="break-all text-slate-500">{r.parent_email}</p>
          </div>
          <p>Child: <strong className="text-slate-900">{r.child_name}</strong>, {r.child_age} years. Messages in chats: {r.allow_chat ? 'allowed' : 'not allowed'}. Agreed on {day(r.consented_at)}.</p>
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={Boolean(phoned[r.id])} onChange={(e) => setPhoned((p) => ({ ...p, [r.id]: e.target.checked }))} className="mt-0.5 h-5 w-5 shrink-0" />
            <span>I phoned this number and spoke to the parent or guardian.</span>
          </label>
          {asking === r.id ? (
            <div className="space-y-2 rounded-xl bg-red-50 p-3">
              <p className="text-red-800">Refuse this request? The child&rsquo;s details are deleted and the parent gets an email.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => setAsking(null)} className="btn-secondary min-h-[42px] px-4 text-sm">Keep it</button>
                <button type="button" disabled={busy} onClick={() => void decide(r.id, false)} className="min-h-[42px] rounded-xl bg-[#D92D20] px-4 text-sm font-semibold text-white">Yes, refuse</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy || !phoned[r.id]} onClick={() => void decide(r.id, true)} className="btn-primary min-h-[42px] px-4 text-sm disabled:opacity-50">Approve</button>
              <button type="button" disabled={busy} onClick={() => setAsking(r.id)} className="btn-secondary min-h-[42px] px-4 text-sm">Refuse</button>
            </div>
          )}
        </article>
      ))}
      {approved.length > 0 && (
        <details className="text-sm text-slate-700">
          <summary className="cursor-pointer font-semibold text-slate-900">Approved children ({approved.length})</summary>
          <ul className="mt-2 divide-y divide-slate-100">
            {approved.map((r) => (
              <li key={r.id} className="space-y-2 py-3">
                <p>{r.child_name}, {r.child_age}. {r.relationship === 'parent' ? 'Parent' : 'Guardian'}: {r.parent_name}, {r.parent_phone}. Approved {day(r.decided_at)}, until {day(r.valid_until)}.</p>
                {asking === r.id ? (
                  <div className="space-y-2 rounded-xl bg-red-50 p-3">
                    <p className="text-red-800">Close this account? Do this only when the parent asked for it. The child can no longer sign in, and everything is deleted after 30 days.</p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy} onClick={() => setAsking(null)} className="btn-secondary min-h-[42px] px-4 text-sm">Keep it</button>
                      <button type="button" disabled={busy} onClick={() => void act(() => closeChildAccount(r.id))} className="min-h-[42px] rounded-xl bg-[#D92D20] px-4 text-sm font-semibold text-white">Yes, close</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" disabled={busy} onClick={() => setAsking(r.id)} className="btn-secondary min-h-[42px] px-4 text-sm">Close for the parent</button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {closed.length > 0 && (
        <details className="text-sm text-slate-700">
          <summary className="cursor-pointer font-semibold text-slate-900">Closed ({closed.length})</summary>
          <ul className="mt-2 divide-y divide-slate-100">
            {closed.map((r) => <li key={r.id} className="py-2">{r.child_name}, {r.child_age}. Deleted on {day(r.delete_on)}. The parent can open it again until then.</li>)}
          </ul>
        </details>
      )}
    </section>
  );
};
