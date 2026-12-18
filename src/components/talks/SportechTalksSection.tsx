import React, { useEffect, useMemo, useState } from 'react';
import {
  Mic,
  Play,
  ArrowRight,
  Clock,
  Plus,
  UserCheck,
  Lock,
  LogIn,
  UserPlus,
  MailCheck,
  Sparkles,
  Headphones,
  Film,
  Smartphone,
} from 'lucide-react';
import { PodcastCategory, PodcastLanguage, ServiceId, SportechTalk } from '../../types';
import { sportechTalksService } from '../../services/sportechTalksService';
import { educationService } from '../../services/educationService';
import { useAuth } from '../../context/AuthContext';
import {
  PODCAST_CATEGORY_OPTIONS,
  PODCAST_LANGUAGES,
  PODCAST_SPORT_OPTIONS,
  PODCAST_TECH_TOPIC_OPTIONS,
  formatEpisodeNumberTag,
  getPodcastCategoryLabel,
  getPodcastFormatLabel,
  getTalkStatusLabel,
  inferTalkCategory,
  inferTalkFormat,
  inferTalkLanguage,
  inferTalkMediaKind,
  inferTalkSportTopic,
  isVerticalPodcastFormat,
  resolveTalkVisualImage,
} from '../../utils/talkHelpers';
import {
  buildPodcastEpisodeSharePayload,
  buildPodcastPortalSharePayload,
} from '../../utils/shareHelpers';
import { ShareButton } from '../common/ShareButton';
import { SportechTalkPlayerModal } from './SportechTalkPlayerModal';

interface SportechTalksSectionProps {
  serviceId?: ServiceId | 'all' | 'teenager-education';
  title?: string;
  subtitle?: string;
  maxItems?: number;
  onExploreAllTalks: () => void;
  onManageTalks?: () => void;
  onOpenAuthModal?: () => void;
}

export const SportechTalksSection: React.FC<SportechTalksSectionProps> = ({
  serviceId = 'all',
  title = 'Sportech Podcast',
  subtitle = 'Live YouTube broadcasts and recorded conversations from professionals, athletes, software engineers, pundits, and podcast hosts.',
  maxItems = 6,
  onExploreAllTalks,
  onManageTalks,
  onOpenAuthModal,
}) => {
  const {
    user,
    profile,
    isAdmin,
    isEducator,
    requiresEmailVerification,
    isRegisteredForApp,
    registerForApp,
  } = useAuth();
  const isStaff = isAdmin || isEducator;
  const resolvedServiceId: ServiceId =
    serviceId === 'all' || serviceId === 'teenager-education' ? 'code-academy' : serviceId;
  const hasPodcastRegistration =
    isStaff || (Boolean(user) && isRegisteredForApp(resolvedServiceId, 'sportech-podcast'));
  const hasPodcastAccess =
    isStaff || (Boolean(user) && !requiresEmailVerification && hasPodcastRegistration);

  const [talks, setTalks] = useState<SportechTalk[]>([]);
  const [streamFilter, setStreamFilter] = useState<'all' | 'video' | 'audio'>('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | PodcastLanguage>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PodcastCategory>('all');
  const [sportTopicFilter, setSportTopicFilter] = useState<string>('all');
  const [registeredSportNames, setRegisteredSportNames] = useState<string[]>(PODCAST_SPORT_OPTIONS);
  const [loading, setLoading] = useState(true);
  const [activeTalk, setActiveTalk] = useState<SportechTalk | null>(null);
  const [activatingPodcast, setActivatingPodcast] = useState(false);

  useEffect(() => {
    void educationService.getSports().then((remoteSports) => {
      const merged = Array.from(
        new Set([...PODCAST_SPORT_OPTIONS, ...remoteSports.map((s) => s.name.trim()).filter(Boolean)])
      );
      setRegisteredSportNames(merged);
    });
  }, []);

  useEffect(() => {
    if (!hasPodcastAccess) {
      setTalks([]);
      setActiveTalk(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = sportechTalksService.subscribeSportechTalks(
      (list) => {
        setTalks(list);
        setLoading(false);
      },
      {
        appId: serviceId,
        includeDrafts: false,
      }
    );
    return () => unsub();
  }, [serviceId, hasPodcastAccess]);

  const { sportFilterList, techFilterList } = useMemo(() => {
    const sportsSet = new Set<string>(registeredSportNames);
    const techSet = new Set<string>(PODCAST_TECH_TOPIC_OPTIONS);
    talks.forEach((t) => {
      const clean = (t.sportTopic || '').trim();
      if (!clean) return;
      if (inferTalkCategory(t) === 'tech') techSet.add(clean);
      else sportsSet.add(clean);
    });
    return {
      sportFilterList: Array.from(sportsSet),
      techFilterList: Array.from(techSet),
    };
  }, [talks, registeredSportNames]);

  const handleCategoryFilterChange = (nextCat: 'all' | PodcastCategory) => {
    setCategoryFilter(nextCat);
    if (nextCat === 'tech' && sportTopicFilter !== 'all' && !techFilterList.includes(sportTopicFilter)) {
      setSportTopicFilter('all');
    } else if (
      (nextCat === 'sports' || nextCat === 'sports_tech') &&
      sportTopicFilter !== 'all' &&
      !sportFilterList.includes(sportTopicFilter)
    ) {
      setSportTopicFilter('all');
    }
  };

  const videoTalksCount = talks.filter((t) => inferTalkMediaKind(t) === 'video').length;
  const audioTalksCount = talks.filter((t) => inferTalkMediaKind(t) === 'audio').length;
  const filteredTalks = talks.filter((t) => {
    if (streamFilter !== 'all' && inferTalkMediaKind(t) !== streamFilter) return false;
    if (languageFilter !== 'all' && inferTalkLanguage(t) !== languageFilter) return false;
    if (categoryFilter !== 'all' && inferTalkCategory(t) !== categoryFilter) return false;
    if (
      sportTopicFilter !== 'all' &&
      inferTalkSportTopic(t).toLowerCase() !== sportTopicFilter.toLowerCase()
    ) {
      return false;
    }
    return true;
  });
  const displayedTalks = filteredTalks.slice(0, maxItems);
  const liveCount = talks.filter((t) => t.status === 'live').length;

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700 font-['Space_Grotesk']">
            <Mic className="w-3.5 h-3.5 shrink-0" />
            <span>Industry Voices · Video &amp; Audio Podcasts</span>
            {hasPodcastAccess && liveCount > 0 && (
              <span className="inline-flex items-center gap-1 text-red-600 tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                <span>{liveCount} Live Now</span>
              </span>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 font-['Space_Grotesk']">
            {title}
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {hasPodcastAccess && talks.length > 0 && (
            <>
              <select
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value as 'all' | PodcastLanguage)}
                aria-label="Filter podcasts by language"
                className="px-2.5 py-1.5 rounded-xl bg-white border border-stone-200 text-[11px] font-semibold text-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Languages</option>
                {PODCAST_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => handleCategoryFilterChange(e.target.value as 'all' | PodcastCategory)}
                aria-label="Filter podcasts by category"
                className="px-2.5 py-1.5 rounded-xl bg-white border border-stone-200 text-[11px] font-semibold text-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Categories</option>
                {PODCAST_CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
              <select
                value={sportTopicFilter}
                onChange={(e) => setSportTopicFilter(e.target.value)}
                aria-label="Filter podcasts by sport or tech focus"
                className="px-2.5 py-1.5 rounded-xl bg-white border border-stone-200 text-[11px] font-semibold text-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="all">
                  {categoryFilter === 'tech'
                    ? 'All Tech Topics'
                    : categoryFilter === 'sports' || categoryFilter === 'sports_tech'
                    ? 'All Sports'
                    : 'All Sports & Tech'}
                </option>
                {categoryFilter === 'tech' ? (
                  techFilterList.map((topic) => (
                    <option key={topic} value={topic}>
                      {topic}
                    </option>
                  ))
                ) : categoryFilter === 'sports' || categoryFilter === 'sports_tech' ? (
                  sportFilterList.map((sport) => (
                    <option key={sport} value={sport}>
                      {sport}
                    </option>
                  ))
                ) : (
                  <>
                    <optgroup label="Sports">
                      {sportFilterList.map((sport) => (
                        <option key={`sp_${sport}`} value={sport}>
                          {sport}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Tech Topics">
                      {techFilterList.map((topic) => (
                        <option key={`tc_${topic}`} value={topic}>
                          {topic}
                        </option>
                      ))}
                    </optgroup>
                  </>
                )}
              </select>
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-stone-200">
                <button
                  type="button"
                  onClick={() => setStreamFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                    streamFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({talks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStreamFilter('video')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    streamFilter === 'video' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Film className="w-3 h-3" />
                  <span>Video ({videoTalksCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStreamFilter('audio')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    streamFilter === 'audio' ? 'bg-violet-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Headphones className="w-3 h-3" />
                  <span>Audio ({audioTalksCount})</span>
                </button>
              </div>
            </>
          )}
          {isStaff && onManageTalks && (
            <button
              type="button"
              onClick={onManageTalks}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Start / Add Episode</span>
            </button>
          )}
          <ShareButton
            payload={buildPodcastPortalSharePayload({
              subtitle,
              imageUrl: talks[0]?.thumbnailUrl,
            })}
            label="Share"
            variant="outline"
            size="sm"
            title="Share Sportech Podcast"
          />
          <button
            type="button"
            onClick={onExploreAllTalks}
            className="px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <span>
              {hasPodcastAccess
                ? `Explore Highlights & Podcast${talks.length > 0 ? ` (${talks.length})` : ''}`
                : 'Open Sportech Podcast'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!hasPodcastAccess ? (
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-stone-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-violet-50 border border-violet-200 text-violet-800 text-[11px] font-bold uppercase tracking-wider">
              {!user ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>Sign In or Sign Up Required</span>
                </>
              ) : requiresEmailVerification ? (
                <>
                  <MailCheck className="w-3.5 h-3.5" />
                  <span>Email Verification Required</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Activate Sportech Podcast</span>
                </>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-bold text-slate-950 font-['Space_Grotesk']">
              {!user
                ? 'Get Started to Watch & Listen to Sportech Podcast'
                : requiresEmailVerification
                ? 'Verify Your Email to Unlock Sportech Podcast'
                : 'Unlock Sportech Podcast on Your Account'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {!user
                ? 'Create a free account or sign in to access live YouTube Studio broadcasts, curated video highlights, upcoming episode posters, and recorded episodes.'
                : requiresEmailVerification
                ? `Open Sportech Podcast to confirm your email address (${user.email}) and unlock all episodes.`
                : `Signed in as ${user.email}. Click to unlock free Sportech Podcast access on your account.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!user ? (
              <>
                <button
                  type="button"
                  onClick={onExploreAllTalks}
                  className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Get Started — Sign Up</span>
                </button>
                <button
                  type="button"
                  onClick={onExploreAllTalks}
                  className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
              </>
            ) : requiresEmailVerification ? (
              <button
                type="button"
                onClick={onExploreAllTalks}
                className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors whitespace-nowrap"
              >
                <MailCheck className="w-3.5 h-3.5" />
                <span>Verify Email in Podcast Portal</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={activatingPodcast}
                onClick={async () => {
                  setActivatingPodcast(true);
                  try {
                    await registerForApp('code-academy', 'Sportech Podcast Member', 'sportech-podcast');
                  } catch {
                    onExploreAllTalks();
                  } finally {
                    setActivatingPodcast(false);
                  }
                }}
                className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{activatingPodcast ? 'Activating...' : 'Get Started — Unlock Free'}</span>
              </button>
            )}
          </div>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-2xl bg-slate-100 animate-pulse border border-slate-200" />
          ))}
        </div>
      ) : displayedTalks.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2.5">
          {streamFilter === 'audio' ? (
            <Headphones className="w-9 h-9 text-violet-400 mx-auto" />
          ) : (
            <Mic className="w-9 h-9 text-slate-400 mx-auto" />
          )}
          <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk']">
            {talks.length > 0
              ? `No ${streamFilter === 'audio' ? 'Audio' : 'Video'} Episodes in This Space Yet`
              : 'No Podcast Episodes Published for This Space Yet'}
          </h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            Professionals and pundits from sports, technology, and teenager education can stream live via YouTube or upload recorded video and audio podcast episodes here.
          </p>
          {talks.length > 0 && streamFilter !== 'all' ? (
            <button
              type="button"
              onClick={() => setStreamFilter('all')}
              className="mt-1 px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Show All Episodes ({talks.length})</span>
            </button>
          ) : isStaff && onManageTalks ? (
            <button
              type="button"
              onClick={onManageTalks}
              className="mt-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Launch First Episode in Studio</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayedTalks.map((talk) => {
            const mediaKind = inferTalkMediaKind(talk);
            const podcastFmt = inferTalkFormat(talk);
            const isAudio = mediaKind === 'audio';
            const isVertical = isVerticalPodcastFormat(podcastFmt, undefined, talk.recordingUrl || talk.streamUrl);
            const epTag = formatEpisodeNumberTag(talk);
            const visualImg = resolveTalkVisualImage(
              talk.thumbnailUrl,
              isAudio ? undefined : talk.recordingUrl || talk.streamUrl,
              talk.domain
            );
            return (
              <article
                key={talk.id}
                onClick={() => setActiveTalk(talk)}
                className={`group cursor-pointer rounded-2xl bg-white border overflow-hidden flex flex-col justify-between transition-all shadow-xs hover:shadow-md ${
                  talk.status === 'live'
                    ? 'border-red-300 ring-1 ring-red-200'
                    : isAudio
                    ? 'border-violet-200/80 hover:border-violet-500'
                    : 'border-stone-200 hover:border-blue-400'
                }`}
              >
                <div>
                  <div className="relative aspect-video overflow-hidden bg-slate-900">
                    {visualImg ? (
                      <img
                        src={visualImg}
                        alt={talk.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-violet-950 flex items-center justify-center">
                        <Mic className="w-8 h-8 text-violet-300/60" />
                      </div>
                    )}
                    <div
                      className={`absolute inset-0 bg-linear-to-t ${
                        isAudio
                          ? 'from-slate-950/95 via-violet-950/45 to-transparent'
                          : 'from-slate-950/90 via-slate-950/25 to-transparent'
                      }`}
                    />

                    {talk.status === 'live' ? (
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                          <span>LIVE</span>
                        </span>
                      </div>
                    ) : isAudio ? (
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 rounded-lg bg-violet-600/95 text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 shadow-xs">
                          <Headphones className="w-3 h-3" />
                          <span>{getPodcastFormatLabel(podcastFmt, true)}</span>
                        </span>
                      </div>
                    ) : (
                      <div className="absolute top-3 left-3">
                        <span className="px-2.5 py-1 rounded-lg bg-slate-950/80 text-white text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 backdrop-blur-xs">
                          {isVertical ? (
                            <Smartphone className="w-3 h-3 text-blue-300" />
                          ) : (
                            <Film className="w-3 h-3 text-blue-300" />
                          )}
                          <span>{getPodcastFormatLabel(podcastFmt, true)}</span>
                        </span>
                      </div>
                    )}

                    <div className="absolute top-3 right-3 z-10">
                      <ShareButton
                        payload={buildPodcastEpisodeSharePayload(talk)}
                        variant="icon"
                        size="xs"
                        title={`Share ${talk.title}`}
                      />
                    </div>

                    <div className="bottom-3 left-3.5 right-3.5 absolute flex items-center justify-between text-[11px] text-white font-medium tabular-nums">
                      <span className="truncate">
                        {inferTalkLanguage(talk)} · {getPodcastCategoryLabel(inferTalkCategory(talk), true)}
                        {talk.sportTopic ? ` · ${talk.sportTopic}` : ''}
                        {talk.status !== 'live' ? ` · ${getTalkStatusLabel(talk.status)}` : ''}
                      </span>
                      {talk.durationMinutes && (
                        <span className="flex items-center gap-1 shrink-0 text-slate-200">
                          <Clock className="w-3 h-3 text-blue-300" />
                          {talk.durationMinutes}m
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 space-y-1.5">
                    <div className="text-[11px] font-medium text-slate-500 truncate tabular-nums">
                      {epTag ? `${epTag} · ` : ''}
                      {talk.speakerRole}
                      {talk.speakerOrganization ? ` · ${talk.speakerOrganization}` : ''}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2 font-['Space_Grotesk']">
                      {talk.title}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {talk.description || talk.topicTheme}
                    </p>
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 flex items-center gap-1.5 min-w-0 truncate">
                    <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="truncate">{talk.speakerName}</span>
                  </span>
                  <span
                    className={`font-bold flex items-center gap-1 shrink-0 whitespace-nowrap ${
                      isAudio ? 'text-violet-700' : 'text-blue-600'
                    }`}
                  >
                    {isAudio ? (
                      <Headphones className="w-3.5 h-3.5" />
                    ) : isVertical ? (
                      <Smartphone className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>
                      {talk.status === 'live'
                        ? 'Watch Live'
                        : isAudio
                        ? 'Listen'
                        : podcastFmt === 'short'
                        ? 'Watch Short'
                        : podcastFmt === 'reel'
                        ? 'Watch Reel'
                        : 'Watch Episode'}
                    </span>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <SportechTalkPlayerModal
        isOpen={Boolean(activeTalk) && hasPodcastAccess}
        talk={activeTalk}
        isStaff={isStaff}
        onOpenAuthModal={onOpenAuthModal}
        currentUser={
          user
            ? {
                uid: user.uid,
                displayName: profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Member',
                email: user.email || undefined,
                role: isAdmin ? 'admin' : isEducator ? 'educator' : 'learner',
              }
            : null
        }
        onClose={() => setActiveTalk(null)}
      />
    </section>
  );
};
