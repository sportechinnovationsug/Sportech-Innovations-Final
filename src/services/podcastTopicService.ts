/**
 * Podcast topic proposals (task 5.2b). Podcast team members propose episode
 * topics in their own categories; a Podcast admin approves or rejects them with
 * a note. The database (table `podcast_topic_proposals`) enforces who may do what.
 */
import { getSupabase } from '../backend/supabase/client';
import type { PodcastCategory } from '../types';

export type TopicProposalStatus = 'pending' | 'approved' | 'rejected';

export interface PodcastTopicProposal {
  id: string;
  proposedBy: string;
  title: string;
  category: PodcastCategory;
  summary: string;
  plannedGuests: string;
  plannedDate: string | null;
  status: TopicProposalStatus;
  adminNote: string;
  decidedBy: string | null;
  decidedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface TopicProposalInput {
  title: string;
  category: PodcastCategory;
  summary: string;
  plannedGuests?: string;
  plannedDate?: string | null;
}

export const TOPIC_STATUS_LABELS: Record<TopicProposalStatus, string> = {
  pending: 'Waiting for a decision',
  approved: 'Approved',
  rejected: 'Not approved',
};

type Row = {
  id: string;
  proposed_by: string;
  title: string;
  category: PodcastCategory;
  summary: string;
  planned_guests: string | null;
  planned_date: string | null;
  status: TopicProposalStatus;
  admin_note: string | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string | null;
  updated_at: string | null;
};

const toProposal = (r: Row): PodcastTopicProposal => ({
  id: r.id,
  proposedBy: r.proposed_by,
  title: r.title,
  category: r.category,
  summary: r.summary,
  plannedGuests: r.planned_guests || '',
  plannedDate: r.planned_date,
  status: r.status,
  adminNote: r.admin_note || '',
  decidedBy: r.decided_by,
  decidedAt: r.decided_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const friendly = (error: { message?: string; code?: string } | null): never => {
  const msg = error?.message || '';
  if (/row-level security|permission/i.test(msg)) {
    throw new Error('You can only propose topics in your own podcast categories while you are an active team member.');
  }
  if (/check constraint/i.test(msg)) {
    throw new Error('Please give a title of at least 3 characters and a summary of at least 10 characters.');
  }
  throw new Error(msg || 'The topic proposal could not be saved.');
};

const toColumns = (input: TopicProposalInput) => ({
  title: input.title.trim(),
  category: input.category,
  summary: input.summary.trim(),
  planned_guests: input.plannedGuests?.trim() || null,
  planned_date: input.plannedDate || null,
});

export const podcastTopicService = {
  /** Your own proposals (team members) or all proposals (Podcast admins), newest first. */
  async listProposals(): Promise<PodcastTopicProposal[]> {
    const { data, error } = await getSupabase()
      .from('podcast_topic_proposals')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) friendly(error);
    return ((data ?? []) as Row[]).map(toProposal);
  },

  async propose(proposedBy: string, input: TopicProposalInput): Promise<PodcastTopicProposal> {
    const { data, error } = await getSupabase()
      .from('podcast_topic_proposals')
      .insert({ proposed_by: proposedBy, ...toColumns(input) })
      .select('*')
      .single();
    if (error) friendly(error);
    return toProposal(data as Row);
  },

  /** A team member changes their own proposal while it waits for a decision. */
  async update(id: string, input: TopicProposalInput): Promise<void> {
    const { data, error } = await getSupabase()
      .from('podcast_topic_proposals')
      .update(toColumns(input))
      .eq('id', id)
      .select('id');
    if (error) friendly(error);
    if (!data?.length) throw new Error('This proposal can no longer be changed.');
  },

  /** A team member withdraws their own waiting proposal, or an admin deletes one. */
  async remove(id: string): Promise<void> {
    const { data, error } = await getSupabase().from('podcast_topic_proposals').delete().eq('id', id).select('id');
    if (error) friendly(error);
    if (!data?.length) throw new Error('This proposal can no longer be withdrawn.');
  },

  /** A Podcast admin approves or rejects a proposal (or reopens it) with a note. */
  async decide(id: string, status: TopicProposalStatus, adminNote: string): Promise<void> {
    const { data, error } = await getSupabase()
      .from('podcast_topic_proposals')
      .update({ status, admin_note: adminNote.trim() || null })
      .eq('id', id)
      .select('id');
    if (error) {
      const msg = error.message || '';
      throw new Error(/Only a Podcast admin|row-level security/i.test(msg) ? 'Only a Podcast admin can approve or reject a topic proposal.' : msg);
    }
    if (!data?.length) throw new Error('Only a Podcast admin can approve or reject a topic proposal.');
  },
};
