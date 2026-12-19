import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Film, Image as ImageIcon, Loader2, Mic, Undo2 } from 'lucide-react';
import type { PodcastCategory } from '../../types';
import { podcastReviewService, type PodcastReviewItem } from '../../services/podcastReviewService';

/**
 * Task 5.2c: the Podcast admin's review list. Team members send drafts here;
 * the admin publishes them or sends them back with a note. The database
 * (trigger `guard_podcast_review`) makes sure only a Podcast admin can publish.
 */

const CATEGORY_LABEL: Record<PodcastCategory, string> = {
  tech: 'Tech',
  sports: 'Sports',
  sports_tech: 'Sports Tech',
};

const KIND_LABEL = (item: PodcastReviewItem) =>
  item.kind === 'episode' ? 'Episode' : item.showcaseKind === 'upcoming_poster' ? 'Poster' : 'Highlight';

const KindIcon: React.FC<{ item: PodcastReviewItem }> = ({ item }) => {
  const Icon = item.kind === 'episode' ? Mic : item.showcaseKind === 'upcoming_poster' ? ImageIcon : Film;
  return <Icon className="h-4 w-4" aria-hidden="true" />;
};

const formatDate = (value: string | null) => {
  if (!value) return '';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

const primaryBtn =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#245BFF] px-4 text-sm font-bold text-white transition-colors hover:bg-[#1B47D6] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40';
const secondaryBtn =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-black/15 bg-white px-4 text-sm font-bold text-black transition-colors hover:border-black/30 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30';

export const PodcastReviewQueue: React.FC = () => {
  const [items, setItems] = useState<PodcastReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await podcastReviewService.listWaiting());
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not load the review list.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (item: PodcastReviewItem, action: 'publish' | 'back') => {
    setMessage(null);
    if (action === 'back' && !(notes[item.id] || '').trim()) {
      setOpenNoteId(item.id);
      setMessage({ kind: 'error', text: 'Please add a short note saying what needs to change.' });
      return;
    }
    setBusyId(item.id);
    try {
      if (action === 'publish') {
        await podcastReviewService.publish(item.kind, item.id);
        setMessage({ kind: 'ok', text: `"${item.title}" is now published.` });
      } else {
        await podcastReviewService.sendBack(item.kind, item.id, notes[item.id] || '');
        setMessage({ kind: 'ok', text: `"${item.title}" was sent back to ${item.createdByName} with your note.` });
        setOpenNoteId(null);
      }
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not update this item.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-black/10 bg-white p-4 sm:p-6" aria-labelledby="podcast-review-title">
      <div>
        <h3 id="podcast-review-title" className="text-lg font-bold text-black">
          Waiting for review
        </h3>
        <p className="mt-1 text-sm text-black/60">
          Episodes, highlights and posters your Podcast team sent for review. Publish them, or send them back with a note.
          You can still publish, unpublish and edit anything directly in the Studio.
        </p>
      </div>

      {message && (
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
      )}

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-black/60">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading…
        </p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-black/15 px-4 py-8 text-center">
          <CheckCircle2 className="mx-auto h-6 w-6 text-black/30" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-black">Nothing is waiting for review</p>
          <p className="text-sm text-black/60">Items appear here when a team member presses "Send for review".</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li key={`${item.kind}-${item.id}`} className="rounded-xl border border-black/10 p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-black/60">
                <span className="inline-flex items-center gap-1 rounded-full bg-black/5 px-2.5 py-1 text-black/70">
                  <KindIcon item={item} /> {KIND_LABEL(item)}
                </span>
                {item.category && <span>{CATEGORY_LABEL[item.category]}</span>}
                <span>· by {item.createdByName}</span>
                {item.updatedAt && <span>· sent {formatDate(item.updatedAt)}</span>}
              </div>
              <p className="mt-2 text-base font-bold text-black break-words">{item.title}</p>
              {item.reviewNote && (
                <p className="mt-1 text-sm text-black/60">
                  <span className="font-semibold">Your earlier note:</span> {item.reviewNote}
                </p>
              )}

              {openNoteId === item.id && (
                <div className="mt-3">
                  <label htmlFor={`note-${item.id}`} className="block text-sm font-semibold text-black">
                    What needs to change?
                  </label>
                  <textarea
                    id={`note-${item.id}`}
                    rows={3}
                    maxLength={1000}
                    value={notes[item.id] || ''}
                    onChange={(e) => setNotes((n) => ({ ...n, [item.id]: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-black/15 px-3 py-2 text-base sm:text-sm text-black outline-none focus-visible:border-[#245BFF] focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30"
                  />
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={primaryBtn} disabled={busyId === item.id} onClick={() => void run(item, 'publish')}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Publish
                </button>
                {openNoteId === item.id ? (
                  <button type="button" className={secondaryBtn} disabled={busyId === item.id} onClick={() => void run(item, 'back')}>
                    <Undo2 className="h-4 w-4" aria-hidden="true" /> Send back with this note
                  </button>
                ) : (
                  <button type="button" className={secondaryBtn} disabled={busyId === item.id} onClick={() => setOpenNoteId(item.id)}>
                    <Undo2 className="h-4 w-4" aria-hidden="true" /> Send back
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
