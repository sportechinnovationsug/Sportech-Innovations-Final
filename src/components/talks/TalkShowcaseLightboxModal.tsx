import React, { useEffect, useMemo } from 'react';
import {
  X,
  Play,
  Calendar,
  UserCheck,
  ExternalLink,
  Clock,
  Film,
  Image as ImageIcon,
  ArrowRight,
  Edit3,
  Headphones,
  Smartphone,
} from 'lucide-react';
import {
  ShowcaseActionButton,
  SportechTalk,
  SportechTalkShowcaseItem,
} from '../../types';
import { resolveExternalStreamSource } from '../../utils/streamEmbed';
import {
  getShowcaseContentFormatLabel,
  getTalkDomainFullLabel,
  getTalkTargetAppLabel,
  inferShowcaseContentFormat,
  inferShowcaseMediaKind,
  isVerticalPodcastFormat,
  resolveTalkVisualImage,
} from '../../utils/talkHelpers';
import {
  buildPodcastClipSharePayload,
  buildPodcastPortalShareUrl,
} from '../../utils/shareHelpers';
import { ShareButton } from '../common/ShareButton';
import { PodcastAudioPlayer } from './PodcastAudioPlayer';
import { sanitizeSafeHref } from '../../utils/safeHelpers';

interface TalkShowcaseLightboxModalProps {
  item: SportechTalkShowcaseItem | null;
  linkedTalk?: SportechTalk | null;
  isStaff?: boolean;
  onEditOverlay?: (item: SportechTalkShowcaseItem) => void;
  onOpenLinkedTalk?: (talk: SportechTalk) => void;
  onScrollToDirectory?: () => void;
  onClose: () => void;
}

export const TalkShowcaseLightboxModal: React.FC<TalkShowcaseLightboxModalProps> = ({
  item,
  linkedTalk,
  isStaff,
  onEditOverlay,
  onOpenLinkedTalk,
  onScrollToDirectory,
  onClose,
}) => {
  // Task 5.3: the Escape key closes the highlight or poster window.
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);
  const mediaKind = item ? inferShowcaseMediaKind(item) : 'video';
  const contentFormat = item ? inferShowcaseContentFormat(item) : 'highlight';
  const isAudioShowcase =
    Boolean(item) && (mediaKind === 'audio' || contentFormat === 'audio_clip');
  const rawMediaUrl = item
    ? isAudioShowcase
      ? (item.audioUrl || item.videoUrl || '').trim()
      : (item.videoUrl || '').trim()
    : '';

  const streamSource = useMemo(() => {
    if (!item || !rawMediaUrl) return null;
    return resolveExternalStreamSource(rawMediaUrl, {
      autoplay: true,
      preferAudio: isAudioShowcase,
    });
  }, [item, rawMediaUrl, isAudioShowcase]);

  if (!item) return null;

  const isPosterOnly = item.kind === 'upcoming_poster';
  const isVerticalVideo =
    !isPosterOnly &&
    !isAudioShowcase &&
    isVerticalPodcastFormat(contentFormat, item.aspectOrientation, item.videoUrl);
  const coverImage = resolveTalkVisualImage(item.imageUrl, item.videoUrl, item.domain);
  const customButtons = Array.isArray(item.actionButtons) ? item.actionButtons : [];
  const headerBadge =
    item.showBadge === false
      ? getTalkDomainFullLabel(item.domain)
      : item.badgeText?.trim() || getShowcaseContentFormatLabel(contentFormat);

  const renderCustomActionButton = (btn: ShowcaseActionButton) => {
    const styleCls =
      btn.variant === 'dark'
        ? 'bg-slate-800 hover:bg-slate-700 text-white border border-white/15'
        : btn.variant === 'outline'
        ? 'bg-white/10 hover:bg-white/20 text-white border border-white/25'
        : 'bg-blue-600 hover:bg-blue-500 text-white border border-blue-500';

    if (btn.actionType === 'external_link' && sanitizeSafeHref(btn.url)) {
      return (
        <a
          key={btn.id}
          href={sanitizeSafeHref(btn.url)}
          target="_blank"
          rel="noopener noreferrer"
          className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${styleCls}`}
        >
          <span>{btn.label}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      );
    }

    return (
      <button
        key={btn.id}
        type="button"
        onClick={() => {
          if (btn.actionType === 'open_linked_talk' && linkedTalk && onOpenLinkedTalk) {
            onClose();
            onOpenLinkedTalk(linkedTalk);
          } else if (btn.actionType === 'scroll_directory') {
            onClose();
            onScrollToDirectory?.();
          } else {
            onClose();
          }
        }}
        className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${styleCls}`}
      >
        <span>{btn.label}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-6 bg-slate-950/90 backdrop-blur-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl rounded-2xl sm:rounded-3xl bg-slate-900 border border-white/10 shadow-2xl overflow-hidden text-white flex flex-col max-h-[92dvh]"
      >
        {/* Top Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0 bg-slate-950/60">
          <div className="min-w-0 flex items-center gap-2.5 text-xs text-slate-300">
            {isAudioShowcase ? (
              <Headphones className="w-4 h-4 text-blue-300 shrink-0" />
            ) : isVerticalVideo ? (
              <Smartphone className="w-4 h-4 text-pink-400 shrink-0" />
            ) : !isPosterOnly ? (
              <Film className="w-4 h-4 text-blue-400 shrink-0" />
            ) : (
              <ImageIcon className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <span className="font-semibold text-white truncate">{headerBadge}</span>
            {item.showBadge !== false && (
              <>
                <span className="text-slate-600">·</span>
                <span className="truncate text-slate-400">{getTalkDomainFullLabel(item.domain)}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ShareButton
              payload={buildPodcastClipSharePayload({
                id: item.id,
                title: item.title,
                kindLabel: headerBadge,
                speakerName: item.speakerName,
                domainLabel: getTalkDomainFullLabel(item.domain),
                description: item.caption,
                imageUrl: coverImage,
                url: buildPodcastPortalShareUrl(undefined, item.id),
              })}
              label="Share"
              variant="glass"
              size="sm"
              title="Share this highlight or reel"
            />
            {isStaff && onEditOverlay && (
              <button
                type="button"
                onClick={() => onEditOverlay(item)}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Text &amp; Buttons</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Visual Media Stage */}
        <div className="flex-1 overflow-y-auto">
          {isAudioShowcase ? (
            <div className="bg-slate-950 w-full">
              {streamSource ? (
                <PodcastAudioPlayer
                  title={item.title}
                  speakerLine={[item.speakerName, item.speakerRole].filter(Boolean).join(' · ')}
                  episodeTag={item.durationLabel || 'Audio Soundbite'}
                  coverImage={coverImage}
                  resolvedSource={streamSource}
                  autoPlay={true}
                />
              ) : (
                <div className="p-8 text-center text-slate-300 text-xs space-y-2">
                  <Headphones className="w-10 h-10 text-blue-300 mx-auto" />
                  <p>No audio source URL attached to this clip yet.</p>
                </div>
              )}
            </div>
          ) : !isPosterOnly ? (
            <div
              className={`bg-black w-full flex items-center justify-center ${
                isVerticalVideo ? 'py-4 px-4' : 'aspect-video max-h-[62dvh]'
              }`}
            >
              {streamSource?.kind === 'iframe' && streamSource.src ? (
                <div
                  className={
                    isVerticalVideo
                      ? 'aspect-[9/16] h-[58dvh] max-h-[600px] w-auto rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-black'
                      : 'w-full h-full'
                  }
                >
                  <iframe
                    src={streamSource.src}
                    title={item.title}
                    allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    className="w-full h-full border-0"
                  />
                </div>
              ) : streamSource?.kind === 'video' && streamSource.src ? (
                <div
                  className={
                    isVerticalVideo
                      ? 'aspect-[9/16] h-[58dvh] max-h-[600px] w-auto rounded-2xl overflow-hidden shadow-2xl border border-white/10 bg-black'
                      : 'w-full h-full'
                  }
                >
                  <video
                    src={streamSource.src}
                    poster={coverImage}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain"
                  />
                </div>
              ) : (
                <div className="relative w-full h-full aspect-video flex items-center justify-center bg-slate-950">
                  {coverImage && (
                    <img
                      src={coverImage}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover opacity-55"
                    />
                  )}
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-3 bg-slate-950/60">
                    <Play className="w-12 h-12 text-blue-400" />
                    <p className="text-xs sm:text-sm text-slate-200 max-w-md">
                      {streamSource?.warning ||
                        'This highlight link opens directly on its external source.'}
                    </p>
                    {sanitizeSafeHref(item.videoUrl) && (
                      <a
                        href={sanitizeSafeHref(item.videoUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <span>Open Highlight Video</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-slate-950 flex items-center justify-center p-3 sm:p-6 min-h-[220px] max-h-[64dvh]">
              {coverImage ? (
                <img
                  src={coverImage}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[58dvh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
                />
              ) : (
                <div className="text-slate-400 text-xs">No cover image uploaded</div>
              )}
            </div>
          )}

          {/* Editorial Details Footer */}
          <div className="p-5 sm:p-7 space-y-4 bg-slate-900">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
                {item.eyebrowText?.trim() ? (
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-300">
                    {item.eyebrowText.trim()}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 font-medium">
                    {item.eventDateLabel && (
                      <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold tabular-nums">
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.eventDateLabel}</span>
                      </span>
                    )}
                    {item.durationLabel && (
                      <span className="inline-flex items-center gap-1.5 text-blue-300 tabular-nums">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.durationLabel}</span>
                      </span>
                    )}
                    <span>{(item.targetApps || ['all']).map(getTalkTargetAppLabel).join(' · ')}</span>
                  </div>
                )}

                <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                  {item.title}
                </h2>

                {item.speakerName && (
                  <div className="text-xs sm:text-sm text-slate-300 flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-blue-400 shrink-0" />
                    <span className="font-semibold text-white">{item.speakerName}</span>
                    {item.speakerRole && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-300">{item.speakerRole}</span>
                      </>
                    )}
                  </div>
                )}

                {item.caption && (
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl pt-1">
                    {item.caption}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {customButtons.map(renderCustomActionButton)}

                {linkedTalk && onOpenLinkedTalk && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenLinkedTalk(linkedTalk);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>Open Full Talk Stage</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {!isPosterOnly && sanitizeSafeHref(streamSource?.watchUrl) && (
                  <a
                    href={sanitizeSafeHref(streamSource?.watchUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <span>Source Link</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
