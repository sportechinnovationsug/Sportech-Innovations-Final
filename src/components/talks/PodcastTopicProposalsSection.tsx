import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Lightbulb, Loader2, Send, XCircle } from 'lucide-react';
import type { PodcastCategory } from '../../types';
import { podcastTeamService } from '../../services/podcastTeamService';
import {
  TOPIC_STATUS_LABELS,
  podcastTopicService,
  type PodcastTopicProposal,
  type TopicProposalInput,
  type TopicProposalStatus,
} from '../../services/podcastTopicService';

const CATEGORY_LABEL: Record<PodcastCategory, string> = {
  tech: 'Tech',
  sports: 'Sports',
  sports_tech: 'Sports Tech',
};

const fieldClass =
  'w-full min-h-[44px] rounded-xl border border-black/15 bg-white px-3 py-2 text-base sm:text-sm text-black outline-none focus-visible:border-[#245BFF] focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30';

const primaryBtn =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#245BFF] px-5 text-sm font-bold text-white transition-colors hover:bg-[#1B47D6] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40';

const secondaryBtn =
  'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-black/15 bg-white px-4 text-sm font-bold text-black transition-colors hover:border-black/30 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30';

const formatDate = (value: string | null) => {
  if (!value) return '';
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const StatusBadge: React.FC<{ status: TopicProposalStatus }> = ({ status }) => {
  const styles: Record<TopicProposalStatus, string> = {
    pending: 'bg-black/5 text-black/70',
    approved: 'bg-[#12B76A]/10 text-[#067647]',
    rejected: 'bg-[#D92D20]/10 text-[#B42318]',
  };
  const Icon = status === 'approved' ? CheckCircle2 : status === 'rejected' ? XCircle : Clock;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${styles[status]}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {TOPIC_STATUS_LABELS[status]}
    </span>
  );
};

const Notice: React.FC<{ message: { kind: 'ok' | 'error'; text: string } | null }> = ({ message }) =>
  message ? (
    <p
      role={message.kind === 'error' ? 'alert' : 'status'}
      className={`rounded-xl border px-3 py-2 text-sm ${
        message.kind === 'error'
          ? 'border-[#D92D20]/30 bg-[#D92D20]/5 text-[#B42318]'
          : 'border-[#12B76A]/30 bg-[#12B76A]/5 text-[#067647]'
      }`}
    >
      {message.text}
    </p>
  ) : null;

type ProposalForm = Omit<TopicProposalInput, 'category'> & { category: PodcastCategory | '' };

const emptyForm = (category: PodcastCategory | ''): ProposalForm => ({
  title: '',
  category,
  summary: '',
  plannedGuests: '',
  plannedDate: '',
});

/** A Podcast team member proposes topics and follows the decisions. */
export const MemberTopicProposals: React.FC<{ userId: string }> = ({ userId }) => {
  const [categories, setCategories] = useState<PodcastCategory[]>([]);
  const [proposals, setProposals] = useState<PodcastTopicProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm(''));
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [member, rows] = await Promise.all([
        podcastTeamService.getMembership(userId),
        podcastTopicService.listProposals(),
      ]);
      const cats = member?.categories ?? [];
      setCategories(cats);
      setProposals(rows);
      setForm((f) => (f.category ? f : { ...f, category: cats[0] ?? '' }));
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Your proposals could not be loaded.' });
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm(categories[0] ?? ''));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.category) return;
    if (form.title.trim().length < 3 || form.summary.trim().length < 10) {
      setMessage({ kind: 'error', text: 'Please give a title of at least 3 characters and a summary of at least 10 characters.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const input = { ...form, category: form.category as PodcastCategory };
      if (editingId) {
        await podcastTopicService.update(editingId, input);
        setMessage({ kind: 'ok', text: 'Your changes were saved. The proposal is still waiting for a decision.' });
      } else {
        await podcastTopicService.propose(userId, input);
        setMessage({ kind: 'ok', text: 'Your topic was sent to the Podcast admin for approval.' });
      }
      resetForm();
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'The proposal could not be saved.' });
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async (p: PodcastTopicProposal) => {
    if (!window.confirm(`Withdraw "${p.title}"?`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await podcastTopicService.remove(p.id);
      if (editingId === p.id) resetForm();
      setMessage({ kind: 'ok', text: 'The proposal was withdrawn.' });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not withdraw.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="topic-proposals-heading" className="space-y-5">
      <div className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black text-white">
            <Lightbulb className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="topic-proposals-heading" className="text-lg font-bold text-black">
              {editingId ? 'Change your topic proposal' : 'Propose a topic'}
            </h2>
            <p className="mt-1 text-sm text-black/65">
              A Podcast admin approves each topic before you prepare the episode. You can propose topics in your
              categories: {categories.length ? categories.map((c) => CATEGORY_LABEL[c]).join(', ') : '…'}.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <Notice message={message} />
        </div>

        <form onSubmit={submit} className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label htmlFor="topic-title" className="mb-1 block text-sm font-semibold text-black">
              Topic title
            </label>
            <input
              id="topic-title"
              className={fieldClass}
              maxLength={160}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="For example: How grassroots clubs use match data"
            />
          </div>
          <div>
            <label htmlFor="topic-category" className="mb-1 block text-sm font-semibold text-black">
              Category
            </label>
            <select
              id="topic-category"
              className={fieldClass}
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as PodcastCategory }))}
              disabled={!categories.length}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="topic-date" className="mb-1 block text-sm font-semibold text-black">
              Planned recording date <span className="font-normal text-black/50">(optional)</span>
            </label>
            <input
              id="topic-date"
              type="date"
              className={fieldClass}
              value={form.plannedDate || ''}
              onChange={(e) => setForm((f) => ({ ...f, plannedDate: e.target.value }))}
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="topic-summary" className="mb-1 block text-sm font-semibold text-black">
              Summary
            </label>
            <textarea
              id="topic-summary"
              rows={4}
              maxLength={2000}
              className={fieldClass}
              value={form.summary}
              onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
              placeholder="What will the episode cover, and why does it matter to listeners?"
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="topic-guests" className="mb-1 block text-sm font-semibold text-black">
              Planned guests <span className="font-normal text-black/50">(optional)</span>
            </label>
            <input
              id="topic-guests"
              className={fieldClass}
              maxLength={500}
              value={form.plannedGuests || ''}
              onChange={(e) => setForm((f) => ({ ...f, plannedGuests: e.target.value }))}
              placeholder="Names and roles"
            />
          </div>
          <div className="md:col-span-2 flex flex-wrap gap-2">
            <button type="submit" className={primaryBtn} disabled={busy || loading || !categories.length}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {editingId ? 'Save changes' : 'Send for approval'}
            </button>
            {editingId && (
              <button type="button" className={secondaryBtn} onClick={resetForm} disabled={busy}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6">
        <h3 className="text-base font-bold text-black">Your proposals</h3>
        {loading ? (
          <div className="mt-4 h-20 animate-pulse rounded-xl bg-black/5" aria-busy="true" aria-label="Loading your proposals" />
        ) : proposals.length === 0 ? (
          <p className="mt-3 text-sm text-black/60">You haven't proposed any topics yet.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {proposals.map((p) => (
              <li key={p.id} className="rounded-xl border border-black/10 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-black">{p.title}</p>
                    <p className="text-sm text-black/60">
                      {CATEGORY_LABEL[p.category]}
                      {p.plannedDate ? ` · planned for ${formatDate(p.plannedDate)}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <p className="mt-2 whitespace-pre-line text-sm text-black/80">{p.summary}</p>
                {p.plannedGuests && <p className="mt-1 text-sm text-black/60">Guests: {p.plannedGuests}</p>}
                {p.adminNote && (
                  <p className="mt-3 rounded-lg bg-[#FAFAF7] px-3 py-2 text-sm text-black/80">
                    <span className="font-semibold">Note from the Podcast admin:</span> {p.adminNote}
                  </p>
                )}
                {p.status === 'pending' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={secondaryBtn}
                      disabled={busy}
                      onClick={() => {
                        setEditingId(p.id);
                        setForm({
                          title: p.title,
                          category: p.category,
                          summary: p.summary,
                          plannedGuests: p.plannedGuests,
                          plannedDate: p.plannedDate || '',
                        });
                        document.getElementById('topic-proposals-heading')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                    >
                      Change
                    </button>
                    <button type="button" className={secondaryBtn} disabled={busy} onClick={() => void withdraw(p)}>
                      Withdraw
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

/** A Podcast admin reviews every topic proposal and decides with a note. */
export const AdminTopicProposals: React.FC = () => {
  const [proposals, setProposals] = useState<PodcastTopicProposal[]>([]);
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<TopicProposalStatus | 'all'>('pending');
  const [categoryFilter, setCategoryFilter] = useState<PodcastCategory | 'all'>('all');
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, staff] = await Promise.all([
        podcastTopicService.listProposals(),
        podcastTeamService.listStaffAccounts().catch(() => []),
      ]);
      setProposals(rows);
      setNames(new Map(staff.map((s) => [s.id, s.displayName])));
      setNotes(Object.fromEntries(rows.map((r) => [r.id, r.adminNote])));
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Proposals could not be loaded.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(
    () =>
      proposals.filter(
        (p) => (statusFilter === 'all' || p.status === statusFilter) && (categoryFilter === 'all' || p.category === categoryFilter),
      ),
    [proposals, statusFilter, categoryFilter],
  );
  const waiting = proposals.filter((p) => p.status === 'pending').length;

  const decide = async (p: PodcastTopicProposal, status: TopicProposalStatus) => {
    const note = notes[p.id] ?? '';
    if (status === 'rejected' && !note.trim()) {
      setMessage({ kind: 'error', text: 'Please add a short note saying why the topic is not approved.' });
      return;
    }
    setBusyId(p.id);
    setMessage(null);
    try {
      await podcastTopicService.decide(p.id, status, note);
      setMessage({
        kind: 'ok',
        text:
          status === 'approved'
            ? `"${p.title}" was approved.`
            : status === 'rejected'
              ? `"${p.title}" was not approved. The team member will see your note.`
              : `"${p.title}" is waiting for a decision again.`,
      });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not save the decision.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-labelledby="admin-topics-heading" className="rounded-2xl border border-black/10 bg-white p-5 sm:p-6 space-y-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-black text-white">
          <Lightbulb className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <h2 id="admin-topics-heading" className="text-lg font-bold text-black">
            Topic proposals {loading ? '' : `(${waiting} waiting)`}
          </h2>
          <p className="mt-1 text-sm text-black/65">
            Podcast team members propose topics in their categories. Approve them, or say why not; they see your note.
          </p>
        </div>
      </div>

      <Notice message={message} />

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="topics-status" className="mb-1 block text-sm font-semibold text-black">
            Show
          </label>
          <select
            id="topics-status"
            className={fieldClass}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as TopicProposalStatus | 'all')}
          >
            <option value="pending">Waiting for a decision</option>
            <option value="approved">Approved</option>
            <option value="rejected">Not approved</option>
            <option value="all">All proposals</option>
          </select>
        </div>
        <div>
          <label htmlFor="topics-category" className="mb-1 block text-sm font-semibold text-black">
            Category
          </label>
          <select
            id="topics-category"
            className={fieldClass}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as PodcastCategory | 'all')}
          >
            <option value="all">All categories</option>
            {(Object.keys(CATEGORY_LABEL) as PodcastCategory[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-24 animate-pulse rounded-xl bg-black/5" aria-busy="true" aria-label="Loading proposals" />
      ) : visible.length === 0 ? (
        <p className="text-sm text-black/60">
          {proposals.length === 0 ? 'No topics have been proposed yet.' : 'No proposals match these filters.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {visible.map((p) => (
            <li key={p.id} className="rounded-xl border border-black/10 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-black">{p.title}</p>
                  <p className="text-sm text-black/60">
                    {names.get(p.proposedBy) || 'Team member'} · {CATEGORY_LABEL[p.category]}
                    {p.plannedDate ? ` · planned for ${formatDate(p.plannedDate)}` : ''}
                  </p>
                </div>
                <StatusBadge status={p.status} />
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-black/80">{p.summary}</p>
              {p.plannedGuests && <p className="mt-1 text-sm text-black/60">Guests: {p.plannedGuests}</p>}
              <div className="mt-3">
                <label htmlFor={`note-${p.id}`} className="mb-1 block text-sm font-semibold text-black">
                  Note to the team member {p.status === 'pending' ? <span className="font-normal text-black/50">(needed if not approved)</span> : null}
                </label>
                <textarea
                  id={`note-${p.id}`}
                  rows={2}
                  maxLength={1000}
                  className={fieldClass}
                  value={notes[p.id] ?? ''}
                  onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {p.status !== 'approved' && (
                  <button type="button" className={primaryBtn} disabled={busyId !== null} onClick={() => void decide(p, 'approved')}>
                    {busyId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                    Approve
                  </button>
                )}
                {p.status !== 'rejected' && (
                  <button
                    type="button"
                    className={`${secondaryBtn} text-[#B42318]`}
                    disabled={busyId !== null}
                    onClick={() => void decide(p, 'rejected')}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Don't approve
                  </button>
                )}
                {p.status !== 'pending' && (
                  <button type="button" className={secondaryBtn} disabled={busyId !== null} onClick={() => void decide(p, 'pending')}>
                    Reopen
                  </button>
                )}
              </div>
              {p.decidedAt && (
                <p className="mt-2 text-xs text-black/50">
                  Decided {formatDate(p.decidedAt)}
                  {p.decidedBy && names.get(p.decidedBy) ? ` by ${names.get(p.decidedBy)}` : ''}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
