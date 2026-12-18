import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  ExternalLink,
  RotateCw,
  Clock,
  UserCheck,
  Building2,
  MessageSquare,
  HelpCircle,
  Send,
  Pin,
  CheckCircle2,
  Trash2,
  Film,
  Youtube,
  Satellite,
  Headphones,
  Smartphone,
} from 'lucide-react';
import { SportechTalk, SportechTalkMessage } from '../../types';
import { sportechTalksService } from '../../services/sportechTalksService';
import {
  getLatestSessionProbe,
  resolveYouTubeStudioLiveUrl,
  subscribeYouTubeProbeUpdates,
  triggerImmediateYouTubeLiveCheck,
} from '../../services/youtubeLiveService';
import {
  formatScheduledDateTime,
  resolveExternalStreamSource,
} from '../../utils/streamEmbed';
import {
  formatEpisodeNumberTag,
  getLocalTalkRecordingBlob,
  getPodcastFormatLabel,
  getTalkDomainFullLabel,
  getTalkPlayableUrl,
  getTalkTargetAppLabel,
  inferTalkFormat,
  inferTalkMediaKind,
  isVerticalPodcastFormat,
  resolveTalkVisualImage,
} from '../../utils/talkHelpers';
import { getReadableErrorMessage } from '../../firebase/errors';
import { buildPodcastEpisodeSharePayload } from '../../utils/shareHelpers';
import { ShareButton } from '../common/ShareButton';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { PodcastAudioPlayer } from './PodcastAudioPlayer';

interface SportechTalkPlayerModalProps {
  isOpen: boolean;
  talk: SportechTalk | null;
  currentUser: {
    uid: string;
    displayName: string;
    email?: string;
    role: 'learner' | 'educator' | 'admin';
  } | null;
  isStaff?: boolean;
  onOpenAuthModal?: () => void;
  onClose: () => void;
}

export const SportechTalkPlayerModal: React.FC<SportechTalkPlayerModalProps> = ({
  isOpen,
  talk: initialTalk,
  currentUser,
  isStaff = false,
  onOpenAuthModal,
  onClose,
}) => {
  const [talk, setTalk] = useState<SportechTalk | null>(initialTalk);
  const [messages, setMessages] = useState<SportechTalkMessage[]>([]);
  const [msgFilter, setMsgFilter] = useState<'all' | 'questions'>('all');
  const [msgType, setMsgType] = useState<'comment' | 'question' | 'highlight'>('comment');
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);
  const [embedNonce, setEmbedNonce] = useState(0);
  const [localBlobUrl, setLocalBlobUrl] = useState<string | null>(null);
  const [checkingYouTube, setCheckingYouTube] = useState(false);
  const [, setProbeTick] = useState(0);

  useEffect(() => {
    setTalk(initialTalk);
  }, [initialTalk]);

  useEffect(() => {
    if (!isOpen || !initialTalk?.id) return;
    const unsubDoc = sportechTalksService.subscribeTalkById(initialTalk.id, (updated) => {
      if (updated) setTalk(updated);
    });
    const unsubMsgs = sportechTalksService.subscribeTalkMessages(initialTalk.id, (list) => {
      setMessages(list);
    });
    const unsubProbe = subscribeYouTubeProbeUpdates(() => {
      setProbeTick((t) => t + 1);
    });
    return () => {
      unsubDoc();
      unsubMsgs();
      unsubProbe();
    };
  }, [isOpen, initialTalk?.id]);

  // Check if there is a locally recorded browser draft preview for this episode
  useEffect(() => {
    let revokedUrl: string | null = null;
    if (!isOpen || !talk?.id) {
      setLocalBlobUrl(null);
      return;
    }
    const remoteUrl = getTalkPlayableUrl(talk);
    if (remoteUrl) {
      setLocalBlobUrl(null);
      return;
    }
    void getLocalTalkRecordingBlob(talk.id).then((blob) => {
      if (blob) {
        const objUrl = URL.createObjectURL(blob);
        revokedUrl = objUrl;
        setLocalBlobUrl(objUrl);
      } else {
        setLocalBlobUrl(null);
      }
    });
    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [isOpen, talk?.id, talk?.streamUrl, talk?.recordingUrl, talk?.audioUrl]);

  const mediaKind = talk ? inferTalkMediaKind(talk) : 'video';
  const talkFormat = talk ? inferTalkFormat(talk) : 'full_episode';
  const formatLabel = getPodcastFormatLabel(talkFormat, true);
  const episodeTag = talk ? formatEpisodeNumberTag(talk) : '';
  const playableUrl = talk ? getTalkPlayableUrl(talk) : '';
  const resolvedSource = useMemo(
    () =>
      resolveExternalStreamSource(playableUrl, {
        autoplay: talk?.status === 'live',
        preferAudio: mediaKind === 'audio',
      }),
    [playableUrl, talk?.status, mediaKind]
  );
  const coverImage = talk
    ? resolveTalkVisualImage(talk.thumbnailUrl, playableUrl, talk.domain)
    : undefined;
  const isVerticalVideo =
    mediaKind === 'video' && isVerticalPodcastFormat(talkFormat, undefined, playableUrl);

  const probe = talk ? getLatestSessionProbe(talk.id) : undefined;
  const studioUrl = resolveYouTubeStudioLiveUrl(talk?.youtubeChannelUrl || talk?.streamUrl);

  const visibleMessages = useMemo(() => {
    const base = msgFilter === 'questions' ? messages.filter((m) => m.type === 'question') : messages;
    return [...base].sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });
  }, [messages, msgFilter]);

  if (!isOpen || !talk) return null;

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuthModal?.();
      return;
    }
    if (!msgText.trim()) return;
    setSendingMsg(true);
    setMsgError(null);
    try {
      await sportechTalksService.sendTalkMessage(talk.id, {
        userId: currentUser.uid,
        senderName: currentUser.displayName,
        senderRole: currentUser.role,
        type: msgType,
        text: msgText.trim(),
      });
      setMsgText('');
    } catch (err) {
      setMsgError(getReadableErrorMessage(err, 'Unable to send message right now.'));
    } finally {
      setSendingMsg(false);
    }
  };

  const handleCheckYouTubeNow = () => {
    setCheckingYouTube(true);
    triggerImmediateYouTubeLiveCheck(talk.id);
    window.setTimeout(() => setCheckingYouTube(false), 1800);
  };

  const handleManualGoLive = async () => {
    if (!isStaff) return;
    try {
      await sportechTalksService.updateSportechTalkStatus(talk.id, 'live', {
        startedAt: new Date().toISOString(),
        autoStartOnYouTubeLive: false,
        publicationStatus: 'published',
      });
    } catch (err) {
      setMsgError(getReadableErrorMessage(err, 'Could not switch talk to Live.'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={talk.title}
    >
      <div className="relative w-full max-w-6xl bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]">
        {/* Top Stage Bar */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {talk.status === 'live' ? (
              <span className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0">
                <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                <span>{mediaKind === 'audio' ? 'LIVE AUDIO' : 'LIVE VIDEO'}</span>
              </span>
            ) : talk.status === 'scheduled' ? (
              <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0">
                <Clock className="w-3 h-3" />
                <span>{talk.autoStartOnYouTubeLive ? 'AUTO-LIVE ARMED' : 'UPCOMING'}</span>
              </span>
            ) : talk.status === 'pending_upload' ? (
              <span className="px-2.5 py-1 rounded-lg bg-slate-700 text-slate-100 text-[10px] font-bold uppercase tracking-wider shrink-0">
                {mediaKind === 'audio' ? 'Pending Audio Upload' : 'Pending Video Upload'}
              </span>
            ) : mediaKind === 'audio' ? (
              <span className="px-2.5 py-1 rounded-lg bg-violet-600 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 shrink-0">
                <Headphones className="w-3 h-3" />
                <span>{formatLabel}</span>
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 shrink-0">
                {isVerticalVideo ? <Smartphone className="w-3 h-3" /> : <Film className="w-3 h-3" />}
                <span>{formatLabel}</span>
              </span>
            )}

            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold font-['Space_Grotesk'] truncate">
                {talk.title}
              </h2>
              <p className="text-[11px] text-slate-300 truncate tabular-nums">
                {episodeTag ? `${episodeTag} · ` : ''}
                {talk.language || 'English'} ·{' '}
                {talk.podcastCategory === 'tech'
                  ? 'Tech Podcasts'
                  : talk.podcastCategory === 'sports'
                  ? 'Sports Podcasts'
                  : talk.podcastCategory === 'sports_tech'
                  ? 'Sports Tech Podcasts'
                  : getTalkDomainFullLabel(talk.domain)}
                {talk.sportTopic ? ` · ${talk.sportTopic}` : ''} · {talk.speakerName} ({talk.speakerRole})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ShareButton
              payload={buildPodcastEpisodeSharePayload(talk)}
              label="Share"
              variant="glass"
              size="sm"
              title="Share this podcast episode"
            />
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              aria-label="Close podcast player"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Split Layout: Stage + Metadata Left, Audience Q&A Right */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* Left Stage & Speaker Details */}
          <div className="lg:col-span-8 flex flex-col lg:overflow-y-auto bg-slate-50 border-b lg:border-b-0 lg:border-r border-slate-200">
            {/* Media Player Stage (Audio Deck vs Vertical 9:16 Stage vs Widescreen Video Stage) */}
            {mediaKind === 'audio' ? (
              <div className="bg-slate-950 w-full">
                {resolvedSource.kind !== 'none' || localBlobUrl ? (
                  <div className="relative">
                    <PodcastAudioPlayer
                      title={talk.title}
                      speakerLine={`${talk.speakerName} · ${talk.speakerRole}`}
                      episodeTag={episodeTag || formatLabel}
                      coverImage={coverImage}
                      resolvedSource={resolvedSource}
                      fallbackBlobUrl={localBlobUrl}
                      autoPlay={talk.status === 'live'}
                    />
                    {!playableUrl && localBlobUrl && (
                      <div className="px-5 pb-3 text-[11px] font-semibold text-amber-300 bg-slate-950">
                        Local Studio Audio Preview — upload or attach an audio link in Podcast Studio for all members.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-8 text-center text-white space-y-3 max-w-md mx-auto">
                    <Headphones className="w-10 h-10 text-violet-400 mx-auto" />
                    <h3 className="text-base font-bold font-['Space_Grotesk']">
                      {talk.status === 'pending_upload'
                        ? 'Audio Episode Scheduled for Upload'
                        : resolvedSource.warning || 'Audio Stream Not Linked Yet'}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {talk.status === 'pending_upload'
                        ? 'This audio podcast is staged and awaiting its MP3, Spotify, SoundCloud, or Google Drive audio file.'
                        : resolvedSource.warning ||
                          'Once the host attaches the audio track or podcast feed link, playback starts right here.'}
                    </p>
                    {talk.scheduledStart && (
                      <div className="text-xs font-semibold text-violet-300 tabular-nums">
                        Scheduled: {formatScheduledDateTime(talk.scheduledStart)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`bg-slate-950 relative w-full flex items-center justify-center ${
                  isVerticalVideo ? 'py-4 px-4' : 'aspect-video'
                }`}
              >
                {talk.status === 'scheduled' && talk.autoStartOnYouTubeLive && resolvedSource.kind === 'none' ? (
                  <div className="p-6 text-center text-white space-y-4 max-w-lg aspect-video flex flex-col items-center justify-center">
                    <div className="w-12 h-12 rounded-2xl bg-red-600/20 border border-red-400/40 text-red-300 flex items-center justify-center mx-auto">
                      <Satellite className="w-6 h-6 animate-pulse" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-lg font-bold font-['Space_Grotesk']">
                        Listening for YouTube Studio Live Stream
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        As soon as the host clicks Go Live inside YouTube Studio, this stage automatically transitions to the live broadcast.
                      </p>
                    </div>
                    {probe && (
                      <p className="text-[11px] text-amber-200 bg-white/10 px-3 py-1.5 rounded-lg inline-block">
                        {probe.status === 'live'
                          ? `Live YouTube stream detected${probe.title ? `: ${probe.title}` : ''}`
                          : probe.status === 'upcoming'
                          ? `Upcoming stream detected${probe.title ? `: ${probe.title}` : ''}`
                          : probe.error
                          ? probe.error
                          : `Listening for YouTube Studio broadcast (last checked ${new Date(probe.checkedAt).toLocaleTimeString()})`}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={handleCheckYouTubeNow}
                        disabled={checkingYouTube}
                        className="px-4 py-2 rounded-xl bg-white text-slate-900 font-bold text-xs flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCw className={`w-3.5 h-3.5 ${checkingYouTube ? 'animate-spin' : ''}`} />
                        <span>{checkingYouTube ? 'Checking YouTube...' : 'Check Live Status Now'}</span>
                      </button>
                      {isStaff && (
                        <>
                          <a
                            href={studioUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Youtube className="w-3.5 h-3.5" />
                            <span>Open YouTube Studio</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <button
                            type="button"
                            onClick={handleManualGoLive}
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer whitespace-nowrap"
                          >
                            Force Live in App
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ) : resolvedSource.kind === 'iframe' && resolvedSource.src ? (
                  <div
                    className={
                      isVerticalVideo
                        ? 'aspect-[9/16] h-[52dvh] max-h-[540px] w-auto rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-black'
                        : 'w-full h-full'
                    }
                  >
                    <iframe
                      key={`${resolvedSource.src}_${embedNonce}`}
                      src={resolvedSource.src}
                      title={talk.title}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="w-full h-full border-0"
                    />
                  </div>
                ) : resolvedSource.kind === 'video' && resolvedSource.src ? (
                  <div
                    className={
                      isVerticalVideo
                        ? 'aspect-[9/16] h-[52dvh] max-h-[540px] w-auto rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-black'
                        : 'w-full h-full'
                    }
                  >
                    <video
                      src={resolvedSource.src}
                      controls
                      playsInline
                      autoPlay={talk.status === 'live'}
                      className="w-full h-full bg-black"
                    />
                  </div>
                ) : localBlobUrl ? (
                  <div
                    className={
                      isVerticalVideo
                        ? 'aspect-[9/16] h-[52dvh] max-h-[540px] w-auto rounded-2xl overflow-hidden shadow-2xl border border-white/10 relative bg-black'
                        : 'w-full h-full relative'
                    }
                  >
                    <video src={localBlobUrl} controls playsInline className="w-full h-full bg-black" />
                    <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[10px] font-bold">
                      Local Studio Preview (Download &amp; link URL in Podcast Studio for all members)
                    </div>
                  </div>
                ) : (
                  <div className="p-6 text-center text-white space-y-3 max-w-md aspect-video flex flex-col items-center justify-center">
                    <Film className="w-10 h-10 text-slate-400 mx-auto" />
                    <h3 className="text-base font-bold font-['Space_Grotesk']">
                      {talk.status === 'pending_upload'
                        ? 'Recording Scheduled for Upload'
                        : resolvedSource.warning || 'Stream Video Not Linked Yet'}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {talk.status === 'pending_upload'
                        ? 'This episode is prepared and awaiting the recorded video upload from the speaker or host.'
                        : resolvedSource.warning ||
                          'Once the speaker’s YouTube broadcast or recorded video link is attached, playback starts right here.'}
                    </p>
                    {talk.scheduledStart && (
                      <div className="text-xs font-semibold text-blue-300 tabular-nums">
                        Scheduled: {formatScheduledDateTime(talk.scheduledStart)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Player Action Strip */}
            <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-slate-600 tabular-nums">
                <span className="font-semibold text-slate-900">
                  {mediaKind === 'audio' ? 'Audio' : 'Video'} · {formatLabel}
                </span>
                {resolvedSource.kind !== 'none' && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span>{resolvedSource.providerLabel}</span>
                  </>
                )}
                {talk.durationMinutes && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span>{talk.durationMinutes} mins</span>
                  </>
                )}
                {talk.scheduledStart && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span>{formatScheduledDateTime(talk.scheduledStart)}</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {resolvedSource.kind === 'iframe' && (
                  <button
                    type="button"
                    onClick={() => setEmbedNonce((n) => n + 1)}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>Reload Player</span>
                  </button>
                )}
                {(resolvedSource.watchUrl || (playableUrl && !playableUrl.startsWith('data:'))) && (
                  <a
                    href={resolvedSource.watchUrl || playableUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open Source Link</span>
                  </a>
                )}
              </div>
            </div>

            {/* Speaker & Topic Details */}
            <div className="p-4 sm:p-6 space-y-5 bg-white">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold text-blue-700 tabular-nums">
                  {episodeTag && (
                    <>
                      <span className="text-violet-700 font-bold">{episodeTag}</span>
                      <span className="text-slate-300">·</span>
                    </>
                  )}
                  <span>{getTalkDomainFullLabel(talk.domain)}</span>
                  <span className="text-slate-300">·</span>
                  <span>{talk.topicTheme}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-slate-600">
                    Apps: {(talk.targetApps || ['all']).map(getTalkTargetAppLabel).join(', ')}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 font-['Space_Grotesk']">
                  {talk.title}
                </h3>
                {talk.description && (
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
                    {talk.description}
                  </p>
                )}
              </div>

              {/* Speaker Card */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-blue-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                  {talk.speakerName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{talk.speakerName}</span>
                    <span className="text-xs font-semibold text-blue-700 flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5" />
                      {talk.speakerRole}
                    </span>
                  </div>
                  {talk.speakerOrganization && (
                    <div className="text-xs text-slate-600 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-slate-400" />
                      <span>{talk.speakerOrganization}</span>
                    </div>
                  )}
                  {talk.speakerBio && (
                    <p className="text-xs text-slate-600 leading-relaxed pt-1">{talk.speakerBio}</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Audience Q&A & Discussion */}
          <div className="lg:col-span-4 flex flex-col bg-white min-h-[340px] lg:min-h-0">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-bold text-slate-900 font-['Space_Grotesk']">
                  Talk Q&amp;A &amp; Discussion ({messages.length})
                </span>
              </div>
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px]">
                <button
                  type="button"
                  onClick={() => setMsgFilter('all')}
                  className={`px-2 py-1 rounded-md font-semibold cursor-pointer ${
                    msgFilter === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setMsgFilter('questions')}
                  className={`px-2 py-1 rounded-md font-semibold cursor-pointer ${
                    msgFilter === 'questions' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Questions
                </button>
              </div>
            </div>

            {msgError && (
              <div className="p-2.5">
                <PopupMessageNotice variant="error" message={msgError} onDismiss={() => setMsgError(null)} />
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {visibleMessages.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400 space-y-2">
                  <HelpCircle className="w-8 h-8 text-slate-300 mx-auto" />
                  <p>Ask the speaker a question or share a key takeaway from this talk.</p>
                </div>
              ) : (
                visibleMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                      msg.isPinned
                        ? 'bg-amber-50/70 border-amber-200'
                        : msg.type === 'highlight'
                        ? 'bg-blue-50/70 border-blue-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-slate-900 truncate">{msg.senderName}</span>
                        {msg.senderRole !== 'learner' && (
                          <span className="text-[10px] font-bold uppercase text-blue-700">
                            {msg.senderRole === 'educator' ? 'Host' : msg.senderRole}
                          </span>
                        )}
                        {msg.type === 'question' && (
                          <span className="text-[10px] font-bold uppercase text-indigo-700">· Question</span>
                        )}
                        {msg.isPinned && <Pin className="w-3 h-3 text-amber-600 shrink-0" />}
                        {msg.isAnswered && <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />}
                      </div>

                      {(isStaff || (currentUser && msg.userId === currentUser.uid)) && (
                        <div className="flex items-center gap-1 shrink-0">
                          {isStaff && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  void sportechTalksService.updateTalkMessageFlags(talk.id, msg.id, {
                                    isPinned: !msg.isPinned,
                                  })
                                }
                                title="Pin message"
                                className="p-1 rounded hover:bg-white text-slate-400 hover:text-amber-600 cursor-pointer"
                              >
                                <Pin className="w-3 h-3" />
                              </button>
                              {msg.type === 'question' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void sportechTalksService.updateTalkMessageFlags(talk.id, msg.id, {
                                      isAnswered: !msg.isAnswered,
                                    })
                                  }
                                  title="Mark answered"
                                  className="p-1 rounded hover:bg-white text-slate-400 hover:text-emerald-600 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                </button>
                              )}
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => void sportechTalksService.deleteTalkMessage(talk.id, msg.id)}
                            title="Delete message"
                            className="p-1 rounded hover:bg-white text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                    <p className="text-slate-700 leading-relaxed wrap-break-word">{msg.text}</p>
                  </div>
                ))
              )}
            </div>

            {/* Composer */}
            <div className="p-3.5 border-t border-slate-200 bg-slate-50 shrink-0">
              {currentUser ? (
                <form onSubmit={handleSendMessage} className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setMsgType('comment')}
                      className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                        msgType === 'comment'
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      Comment
                    </button>
                    <button
                      type="button"
                      onClick={() => setMsgType('question')}
                      className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                        msgType === 'question'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-600'
                      }`}
                    >
                      Ask Speaker
                    </button>
                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => setMsgType('highlight')}
                        className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                          msgType === 'highlight'
                            ? 'bg-indigo-600 text-white'
                            : 'bg-white border border-slate-200 text-slate-600'
                        }`}
                      >
                        Host Note
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                      maxLength={1500}
                      placeholder={
                        msgType === 'question'
                          ? 'Type a question for the speaker...'
                          : 'Share a thought on this talk...'
                      }
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !msgText.trim()}
                      className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-600">Sign in to join the talk discussion.</span>
                  {onOpenAuthModal && (
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer whitespace-nowrap"
                    >
                      Sign In
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
