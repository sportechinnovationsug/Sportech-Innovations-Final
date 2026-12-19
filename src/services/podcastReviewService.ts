/**
 * Podcast review step (task 5.2c). Team members send drafts for review; a
 * Podcast admin publishes them, sends them back with a note, or unpublishes.
 * The database (trigger `guard_podcast_review`) enforces who may do what.
 */
import { getSupabase } from '../backend/supabase/client';
import type { PodcastCategory, PodcastReviewStatus } from '../types';

export type PodcastReviewKind = 'episode' | 'showcase';

export interface PodcastReviewItem {
  kind: PodcastReviewKind;
  id: string;
  title: string;
  category: PodcastCategory | null;
  createdBy: string;
  createdByName: string;
  showcaseKind?: 'video_highlight' | 'upcoming_poster';
  publicationStatus: 'published' | 'draft';
  reviewStatus: PodcastReviewStatus;
  reviewNote: string;
  updatedAt: string | null;
}

export const REVIEW_STATUS_LABELS: Record<PodcastReviewStatus, string> = {
  draft: 'Draft',
  in_review: 'Waiting for review',
  changes_requested: 'Sent back',
  approved: 'Published',
};

const TABLE: Record<PodcastReviewKind, string> = {
  episode: 'sportech_talks',
  showcase: 'sportech_talk_showcase',
};

const friendly = (message: string | undefined): string => {
  const m = message || '';
  if (/Only a Podcast admin|categories assigned|unpublish it|approved topics|A Podcast admin publishes/i.test(m)) return m;
  if (/row-level security|permission/i.test(m)) return 'You do not have permission to change this podcast item.';
  return m || 'The podcast item could not be updated.';
};

async function setFields(kind: PodcastReviewKind, id: string, fields: Record<string, unknown>): Promise<void> {
  const { data, error } = await getSupabase()
    .from(TABLE[kind])
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id');
  if (error) throw new Error(friendly(error.message));
  if (!data?.length) throw new Error('You do not have permission to change this podcast item.');
}

type Row = {
  id: string;
  title: string;
  podcast_category: PodcastCategory | null;
  created_by: string;
  created_by_name: string | null;
  publication_status: 'published' | 'draft';
  review_status: PodcastReviewStatus;
  review_note: string | null;
  updated_at: string | null;
  kind?: 'video_highlight' | 'upcoming_poster';
};

const COLUMNS = 'id,title,podcast_category,created_by,created_by_name,publication_status,review_status,review_note,updated_at';

export const podcastReviewService = {
  /** Items waiting for a Podcast admin's review (episodes first, oldest first). */
  async listWaiting(): Promise<PodcastReviewItem[]> {
    const supabase = getSupabase();
    const [episodes, showcase] = await Promise.all([
      supabase.from('sportech_talks').select(COLUMNS).eq('review_status', 'in_review').order('updated_at'),
      supabase.from('sportech_talk_showcase').select(`${COLUMNS},kind`).eq('review_status', 'in_review').order('updated_at'),
    ]);
    if (episodes.error) throw new Error(friendly(episodes.error.message));
    if (showcase.error) throw new Error(friendly(showcase.error.message));
    const map = (kind: PodcastReviewKind) => (r: Row): PodcastReviewItem => ({
      kind,
      id: r.id,
      title: r.title,
      category: r.podcast_category,
      createdBy: r.created_by,
      createdByName: r.created_by_name || 'Team member',
      showcaseKind: r.kind,
      publicationStatus: r.publication_status,
      reviewStatus: r.review_status,
      reviewNote: r.review_note || '',
      updatedAt: r.updated_at,
    });
    return [
      ...((episodes.data ?? []) as unknown as Row[]).map(map('episode')),
      ...((showcase.data ?? []) as unknown as Row[]).map(map('showcase')),
    ];
  },

  /** Team member: send a draft for review, or take it back to draft. */
  async sendForReview(kind: PodcastReviewKind, id: string): Promise<void> {
    await setFields(kind, id, { review_status: 'in_review' });
  },
  async withdrawFromReview(kind: PodcastReviewKind, id: string): Promise<void> {
    await setFields(kind, id, { review_status: 'draft' });
  },

  /** Podcast admin decisions. */
  async publish(kind: PodcastReviewKind, id: string): Promise<void> {
    await setFields(kind, id, { publication_status: 'published', review_status: 'approved', review_note: null });
  },
  async sendBack(kind: PodcastReviewKind, id: string, note: string): Promise<void> {
    if (!note.trim()) throw new Error('Please add a short note saying what needs to change.');
    await setFields(kind, id, {
      publication_status: 'draft',
      review_status: 'changes_requested',
      review_note: note.trim().slice(0, 1000),
    });
  },
  async unpublish(kind: PodcastReviewKind, id: string): Promise<void> {
    await setFields(kind, id, { publication_status: 'draft', review_status: 'draft' });
  },
};
