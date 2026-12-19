import React, { useState } from 'react';
import { Lightbulb, Mic } from 'lucide-react';
import { MemberTopicProposals } from './PodcastTopicProposalsSection';

/** The Podcast team member's studio: their episodes, plus topic proposals (task 5.2b). */
export const PodcastMemberStudio: React.FC<{ userId: string; children: React.ReactNode }> = ({ userId, children }) => {
  const [view, setView] = useState<'episodes' | 'topics'>('episodes');
  const tab = (id: 'episodes' | 'topics', label: string, Icon: typeof Mic) => (
    <button
      type="button"
      aria-pressed={view === id}
      onClick={() => setView(id)}
      className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 ${
        view === id ? 'bg-[#245BFF] text-white' : 'border border-black/15 bg-white text-black hover:border-black/30'
      }`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {label}
    </button>
  );
  return (
    <div className="space-y-5">
      <nav aria-label="Podcast studio sections" className="flex flex-wrap gap-2">
        {tab('episodes', 'Episodes, highlights and posters', Mic)}
        {tab('topics', 'Topic proposals', Lightbulb)}
      </nav>
      {view === 'episodes' ? children : <MemberTopicProposals userId={userId} />}
    </div>
  );
};
