import React, { useMemo, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  X,
  Play,
  ExternalLink,
  ArrowRight,
  Edit3,
  Headphones,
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
  // Escape closes the window, and Tab stays inside it (task 5.3, polish 10e).
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: Boolean(item), onClose });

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
        ? 'bg-black hover:bg-[#1C1C1F] text-white border border-black'
        : btn.variant === 'outline'
        ? 'bg-white hover:bg-[#F7F7F2] text-black border border-[#C9CAC2]'
        : 'bg-[#245BFF] hover:bg-[#1A46D6] text-white border border-[#245BFF]';

    if (btn.actionType === 'external_link' && sanitizeSafeHref(btn.url)) {
      return (
        <a
          key={btn.id}
          href={sanitizeSafeHref(btn.url)}
          target="_blank"
          rel="noopener noreferrer"
          className={`min-h-[44px] px-4 rounded-[14px] text-[14px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${styleCls}`}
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
        className={`min-h-[44px] px-4 rounded-[14px] text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${styleCls}`}
      >
        <span>{btn.label}</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    );
  };

  return (
    <div
      ref={dialogRef}
      className="fixed inset-0 z-[95] flex items-center justify-center p-2 sm:p-6 bg-black/70 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl rounded-[20px] sm:rounded-[28px] bg-white shadow-2xl overflow-hidden text-black flex flex-col max-h-[92dvh]"
      >
        {/* Top Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-[#E6E6E0] flex items-center justify-between gap-3 shrink-0">
          <span className="min-w-0 inline-flex items-center px-3 py-1 rounded-full text-[13px] font-semibold bg-[#EEF2FF] text-[#1A46D6]">
            <span className="min-w-0 wrap-break-word">{headerBadge}</span>
          </span>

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
              variant="light"
              size="sm"
              className="!min-h-[44px] !px-4 !rounded-[14px] !text-[14px]"
              title="Share this highlight or reel"
            />
            {isStaff && onEditOverlay && (
              <button
                type="button"
                onClick={() => onEditOverlay(item)}
                className="btn-secondary min-h-[44px] px-4 gap-1.5 text-[14px]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span className="sr-only sm:not-sr-only">Edit Text &amp; Buttons</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="w-11 h-11 rounded-full text-black hover:bg-[#F0F0EA] flex items-center justify-center cursor-pointer shrink-0 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Visual Media Stage */}
        <div className="flex-1 overflow-y-auto">
          {isAudioShowcase ? (
            <div className="bg-[#F7F7F2] w-full">
              {streamSource ? (
                <PodcastAudioPlayer
                  title={item.title}
                  speakerLine={[item.speakerName, item.speakerRole].filter(Boolean).join(' · ')}
                  episodeTag={item.durationLabel || 'Short audio clip'}
                  coverImage={coverImage}
                  resolvedSource={streamSource}
                  autoPlay={true}
                />
              ) : (
                <div className="p-8 text-center text-[#5E6168] text-[14px] space-y-2">
                  <Headphones className="w-10 h-10 text-[#245BFF] mx-auto" />
                  <p>This clip has no audio yet.</p>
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
                    <p className="text-[14px] text-white max-w-md">
                      {streamSource?.warning ||
                        'This clip opens on its own website.'}
                    </p>
                    {sanitizeSafeHref(item.videoUrl) && (
                      <a
                        href={sanitizeSafeHref(item.videoUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-primary min-h-[44px] px-4 gap-1.5 text-[14px]"
                      >
                        <span>Open video</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#F3F3EF] flex items-center justify-center p-3 sm:p-6 min-h-[220px] max-h-[64dvh]">
              {coverImage ? (
                <img
                  src={coverImage}
                  alt={item.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[58dvh] w-auto max-w-full rounded-[14px] object-contain"
                />
              ) : (
                <div className="text-[#5E6168] text-[14px]">No picture yet</div>
              )}
            </div>
          )}

          {/* Editorial Details Footer */}
          <div className="p-5 sm:p-7 space-y-4 bg-white">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
                {(item.eyebrowText?.trim() || item.eventDateLabel || item.durationLabel) && (
                  <p className="text-[13px] font-semibold text-[#1A46D6]">
                    {item.eyebrowText?.trim() || [item.eventDateLabel, item.durationLabel].filter(Boolean).join(' · ')}
                  </p>
                )}
                <h2 className="text-[22px] sm:text-[28px] font-extrabold tracking-tight text-black leading-[1.15]">{item.title}</h2>
                {item.speakerName && (
                  <p className="text-[14px] text-[#5E6168]">{[item.speakerName, item.speakerRole].filter(Boolean).join(', ')}</p>
                )}

                {item.caption && (
                  <p className="text-[15px] text-[#3A3C41] leading-relaxed max-w-[65ch] pt-1">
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
                    className="btn-primary min-h-[44px] px-4 gap-2 text-[14px]"
                  >
                    <span>Open full episode</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                {!isPosterOnly && sanitizeSafeHref(streamSource?.watchUrl) && (
                  <a
                    href={sanitizeSafeHref(streamSource?.watchUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary min-h-[44px] px-4 gap-1.5 text-[14px]"
                  >
                    <span>Open original</span>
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
