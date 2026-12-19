import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Trash2, UserPlus, Users } from 'lucide-react';
import type { PodcastCategory } from '../../types';
import { PODCAST_CATEGORY_OPTIONS } from '../../utils/talkHelpers';
import {
  PODCAST_TEAM_ROLE_HELP,
  PODCAST_TEAM_ROLE_LABELS,
  podcastTeamService,
  type PodcastStaffAccount,
  type PodcastTeamMember,
  type PodcastTeamRole,
  type PodcastTeamStatus,
} from '../../services/podcastTeamService';

type Draft = { role: PodcastTeamRole; categories: PodcastCategory[]; status: PodcastTeamStatus };

const CATEGORY_LABEL: Record<PodcastCategory, string> = {
  tech: 'Tech',
  sports: 'Sports',
  sports_tech: 'Sports Tech',
};

const fieldClass =
  'w-full min-h-[44px] rounded-xl border border-black/15 bg-white px-3 text-base sm:text-sm text-black outline-none focus-visible:border-[#245BFF] focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30';

const CategoryPicker: React.FC<{
  value: PodcastCategory[];
  onChange: (next: PodcastCategory[]) => void;
  idPrefix: string;
}> = ({ value, onChange, idPrefix }) => (
  <fieldset className="flex flex-wrap gap-2">
    <legend className="sr-only">Podcast categories</legend>
    {PODCAST_CATEGORY_OPTIONS.map((c) => {
      const checked = value.includes(c.id);
      return (
        <label
          key={c.id}
          htmlFor={`${idPrefix}-${c.id}`}
          className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors ${
            checked ? 'border-[#245BFF] bg-[#245BFF]/10 text-black' : 'border-black/15 bg-white text-black/70 hover:border-black/30'
          }`}
        >
          <input
            id={`${idPrefix}-${c.id}`}
            type="checkbox"
            className="h-4 w-4 accent-[#245BFF]"
            checked={checked}
            onChange={() => onChange(checked ? value.filter((x) => x !== c.id) : [...value, c.id])}
          />
          {CATEGORY_LABEL[c.id]}
        </label>
      );
    })}
  </fieldset>
);

export const PodcastTeamSection: React.FC = () => {
  const [team, setTeam] = useState<PodcastTeamMember[]>([]);
  const [staff, setStaff] = useState<PodcastStaffAccount[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [newMember, setNewMember] = useState<{ id: string } & Draft>({
    id: '',
    role: 'host',
    categories: [],
    status: 'active',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [teamRows, staffRows] = await Promise.all([
        podcastTeamService.listTeam(),
        podcastTeamService.listStaffAccounts(),
      ]);
      setTeam(teamRows);
      setStaff(staffRows);
      setDrafts(
        Object.fromEntries(
          teamRows.map((m) => [m.id, { role: m.role, categories: m.categories, status: m.status }]),
        ),
      );
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'The Podcast team could not be loaded.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff]);
  const available = useMemo(() => staff.filter((s) => !team.some((m) => m.id === s.id)), [staff, team]);

  const save = async (id: string, draft: Draft, successText: string) => {
    setBusyId(id);
    setMessage(null);
    try {
      await podcastTeamService.saveMember({ id, ...draft });
      setMessage({ kind: 'ok', text: successText });
      await load();
      return true;
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not save.' });
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMember.id) {
      setMessage({ kind: 'error', text: 'Choose a staff account to add.' });
      return;
    }
    if (!newMember.categories.length) {
      setMessage({ kind: 'error', text: 'Choose at least one podcast category.' });
      return;
    }
    const name = staffById.get(newMember.id)?.displayName || 'The staff member';
    const ok = await save(
      newMember.id,
      { role: newMember.role, categories: newMember.categories, status: 'active' },
      `${name} is now on the Podcast team.`,
    );
    if (ok) setNewMember({ id: '', role: 'host', categories: [], status: 'active' });
  };

  const handleRemove = async (member: PodcastTeamMember) => {
    const name = staffById.get(member.id)?.displayName || 'this staff member';
    if (!window.confirm(`Take ${name} off the Podcast team? Their existing episodes stay.`)) return;
    setBusyId(member.id);
    setMessage(null);
    try {
      await podcastTeamService.removeMember(member.id);
      setMessage({ kind: 'ok', text: `${name} was taken off the Podcast team.` });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not remove.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-labelledby="podcast-team-heading" className="space-y-5">
      <div className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black text-white">
            <Users className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="podcast-team-heading" className="text-lg font-bold text-black">
              Podcast team
            </h2>
            <p className="mt-1 text-sm text-black/65">
              Only the people listed here can work on Sportech Podcast, and only while they are active. Give each one
              a role and the podcast categories they handle.
            </p>
          </div>
        </div>

        {message && (
          <p
            role={message.kind === 'error' ? 'alert' : 'status'}
            className={`mt-4 rounded-xl border px-3 py-2 text-sm ${
              message.kind === 'error' ? 'border-[#D92D20]/30 bg-[#D92D20]/5 text-[#B42318]' : 'border-[#12B76A]/30 bg-[#12B76A]/5 text-[#067647]'
            }`}
          >
            {message.text}
          </p>
        )}

        <form onSubmit={handleAdd} className="mt-5 grid gap-4 rounded-xl border border-black/10 bg-[#FAFAF7] p-4 md:grid-cols-2">
          <div className="md:col-span-2 flex items-center gap-2 text-sm font-bold text-black">
            <UserPlus className="h-4 w-4 text-[#245BFF]" aria-hidden="true" />
            Add a team member
          </div>
          <div>
            <label htmlFor="podcast-team-staff" className="mb-1 block text-sm font-semibold text-black">
              Staff account
            </label>
            <select
              id="podcast-team-staff"
              className={fieldClass}
              value={newMember.id}
              onChange={(e) => setNewMember((m) => ({ ...m, id: e.target.value }))}
              disabled={loading}
            >
              <option value="">{available.length ? 'Choose a staff account' : 'No other staff accounts'}</option>
              {available.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.displayName}
                  {s.email ? ` (${s.email})` : ''}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-black/55">New staff accounts are created in Admin accounts first.</p>
          </div>
          <div>
            <label htmlFor="podcast-team-role" className="mb-1 block text-sm font-semibold text-black">
              Role
            </label>
            <select
              id="podcast-team-role"
              className={fieldClass}
              value={newMember.role}
              onChange={(e) => setNewMember((m) => ({ ...m, role: e.target.value as PodcastTeamRole }))}
            >
              {(Object.keys(PODCAST_TEAM_ROLE_LABELS) as PodcastTeamRole[]).map((r) => (
                <option key={r} value={r}>
                  {PODCAST_TEAM_ROLE_LABELS[r]}: {PODCAST_TEAM_ROLE_HELP[r]}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <span className="mb-1 block text-sm font-semibold text-black">Podcast categories</span>
            <CategoryPicker
              idPrefix="podcast-team-new"
              value={newMember.categories}
              onChange={(categories) => setNewMember((m) => ({ ...m, categories }))}
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={busyId !== null || loading}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#245BFF] px-5 text-sm font-bold text-white transition-colors hover:bg-[#1B47D6] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
            >
              {busyId === newMember.id && newMember.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Add to Podcast team
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6">
        <h3 className="text-base font-bold text-black">
          Team members {loading ? '' : `(${team.length})`}
        </h3>
        {loading ? (
          <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading the Podcast team">
            {[0, 1].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl bg-black/5" />
            ))}
          </div>
        ) : team.length === 0 ? (
          <p className="mt-3 text-sm text-black/60">
            No one is on the Podcast team yet. Until you add someone, only Podcast admins can work on episodes.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {team.map((member) => {
              const person = staffById.get(member.id);
              const draft = drafts[member.id] || { role: member.role, categories: member.categories, status: member.status };
              const changed =
                draft.role !== member.role ||
                draft.status !== member.status ||
                [...draft.categories].sort().join() !== [...member.categories].sort().join();
              const setDraft = (patch: Partial<Draft>) =>
                setDrafts((d) => ({ ...d, [member.id]: { ...draft, ...patch } }));
              return (
                <li key={member.id} className="rounded-xl border border-black/10 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-black">{person?.displayName || 'Staff account'}</p>
                      {person?.email && <p className="text-sm text-black/60">{person.email}</p>}
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                        member.status === 'active' ? 'bg-[#12B76A]/10 text-[#067647]' : 'bg-black/5 text-black/60'
                      }`}
                    >
                      {member.status === 'active' ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <div>
                      <label htmlFor={`role-${member.id}`} className="mb-1 block text-sm font-semibold text-black">
                        Role
                      </label>
                      <select
                        id={`role-${member.id}`}
                        className={fieldClass}
                        value={draft.role}
                        onChange={(e) => setDraft({ role: e.target.value as PodcastTeamRole })}
                      >
                        {(Object.keys(PODCAST_TEAM_ROLE_LABELS) as PodcastTeamRole[]).map((r) => (
                          <option key={r} value={r}>
                            {PODCAST_TEAM_ROLE_LABELS[r]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`status-${member.id}`} className="mb-1 block text-sm font-semibold text-black">
                        Status
                      </label>
                      <select
                        id={`status-${member.id}`}
                        className={fieldClass}
                        value={draft.status}
                        onChange={(e) => setDraft({ status: e.target.value as PodcastTeamStatus })}
                      >
                        <option value="active">Active: can work on the Podcast</option>
                        <option value="paused">Paused: no Podcast access for now</option>
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <span className="mb-1 block text-sm font-semibold text-black">Podcast categories</span>
                      <CategoryPicker
                        idPrefix={`cat-${member.id}`}
                        value={draft.categories}
                        onChange={(categories) => setDraft({ categories })}
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={!changed || busyId !== null}
                      onClick={() =>
                        void save(member.id, draft, `Changes for ${person?.displayName || 'the team member'} were saved.`)
                      }
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#245BFF] px-4 text-sm font-bold text-white hover:bg-[#1B47D6] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
                    >
                      {busyId === member.id ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      Save changes
                    </button>
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void handleRemove(member)}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-black/15 bg-white px-4 text-sm font-bold text-[#B42318] hover:border-[#D92D20]/40 hover:bg-[#D92D20]/5 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#D92D20]/30"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Remove from team
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
};
