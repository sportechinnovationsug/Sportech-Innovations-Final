import React, { useCallback, useEffect, useState } from 'react';
import { Download, Mail, Trash2 } from 'lucide-react';
import {
  updatesSignupsService,
  updatesSignupsToCsv,
  UPDATES_SERVICE_LABEL,
  type UpdatesService,
  type UpdatesSignup,
} from '../../services/updatesSignupsService';

/** Admin list of footer "updates" sign-ups for one service (task 7.5). */
export const UpdatesSignupsPanel: React.FC<{ service: UpdatesService }> = ({ service }) => {
  const [rows, setRows] = useState<UpdatesSignup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const label = UPDATES_SERVICE_LABEL[service];

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await updatesSignupsService.list(service));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the sign-ups.');
    } finally {
      setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async (row: UpdatesSignup) => {
    if (!window.confirm(`Remove ${row.email} from ${label} updates?`)) return;
    try {
      await updatesSignupsService.remove(row.id);
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      setNotice(`${row.email} was removed.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not remove this sign-up.');
    }
  };

  const download = () => {
    const blob = new Blob(['\ufeff' + updatesSignupsToCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${service}-updates-signups.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-labelledby="updates-signups-heading" className="space-y-3 pt-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="updates-signups-heading" className="text-lg font-bold text-slate-900">
            Updates sign-ups
          </h2>
          <p className="text-xs text-slate-500">
            People who asked for {label} updates in the footer form. No emails are sent yet.
          </p>
        </div>
        <button
          type="button"
          onClick={download}
          disabled={rows.length === 0}
          className="h-9 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <Download className="w-3.5 h-3.5" /> Download spreadsheet (CSV)
        </button>
      </div>

      {notice && (
        <p role="status" className="text-xs text-emerald-700">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-xs text-slate-500">Loading sign-ups…</p>
      ) : rows.length === 0 ? (
        <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
          No one has signed up for {label} updates yet.
        </div>
      ) : (
        <>
          <p className="text-xs text-slate-600">
            {rows.length} {rows.length === 1 ? 'person' : 'people'} signed up
          </p>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                <Mail className="w-4 h-4 text-[#245BFF] shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900 min-w-0 wrap-anywhere">{r.email}</p>
                  <p className="text-[11px] text-slate-500">
                    {new Date(r.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
                    {r.isMember ? ' · Sportech member' : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void remove(r)}
                  aria-label={`Remove ${r.email}`}
                  className="w-8 h-8 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};
