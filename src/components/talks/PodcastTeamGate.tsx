import React, { useEffect, useState } from 'react';
import { Mic } from 'lucide-react';
import { podcastTeamService, type PodcastTeamMember } from '../../services/podcastTeamService';

/**
 * Shows the Podcast studio only to active Podcast team members (task 5.2a).
 * The database enforces the same rule; this keeps everyone else from seeing
 * buttons that would not work for them.
 */
export const PodcastTeamGate: React.FC<{ userId: string | null | undefined; children: React.ReactNode }> = ({
  userId,
  children,
}) => {
  const [state, setState] = useState<{ loading: boolean; member: PodcastTeamMember | null }>({
    loading: true,
    member: null,
  });

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, member: null });
    podcastTeamService
      .getMembership(userId)
      .then((member) => !cancelled && setState({ loading: false, member }))
      .catch(() => !cancelled && setState({ loading: false, member: null }));
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (state.loading) {
    return <div className="h-32 animate-pulse rounded-2xl bg-black/5" aria-busy="true" aria-label="Checking Podcast access" />;
  }
  if (state.member?.status === 'active') return <>{children}</>;

  return (
    <div className="rounded-2xl border border-black/10 bg-white p-6 text-center">
      <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-black text-white">
        <Mic className="h-6 w-6" aria-hidden="true" />
      </span>
      <h2 className="mt-3 text-lg font-bold text-black">
        {state.member ? 'Your Podcast access is paused' : 'You are not on the Podcast team'}
      </h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-black/65">
        {state.member
          ? 'A Podcast admin has paused your Podcast access. Ask them to set you to active again.'
          : 'Only Podcast team members can work on episodes, highlights and posters. A Podcast admin can add you to the team.'}
      </p>
    </div>
  );
};
