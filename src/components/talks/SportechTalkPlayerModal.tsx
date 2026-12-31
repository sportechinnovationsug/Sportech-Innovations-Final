import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useAccountRules } from '../../hooks/useAccountRules';
import { ChildLimitNote } from '../common/ChildLimitNote';
import {
  X,
  ExternalLink,
  RotateCw,
  Clock,
  HelpCircle,
  Send,
  Pin,
  CheckCircle2,
  Trash2,
  Film,
  Youtube,
  Satellite,
  Headphones,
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
import { PodcastSponsorSpot } from './PodcastSponsorSpot';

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
  const { mayChat } = useAccountRules();
  const [embedNonce, setEmbedNonce] = useState(0);
  const [localBlobUrl, setLocalBlobUrl] = useState<string | null>(null);
  const [checkingYouTube, setCheckingYouTube] = useState(false);
  const [, setProbeTick] = useState(0);

  useEffect(() => {
    setTalk(initialTalk);
  }, [initialTalk]);

  // Task 5.3: the Escape key closes the episode window.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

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

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen && Boolean(talk) });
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
      className="fixed inset-0 z-[95] flex items-center justify-center p-2 sm:p-4 bg-black/70 overflow-y-auto"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={talk.title}
    >
      <div className="relative w-full max-w-6xl bg-white rounded-[20px] sm:rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]">
        {/* Top Stage Bar */}
        <div className="px-4 sm:px-6 py-3 bg-white border-b border-[#E6E6E0] flex items-center justify-between gap-3 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[13px] font-semibold min-w-0 ${
              talk.status === 'live' ? 'bg-[#D21F2B] text-white' : 'bg-[#EEF2FF] text-[#1A46D6]'
            }`}
          >
            {talk.status === 'live' ? (
              <span className="w-2 h-2 rounded-full bg-white" aria-hidden="true" />
            ) : talk.status === 'scheduled' ? (
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : mediaKind === 'audio' ? (
              <Headphones className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="min-w-0 wrap-break-word">
              {talk.status === 'live'
                ? 'Live now'
                : talk.status === 'scheduled'
                ? 'Upcoming'
                : talk.status === 'pending_upload'
                ? 'Recording coming soon'
                : formatLabel}
            </span>
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <ShareButton
              payload={buildPodcastEpisodeSharePayload(talk)}
              label="Share"
              variant="light"
              size="sm"
              className="!min-h-[44px] !px-4 !rounded-[14px] !text-[14px]"
              title="Share this podcast episode"
            />
            <button
              type="button"
              onClick={onClose}
              className="w-11 h-11 rounded-full text-black hover:bg-[#F0F0EA] flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
              aria-label="Close podcast player"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Split Layout: Stage + Metadata Left, Audience Q&A Right */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* Left Stage & Speaker Details */}
          <div className="lg:col-span-8 flex flex-col lg:overflow-y-auto bg-white border-b lg:border-b-0 lg:border-r border-[#E6E6E0]">
            {/* Media Player Stage (Audio Deck vs Vertical 9:16 Stage vs Widescreen Video Stage) */}
            {mediaKind === 'audio' ? (
              <div className="bg-[#F7F7F2] w-full">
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
                      <div className="px-5 pb-4 text-[13px] font-semibold text-[#8A4B00]">
                        Only you can hear this preview. Add the audio in Podcast Studio so everyone can listen.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-8 text-center text-black space-y-3 max-w-md mx-auto">
                    <Headphones className="w-10 h-10 text-[#245BFF] mx-auto" aria-hidden="true" />
                    <h3 className="text-[19px] font-bold">
                      {talk.status === 'pending_upload'
                        ? 'This episode is coming soon'
                        : resolvedSource.warning || (talk.status === 'scheduled' ? 'This episode is not out yet' : 'The audio is not ready yet')}
                    </h3>
                    <p className="text-[14px] text-[#5E6168] leading-relaxed">
                      {talk.status === 'pending_upload'
                        ? 'The recording will play here as soon as it is added.'
                        : 'It will play here as soon as it is ready.'}
                    </p>
                    {talk.scheduledStart && (
                      <div className="text-[14px] font-semibold text-[#1A46D6] tabular-nums">
                        Starts {formatScheduledDateTime(talk.scheduledStart)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`bg-black relative w-full flex items-center justify-center ${
                  isVerticalVideo ? 'py-4 px-4' : 'aspect-video'
                }`}
              >
                {talk.status === 'scheduled' && talk.autoStartOnYouTubeLive && resolvedSource.kind === 'none' ? (
                  <div className="p-6 text-center text-white space-y-4 max-w-lg aspect-video flex flex-col items-center justify-center">
                    <div className="w-12 h-12 rounded-2xl bg-red-600/20 border border-red-400/40 text-red-300 flex items-center justify-center mx-auto">
                      <Satellite className="w-6 h-6 animate-pulse" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-[19px] font-bold text-white">
                        Waiting for the live show to start
                      </h3>
                      <p className="text-[14px] text-[#D6D7DB] leading-relaxed">
                        Keep this window open. The show will start here by itself when the host goes live.
                      </p>
                    </div>
                    {isStaff && probe && (
                      <p className="text-[13px] text-amber-200 bg-white/10 px-3 py-1.5 rounded-lg inline-block">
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
                        className="min-h-[44px] px-4 rounded-[14px] bg-white text-black font-semibold text-[14px] flex items-center gap-1.5 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCw className={`w-3.5 h-3.5 ${checkingYouTube ? 'animate-spin' : ''}`} />
                        <span>{checkingYouTube ? 'Checking…' : 'Check again now'}</span>
                      </button>
                      {isStaff && (
                        <>
                          <a
                            href={studioUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[44px] px-4 rounded-[14px] bg-[#D21F2B] hover:bg-[#B01823] text-white font-semibold text-[14px] flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <Youtube className="w-3.5 h-3.5" />
                            <span>Open YouTube Studio</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                          <button
                            type="button"
                            onClick={handleManualGoLive}
                            className="min-h-[44px] px-4 rounded-[14px] bg-[#10803F] hover:bg-[#0C6532] text-white font-semibold text-[14px] cursor-pointer whitespace-nowrap"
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
                    <h3 className="text-[19px] font-bold text-white">
                      {talk.status === 'pending_upload'
                        ? 'This episode is coming soon'
                        : resolvedSource.warning || (talk.status === 'scheduled' ? 'This session has not started yet' : 'The video is not ready yet')}
                    </h3>
                    <p className="text-[14px] text-[#D6D7DB] leading-relaxed">
                      {talk.status === 'pending_upload'
                        ? 'The recording will play here as soon as it is added.'
                        : 'It will play here as soon as it is ready.'}
                    </p>
                    {talk.scheduledStart && (
                      <div className="text-[14px] font-semibold text-white tabular-nums">
                        Starts {formatScheduledDateTime(talk.scheduledStart)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Player Action Strip */}
            <div className="px-4 sm:px-6 py-2 bg-white border-b border-[#E6E6E0] flex flex-wrap items-center justify-between gap-2 text-[13px]">
              <p className="text-[#5E6168] tabular-nums">
                {[
                  formatLabel,
                  talk.durationMinutes ? `${talk.durationMinutes} min` : '',
                  talk.scheduledStart ? formatScheduledDateTime(talk.scheduledStart) : '',
                ].filter(Boolean).join(' · ')}
              </p>

              <div className="flex items-center gap-2 flex-wrap">
                {resolvedSource.kind === 'iframe' && (
                  <button
                    type="button"
                    onClick={() => setEmbedNonce((n) => n + 1)}
                    className="min-h-[40px] px-3 rounded-[12px] text-black hover:bg-[#F0F0EA] font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>Reload player</span>
                  </button>
                )}
                {(resolvedSource.watchUrl || (playableUrl && !playableUrl.startsWith('data:'))) && (
                  <a
                    href={resolvedSource.watchUrl || playableUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3 rounded-[12px] text-black hover:bg-[#F0F0EA] font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
                  >
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    <span>Open original</span>
                  </a>
                )}
              </div>
            </div>

            {/* Speaker & Topic Details */}
            <div className="p-4 sm:p-6 space-y-5 bg-white">
              <div className="space-y-2">
                <p className="text-[13px] text-[#5E6168] tabular-nums">
                  {[mediaKind === 'audio' ? '' : episodeTag, talk.topicTheme || getTalkDomainFullLabel(talk.domain)].filter(Boolean).join(' · ')}
                </p>
                {/* The audio player already shows the title (task 5.3: title shown once). */}
                {mediaKind !== 'audio' && (
                  <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight leading-[1.15] text-black">
                    {talk.title}
                  </h2>
                )}
                {talk.description && (
                  <p className="text-[15px] text-[#3A3C41] leading-relaxed whitespace-pre-line max-w-[65ch]">
                    {talk.description}
                  </p>
                )}
              </div>

              {/* Sponsors (task 8.6) */}
              <PodcastSponsorSpot episode={talk} />

              {/* Speaker Card */}
              <div className="p-4 rounded-[16px] bg-[#F7F7F2] flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-full bg-[#245BFF] text-white font-extrabold text-[16px] flex items-center justify-center shrink-0" aria-hidden="true">
                  {talk.speakerName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[15px] font-bold text-black">{talk.speakerName}</p>
                  <p className="text-[14px] text-[#5E6168]">
                    {[talk.speakerRole, talk.speakerOrganization].filter(Boolean).join(', ')}
                  </p>
                  {talk.speakerBio && (
                    <p className="text-[14px] text-[#3A3C41] leading-relaxed pt-1">{talk.speakerBio}</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Audience Q&A & Discussion */}
          <div className="lg:col-span-4 flex flex-col bg-white min-h-[340px] lg:min-h-0">
            <div className="px-4 py-3 border-b border-[#E6E6E0] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <h3 className="text-[16px] font-bold text-black">
                Questions and comments{messages.length > 0 ? ` (${messages.length})` : ''}
              </h3>
              {messages.length > 0 && (
                <div className="flex items-center gap-1" role="group" aria-label="Which messages to show">
                  {(['all', 'questions'] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={msgFilter === value}
                      onClick={() => setMsgFilter(value)}
                      className={`min-h-[40px] px-3 rounded-full text-[13px] font-semibold cursor-pointer focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 ${
                        msgFilter === value ? 'bg-[#EEF2FF] text-[#1A46D6]' : 'text-black hover:bg-[#F0F0EA]'
                      }`}
                    >
                      {value === 'all' ? 'All' : 'Questions'}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {msgError && (
              <div className="p-2.5">
                <PopupMessageNotice variant="error" message={msgError} onDismiss={() => setMsgError(null)} />
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {visibleMessages.length === 0 ? (
                <div className="py-10 text-center text-[14px] text-[#5E6168] space-y-2">
                  <HelpCircle className="w-8 h-8 text-[#245BFF] mx-auto" aria-hidden="true" />
                  <p>Be the first to ask the speaker a question.</p>
                </div>
              ) : (
                visibleMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3 rounded-[14px] border text-[14px] space-y-1.5 ${
                      msg.isPinned
                        ? 'bg-amber-50/70 border-amber-200'
                        : msg.type === 'highlight'
                        ? 'bg-blue-50/70 border-blue-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-slate-900 min-w-0 wrap-break-word">{msg.senderName}</span>
                        {msg.senderRole !== 'learner' && (
                          <span className="text-[12px] font-semibold text-blue-700">
                            {msg.senderRole === 'educator' ? 'Host' : msg.senderRole}
                          </span>
                        )}
                        {msg.type === 'question' && (
                          <span className="text-[12px] font-semibold text-indigo-700">· Question</span>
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
                              aria-label="Pin message"
                                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white text-[#5E6168] hover:text-amber-600 cursor-pointer"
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
                              aria-label="Mark answered"
                                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white text-[#5E6168] hover:text-emerald-600 cursor-pointer"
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
                              aria-label="Delete message"
                            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-white text-[#5E6168] hover:text-red-600 cursor-pointer"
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
            <div className="p-4 border-t border-[#E6E6E0] bg-[#F7F7F2] shrink-0">
              {currentUser && !mayChat ? (
                <ChildLimitNote about="chat" />
              ) : currentUser ? (
                <form onSubmit={handleSendMessage} className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                    <button
                      type="button"
                      aria-pressed={msgType === 'comment'}
                      onClick={() => setMsgType('comment')}
                      className={`min-h-[40px] px-3.5 rounded-full font-semibold cursor-pointer focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 ${
                        msgType === 'comment'
                          ? 'bg-[#245BFF] text-white border border-[#245BFF]'
                          : 'bg-white border border-[#C9CAC2] text-black'
                      }`}
                    >
                      Comment
                    </button>
                    <button
                      type="button"
                      aria-pressed={msgType === 'question'}
                      onClick={() => setMsgType('question')}
                      className={`min-h-[40px] px-3.5 rounded-full font-semibold cursor-pointer focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 ${
                        msgType === 'question'
                          ? 'bg-[#245BFF] text-white border border-[#245BFF]'
                          : 'bg-white border border-[#C9CAC2] text-black'
                      }`}
                    >
                      Question
                    </button>
                    {isStaff && (
                      <button
                        type="button"
                        aria-pressed={msgType === 'highlight'}
                      onClick={() => setMsgType('highlight')}
                        className={`min-h-[40px] px-3.5 rounded-full font-semibold cursor-pointer focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 ${
                          msgType === 'highlight'
                            ? 'bg-[#245BFF] text-white border border-[#245BFF]'
                            : 'bg-white border border-[#C9CAC2] text-black'
                        }`}
                      >
                        Host note
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                      maxLength={1500}
                      aria-label={msgType === 'question' ? 'Your question' : 'Your comment'}
                      placeholder={
                        msgType === 'question'
                          ? 'Ask the speaker'
                          : 'Write a comment'
                      }
                      className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-[14px] bg-white border border-[#C9CAC2] text-[16px] text-black placeholder:text-[#5E6168] focus:outline-none focus-visible:border-[#245BFF] focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !msgText.trim()}
                      className="btn-primary min-h-[44px] px-4 gap-1.5 text-[14px] shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[14px]">
                  <span className="text-slate-600">Sign in to join the conversation.</span>
                  {onOpenAuthModal && (
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="btn-primary min-h-[44px] px-4 text-[14px]"
                    >
                      Sign in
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
