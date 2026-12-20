import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import type { PodcastCategory } from '../../types';
import {
  podcastSponsorshipService,
  sponsorCoversEpisode,
  type PublicSponsor,
} from '../../services/podcastSponsorshipService';

// One shared request for every episode opened within five minutes.
let cache: { at: number; promise: Promise<PublicSponsor[]> } | null = null;
const loadSponsors = () => {
  if (!cache || Date.now() - cache.at > 5 * 60 * 1000) {
    cache = { at: Date.now(), promise: podcastSponsorshipService.listActivePublic() };
  }
  return cache.promise;
};

const safeHttpUrl = (value: string) => {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch {
    return '';
  }
};

/** "Sponsored by" spot on an episode (task 8.6). Shows nothing when no sponsorship covers it. */
export const PodcastSponsorSpot: React.FC<{ episode: { id: string; podcastCategory?: PodcastCategory | null } }> = ({ episode }) => {
  const [sponsors, setSponsors] = useState<PublicSponsor[]>([]);

  useEffect(() => {
    let alive = true;
    void loadSponsors().then((list) => {
      if (alive) setSponsors(list.filter((s) => sponsorCoversEpisode(s, episode)).slice(0, 3));
    });
    return () => {
      alive = false;
    };
  }, [episode.id, episode.podcastCategory]);

  if (!sponsors.length) return null;

  return (
    <aside aria-label="Sponsors of this episode" className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
      <p className="text-xs font-semibold text-slate-500">Sponsored by</p>
      <ul className="flex flex-wrap items-center gap-3">
        {sponsors.map((s) => {
          const href = safeHttpUrl(s.websiteUrl);
          const body = (
            <>
              {s.logoUrl ? (
                <img src={s.logoUrl} alt="" className="h-9 w-auto max-w-[120px] object-contain" />
              ) : null}
              <span className="text-sm font-bold text-slate-900">{s.sponsorName}</span>
              {href && <ExternalLink className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />}
            </>
          );
          return (
            <li key={s.id}>
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer sponsored"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 hover:border-slate-300 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
                  aria-label={`${s.sponsorName} (sponsor, opens in a new tab)`}
                >
                  {body}
                </a>
              ) : (
                <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5">{body}</span>
              )}
            </li>
          );
        })}
      </ul>
    </aside>
  );
};
