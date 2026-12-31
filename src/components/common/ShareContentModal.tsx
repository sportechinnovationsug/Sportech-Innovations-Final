import React, { useEffect, useMemo, useState, useRef } from 'react';
import { ReadMore } from './ReadMore';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Send,
  Share2,
  X,
} from 'lucide-react';
import {
  SharePayload,
  SocialShareChannel,
  buildSocialShareChannels,
  getShareBrandTheme,
  inferBrandSection,
} from '../../utils/shareHelpers';
import { generateBrandedShareCardBlob } from '../../utils/shareCardGenerator';
import { SportechInnovationsLogo } from '../SportechInnovationsLogo';
import { SportechFitnessLogo } from '../fitness/SportechFitnessLogo';
import { SportechPodcastLogo } from '../SportechPodcastLogo';
import { SportechLogo } from '../SportechLogo';
import { sanitizeSafeHref } from '../../utils/safeHelpers';

interface ShareContentModalProps {
  isOpen: boolean;
  payload: SharePayload | null;
  onClose: () => void;
}

const CHANNEL_STYLES: Record<
  SocialShareChannel['id'],
  { bg: string; iconBg: string; desc: string }
> = {
  whatsapp: {
    bg: 'hover:border-emerald-300 hover:bg-emerald-50/70',
    iconBg: 'bg-emerald-600 text-white',
    desc: 'Chat & status',
  },
  x: {
    bg: 'hover:border-slate-400 hover:bg-slate-100/80',
    iconBg: 'bg-slate-900 text-white',
    desc: 'Post to feed',
  },
  linkedin: {
    bg: 'hover:border-blue-300 hover:bg-blue-50/70',
    iconBg: 'bg-blue-700 text-white',
    desc: 'Network update',
  },
  telegram: {
    bg: 'hover:border-sky-300 hover:bg-sky-50/70',
    iconBg: 'bg-sky-500 text-white',
    desc: 'Channels & DMs',
  },
  facebook: {
    bg: 'hover:border-indigo-300 hover:bg-indigo-50/70',
    iconBg: 'bg-blue-600 text-white',
    desc: 'Feed or story',
  },
  email: {
    bg: 'hover:border-violet-300 hover:bg-violet-50/70',
    iconBg: 'bg-violet-600 text-white',
    desc: 'Direct mail',
  },
};

export const ShareContentModal: React.FC<ShareContentModalProps> = ({
  isOpen,
  payload,
  onClose,
}) => {
  const [caption, setCaption] = useState('');
  const [selectedHookId, setSelectedHookId] = useState<string>('curiosity');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedPost, setCopiedPost] = useState(false);
  const [downloadingCard, setDownloadingCard] = useState(false);
  const [downloadedCard, setDownloadedCard] = useState(false);
  const [nativeShared, setNativeShared] = useState(false);
  const [coverFailed, setCoverFailed] = useState(false);

  useEffect(() => {
    if (isOpen && payload) {
      const firstHook = payload.hookVariants?.[0];
      setCaption(firstHook ? firstHook.caption : payload.defaultCaption);
      setSelectedHookId(firstHook ? firstHook.id : 'default');
      setCopiedLink(false);
      setCopiedPost(false);
      setDownloadingCard(false);
      setDownloadedCard(false);
      setNativeShared(false);
      setCoverFailed(false);
    }
  }, [isOpen, payload]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const channels = useMemo(() => {
    if (!payload) return [];
    return buildSocialShareChannels(payload, caption);
  }, [payload, caption]);

  const supportsNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen && Boolean(payload) });
  if (!isOpen || !payload) return null;

  const theme = getShareBrandTheme(payload);
  const brandSection = inferBrandSection(payload);
  const hashtagsText = payload.hashtags?.length
    ? payload.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ')
    : '';

  const fullCopyText = [caption.trim(), payload.url, hashtagsText].filter(Boolean).join('\n\n');
  const hasImage = Boolean(payload.imageUrl?.trim()) && !coverFailed;

  const handleSelectHook = (hookId: string, hookCaption: string) => {
    setSelectedHookId(hookId);
    setCaption(hookCaption);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(payload.url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleCopyCreatorPost = async () => {
    try {
      await navigator.clipboard.writeText(fullCopyText);
      setCopiedPost(true);
      setTimeout(() => setCopiedPost(false), 2200);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadBrandedCard = async () => {
    if (downloadingCard) return;
    setDownloadingCard(true);
    try {
      const blob = await generateBrandedShareCardBlob(payload);
      if (!blob) return;
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = payload.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 44);
      a.href = objectUrl;
      a.download = `sportech-share-${slug || 'card'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      setDownloadedCard(true);
      setTimeout(() => setDownloadedCard(false), 2500);
    } catch {
      // Card generation fallback silently handled
    } finally {
      setDownloadingCard(false);
    }
  };

  const handleNativeShare = async () => {
    if (!supportsNativeShare) return;
    try {
      const shareData: ShareData = {
        title: `${payload.title} · ${theme.brandName}`,
        text: `${caption.trim()}${hashtagsText ? `\n${hashtagsText}` : ''}`,
        url: payload.url,
      };
      try {
        const blob = await generateBrandedShareCardBlob(payload);
        if (blob && typeof File !== 'undefined') {
          const cardFile = new File([blob], 'sportech-share-card.png', { type: 'image/png' });
          if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [cardFile] })) {
            shareData.files = [cardFile];
          }
        }
      } catch {
        // Proceed with standard URL + caption share if file sharing isn't supported
      }
      await navigator.share(shareData);
      setNativeShared(true);
      setTimeout(() => setNativeShared(false), 2200);
    } catch {
      // User dismissed native share sheet
    }
  };

  const renderBrandLockup = (variant: 'dark' | 'light' = 'dark', size: 'xs' | 'sm' = 'xs') => {
    const textClass = `text-xs font-extrabold tracking-tight wrap-break-word ${
      variant === 'dark' ? 'text-white' : 'text-slate-900'
    }`;

    if (brandSection === 'sportech-podcast') {
      return (
        <div className="flex items-center gap-2 min-w-0">
          <SportechPodcastLogo
            variant={variant}
            format="icon-only"
            size={size}
            className="shrink-0"
          />
          <span className={textClass}>{theme.brandName}</span>
        </div>
      );
    }
    if (brandSection === 'sportech-fitness') {
      return (
        <div className="flex items-center gap-2 min-w-0">
          <SportechFitnessLogo variant={variant} size="xs" showSlogan={false} className="shrink-0" />
          <span className={textClass}>{theme.brandName}</span>
        </div>
      );
    }
    if (brandSection === 'sportech-innovations') {
      return (
        <div className="flex items-center gap-2 min-w-0">
          <SportechInnovationsLogo
            variant={variant}
            format="icon-only"
            size={size}
            className="shrink-0"
          />
          <span className={textClass}>{theme.brandName}</span>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2 min-w-0">
        <SportechLogo
          format="icon-only"
          size={size === 'xs' ? 'xs' : 'sm'}
          activeService={payload.serviceId || null}
          className="shrink-0"
        />
        <span className={textClass}>{theme.brandName}</span>
      </div>
    );
  };

  const renderChannelGlyph = (id: SocialShareChannel['id']) => {
    switch (id) {
      case 'whatsapp':
        return <MessageCircle className="w-4 h-4" />;
      case 'telegram':
        return <Send className="w-4 h-4" />;
      case 'email':
        return <Mail className="w-4 h-4" />;
      case 'x':
        return <span className="text-xs font-black leading-none">X</span>;
      case 'linkedin':
        return <span className="text-[11px] font-black leading-none">in</span>;
      case 'facebook':
        return <span className="text-xs font-black leading-none">f</span>;
    }
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-heading"
        className="relative w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Brand-Matched Header */}
        <div
          className={`px-5 sm:px-6 py-4 ${theme.headerBgClass} text-white flex items-center justify-between gap-4 border-b border-white/10`}
        >
          <div className="min-w-0 flex items-center gap-3.5">
            <div className="shrink-0">{renderBrandLockup('dark', 'xs')}</div>
            <div className="hidden sm:block h-5 w-px bg-white/15 shrink-0" />
            <div className="min-w-0">
              <h3
                id="share-modal-heading"
                className="text-sm font-bold text-white min-w-0 wrap-break-word tracking-tight"
              >
                Share Branded Link &amp; Promo Card
              </h3>
              <p className="text-[11px] text-slate-300 min-w-0 wrap-break-word">
                Styled for {theme.brandName} so recipients click straight in
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 max-h-[84vh] overflow-y-auto">
          {/* Interactive Branded Link Preview Card (Clickable) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Clickable Branded Link Preview</span>
              <span>Click card to test destination link</span>
            </div>

            <a
              href={sanitizeSafeHref(payload.url)}
              target="_blank"
              rel="noopener noreferrer"
              className="group block rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm hover:shadow-md hover:border-slate-300 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {/* Visual Hero Surface matching In-App Brand Identity */}
              <div
                className="relative w-full aspect-[16/8.2] overflow-hidden flex flex-col justify-between p-4 sm:p-5"
                style={{ backgroundColor: theme.cardDarkBg }}
              >
                {hasImage ? (
                  <>
                    <img
                      src={payload.imageUrl}
                      alt={payload.title}
                      referrerPolicy="no-referrer"
                      onError={() => setCoverFailed(true)}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/55" />
                  </>
                ) : (
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundImage: `radial-gradient(circle at 82% 24%, ${theme.accentHex}55 0%, transparent 56%), linear-gradient(135deg, ${theme.cardDarkBg} 0%, #050811 100%)`,
                    }}
                  >
                    <div
                      className="absolute inset-0 opacity-15"
                      style={{
                        backgroundImage:
                          'linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px)',
                        backgroundSize: '36px 36px',
                      }}
                    />
                  </div>
                )}

                {/* Top Lockup on Card */}
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="px-2.5 py-1.5 rounded-xl bg-slate-950/65 backdrop-blur-xs border border-white/10">
                    {renderBrandLockup('dark', 'xs')}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-white/90 group-hover:text-white transition-colors whitespace-nowrap">
                    <span>Open Link</span>
                    <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </div>

                {/* Bottom Card Title & Clean Unboxed Meta */}
                <div className="relative z-10 space-y-1.5 pt-4">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-slate-200">
                    <span className={theme.accentTextClass}>
                      {payload.badgeText || theme.brandName}
                    </span>
                    {(payload.metaLine || payload.subtitle) && (
                      <>
                        <span aria-hidden="true" className="text-white/40">
                          ·
                        </span>
                        <span className="min-w-0 wrap-break-word max-w-[380px]">
                          {payload.metaLine || payload.subtitle}
                        </span>
                      </>
                    )}
                  </div>
                  <h4
                    className="text-base sm:text-lg font-extrabold text-white leading-snug wrap-break-word"
                    style={{ textWrap: 'balance' }}
                  >
                    {payload.title}
                  </h4>
                </div>
              </div>

              {/* Crisp Card Footer Bar: Summary + High-CTR Click Affordance */}
              <div className="px-4 sm:px-5 py-3.5 bg-white border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5 flex-1">
                  {payload.description && (
                    <ReadMore lines={2} insideButton className="text-xs text-slate-600 leading-relaxed">
                      {payload.description}
                    </ReadMore>
                  )}
                  <div className="text-[11px] font-medium text-slate-400 min-w-0 wrap-break-word">
                    {theme.displayUrlLabel}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 shadow-xs transition-colors ${theme.ctaClass}`}
                >
                  <span>{payload.ctaLabel || 'Open Now'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </div>
            </a>
          </div>

          {/* Direct Branded Link Copy + Branded Promo Card PNG Download */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 items-end">
            <div className="space-y-1.5 min-w-0">
              <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Branded Share Link</span>
              </label>
              <div className="flex items-center gap-2 p-1.5 pl-3 rounded-xl border border-slate-200 bg-slate-50">
                <input
                  type="text"
                  readOnly
                  value={payload.url}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Branded share link"
                  className="flex-1 min-w-0 bg-transparent text-xs font-mono text-slate-700 focus:outline-none truncate"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                    copiedLink
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-950 hover:bg-blue-600 text-white'
                  }`}
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadBrandedCard}
              disabled={downloadingCard}
              className={`h-[44px] px-4 rounded-xl text-xs font-bold border flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                downloadedCard
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-900'
              }`}
              title="Download a 1200×630 Sportech-branded promo card image to attach alongside your link"
            >
              {downloadingCard ? (
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              ) : downloadedCard ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <ImageIcon className="w-4 h-4 text-slate-700" />
              )}
              <span>
                {downloadingCard
                  ? 'Rendering Card...'
                  : downloadedCard
                  ? 'Card Saved!'
                  : 'Download Branded Card'}
              </span>
              {!downloadingCard && !downloadedCard && (
                <Download className="w-3.5 h-3.5 text-slate-500" />
              )}
            </button>
          </div>

          {/* Catchy Creator Hook Presets & Message Composer */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <label className="text-xs font-semibold text-slate-700">
                  Catchy Post Hook
                </label>
                {payload.hookVariants && payload.hookVariants.length > 0 && (
                  <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                    {payload.hookVariants.map((hook) => (
                      <button
                        key={hook.id}
                        type="button"
                        onClick={() => handleSelectHook(hook.id, hook.caption)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          selectedHookId === hook.id
                            ? 'bg-white text-slate-900 shadow-2xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {hook.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleCopyCreatorPost}
                className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                  copiedPost
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {copiedPost ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPost ? 'Post + Link Copied' : 'Copy Post + Link'}</span>
              </button>
            </div>

            <textarea
              rows={2}
              value={caption}
              onChange={(e) => {
                setCaption(e.target.value);
                setSelectedHookId('custom');
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 resize-none"
              placeholder="Write a catchy message to encourage clicks..."
            />

            {hashtagsText && (
              <p className="text-[11px] font-medium text-slate-500">
                {hashtagsText}
              </p>
            )}
          </div>

          {/* Native System Share & Social Channels */}
          <div className="space-y-2.5 pt-1 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Send Directly To
              </span>
              {supportsNativeShare && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors whitespace-nowrap ${theme.ctaClass}`}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{nativeShared ? 'Shared!' : 'Share via Device'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {channels.map((ch) => {
                const style = CHANNEL_STYLES[ch.id];
                return (
                  <a
                    key={ch.id}
                    href={sanitizeSafeHref(ch.href)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`p-2.5 rounded-xl border border-slate-200 bg-white flex items-center gap-2.5 transition-all ${style.bg}`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${style.iconBg}`}
                    >
                      {renderChannelGlyph(ch.id)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 min-w-0 wrap-break-word">{ch.label}</div>
                      <div className="text-[10px] text-slate-500 min-w-0 wrap-break-word">{style.desc}</div>
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
};
