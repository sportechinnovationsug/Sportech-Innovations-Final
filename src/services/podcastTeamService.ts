/**
 * Podcast team (task 5.2a): staff accounts that a Podcast admin adds to the
 * Podcast with a role and the podcast categories they handle. The database
 * (table `podcast_team`) decides who may work on episodes, highlights and posters.
 */
import { getSupabase } from '../backend/supabase/client';
import { callFunction } from '../backend/supabase/repository';
import type { PodcastCategory } from '../types';

export type PodcastTeamRole = 'host' | 'producer';
export type PodcastTeamStatus = 'active' | 'paused';

export interface PodcastTeamMember {
  id: string;
  role: PodcastTeamRole;
  categories: PodcastCategory[];
  status: PodcastTeamStatus;
  addedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PodcastStaffAccount {
  id: string;
  displayName: string;
  email: string;
  title: string;
}

export const PODCAST_TEAM_ROLE_LABELS: Record<PodcastTeamRole, string> = {
  host: 'Host',
  producer: 'Producer',
};

export const PODCAST_TEAM_ROLE_HELP: Record<PodcastTeamRole, string> = {
  host: 'Presents and records episodes.',
  producer: 'Prepares episodes, highlights and posters for the hosts.',
};

type Row = {
  id: string;
  role: PodcastTeamRole;
  categories: PodcastCategory[] | null;
  status: PodcastTeamStatus;
  added_by: string | null;
  created_at: string | null;
  updated_at: string | null;
};

const toMember = (row: Row): PodcastTeamMember => ({
  id: row.id,
  role: row.role,
  categories: row.categories ?? [],
  status: row.status,
  addedBy: row.added_by,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const fail = (error: { message?: string } | null): never => {
  throw new Error(error?.message || 'The Podcast team could not be updated.');
};

export const podcastTeamService = {
  /** Everyone on the team (Podcast admins) or just your own row (team members). */
  async listTeam(): Promise<PodcastTeamMember[]> {
    const { data, error } = await getSupabase().from('podcast_team').select('*').order('created_at');
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(toMember);
  },

  /** The signed-in person's own membership, or null when they are not on the team. */
  async getMembership(userId: string | null | undefined): Promise<PodcastTeamMember | null> {
    if (!userId) return null;
    const { data, error } = await getSupabase().from('podcast_team').select('*').eq('id', userId).maybeSingle();
    if (error) return null;
    return data ? toMember(data as Row) : null;
  },

  /** Staff accounts a Podcast admin can add to the team. */
  async listStaffAccounts(): Promise<PodcastStaffAccount[]> {
    const rows = await callFunction<
      { id: string; display_name: string | null; email: string | null; title: string | null }[] | null
    >('list_staff_accounts_for_podcast');
    return (rows ?? []).map((r) => ({
      id: r.id,
      displayName: r.display_name || r.email || 'Staff member',
      email: r.email || '',
      title: r.title || '',
    }));
  },

  /** Add a staff account to the team, or change its role, categories or status. */
  async saveMember(member: {
    id: string;
    role: PodcastTeamRole;
    categories: PodcastCategory[];
    status: PodcastTeamStatus;
  }): Promise<void> {
    if (!member.categories.length) throw new Error('Choose at least one podcast category.');
    const { error } = await getSupabase()
      .from('podcast_team')
      .upsert(
        { id: member.id, role: member.role, categories: member.categories, status: member.status },
        { onConflict: 'id' },
      );
    if (error) fail(error);
  },

  /** Take someone off the team. Their existing episodes stay. */
  async removeMember(id: string): Promise<void> {
    const { error } = await getSupabase().from('podcast_team').delete().eq('id', id);
    if (error) fail(error);
  },
};
