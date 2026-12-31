import React, { useEffect, useMemo, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  Film,
  Send,
  Image as ImageIcon,
  Plus,
  Upload,
  Edit3,
  Trash2,
  X,
  Eye,
  EyeOff,
  Sparkles,
  Calendar,
  Clock,
  Play,
  CheckCircle2,
  UserCheck,
  Link2,
  Type,
  Tag,
  MousePointerClick,
  ArrowUp,
  ArrowDown,
  Eraser,
  Headphones,
  Smartphone,
  Clapperboard,
} from 'lucide-react';
import {
  PodcastCategory,
  PodcastLanguage,
  PodcastMediaKind,
  ServiceId,
  ShowcaseActionButton,
  ShowcaseAspectOrientation,
  ShowcaseButtonActionType,
  ShowcaseButtonVariant,
  ShowcaseContentFormat,
  SportechTalk,
  SportechTalkShowcaseItem,
  TalkShowcaseItemKind,
  TalkTargetApp,
  TalkTopicDomain,
} from '../../types';
import { sportechTalksService } from '../../services/sportechTalksService';
import { podcastReviewService, REVIEW_STATUS_LABELS } from '../../services/podcastReviewService';
import { educationService } from '../../services/educationService';
import {
  CUSTOM_SPORT_TOPIC_VALUE,
  PODCAST_CATEGORY_OPTIONS,
  PODCAST_LANGUAGES,
  PODCAST_SPORT_OPTIONS,
  podcastSportOptions,
  PODCAST_TECH_TOPIC_OPTIONS,
  SHOWCASE_HIGHLIGHT_FORMAT_OPTIONS,
  TALK_DOMAIN_LIST,
  TALK_SPEAKER_ROLE_PRESETS,
  TALK_TARGET_APP_OPTIONS,
  compressImageForFirestore,
  extractVideoFramePoster,
  getPodcastCategoryLabel,
  getShowcaseContentFormatLabel,
  getTalkDomainLabel,
  getTalkTargetAppLabel,
  inferShowcaseContentFormat,
  inferShowcaseMediaKind,
  inferTalkCategory,
  inferTalkLanguage,
  inferTalkSportTopic,
  mapPodcastCategoryToDefaultDomain,
  readSmallAudioClipForFirestore,
  readSmallVideoClipForFirestore,
  resolveTalkVisualImage,
} from '../../utils/talkHelpers';
import {
  getYouTubeThumbnailUrl,
  normalizeExternalStreamUrl,
  resolveExternalStreamSource,
  validateYouTubeLiveUrl,
} from '../../utils/streamEmbed';
import { getReadableErrorMessage } from '../../firebase/errors';
import { notifyPopupError } from '../../utils/safeHelpers';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { PodcastAudioPlayer } from '../talks/PodcastAudioPlayer';
import { TalkShowcaseLightboxModal } from '../talks/TalkShowcaseLightboxModal';
import {
  TalkShowcaseOverlayEditorModal,
  getShowcaseButtonClassName,
} from '../talks/TalkShowcaseOverlayEditorModal';

interface TalkShowcaseAdminSectionProps {
  kind: TalkShowcaseItemKind;
  items: SportechTalkShowcaseItem[];
  talks: SportechTalk[];
  isAdmin: boolean;
  /** Task 5.2c: categories a Podcast team member handles (undefined for admins). */
  memberCategories?: PodcastCategory[];
  selectedService: ServiceId | 'all';
  currentUser: {
    uid: string;
    displayName: string;
    email?: string;
    role: 'educator' | 'admin';
  };
}

export const TalkShowcaseAdminSection: React.FC<TalkShowcaseAdminSectionProps> = ({
  kind,
  items,
  talks,
  isAdmin,
  memberCategories,
  selectedService,
  currentUser,
}) => {
  const allowedCategoryOptions = useMemo(
    () =>
      isAdmin || !memberCategories
        ? PODCAST_CATEGORY_OPTIONS
        : PODCAST_CATEGORY_OPTIONS.filter((c) => memberCategories.includes(c.id)),
    [isAdmin, memberCategories],
  );
  const [reviewChoice, setReviewChoice] = useState<'draft' | 'in_review'>('in_review');
  const sendItemForReview = async (item: SportechTalkShowcaseItem) => {
    try {
      await podcastReviewService.sendForReview('showcase', item.id);
      setActionSuccess(`"${item.title}" was sent to the Podcast admin for review.`);
      window.setTimeout(() => setActionSuccess(null), 5000);
    } catch (err) {
      notifyPopupError({
        title: 'Could not send for review',
        where: 'Podcast Studio',
        message: getReadableErrorMessage(err, 'Could not send it for review.'),
      });
    }
  };
  const isVideoMode = kind === 'video_highlight';

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<SportechTalkShowcaseItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [processingMedia, setProcessingMedia] = useState(false);

  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [formError, setFormErrorState] = useState<string | null>(null);

  const [previewItem, setPreviewItem] = useState<SportechTalkShowcaseItem | null>(null);
  const [overlayEditItem, setOverlayEditItem] = useState<SportechTalkShowcaseItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SportechTalkShowcaseItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [formatFilter, setFormatFilter] = useState<'all' | ShowcaseContentFormat>('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | PodcastLanguage>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PodcastCategory>('all');
  const [sportTopicFilter, setSportTopicFilter] = useState<string>('all');
  const [sportOptions, setSportOptions] = useState<string[]>(PODCAST_SPORT_OPTIONS);

  useEffect(() => {
    void educationService.getSports().then((remoteSports) => {
      const merged = podcastSportOptions(remoteSports);
      setSportOptions(merged);
    });
  }, []);

  // Form fields
  const [contentFormat, setContentFormat] = useState<ShowcaseContentFormat>(
    isVideoMode ? 'short' : 'poster'
  );
  const [mediaKind, setMediaKind] = useState<PodcastMediaKind>('video');
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [showBadge, setShowBadge] = useState(true);
  const [eyebrowText, setEyebrowText] = useState('');
  const [showOverlayText, setShowOverlayText] = useState(true);
  const [actionButtons, setActionButtons] = useState<ShowcaseActionButton[]>([]);
  const [language, setLanguage] = useState<PodcastLanguage>('English');
  const [podcastCategory, setPodcastCategory] = useState<PodcastCategory>('sports_tech');
  const [sportTopicPreset, setSportTopicPreset] = useState<string>(PODCAST_SPORT_OPTIONS[0] || '');
  const [customSportTopic, setCustomSportTopic] = useState('');
  const [domain, setDomain] = useState<TalkTopicDomain>('sports_tech');
  const [targetApps, setTargetApps] = useState<TalkTargetApp[]>(['all']);
  const [speakerName, setSpeakerName] = useState('');
  const [speakerRole, setSpeakerRole] = useState(TALK_SPEAKER_ROLE_PRESETS[0]);
  const [imageUrl, setImageUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [durationLabel, setDurationLabel] = useState('');
  const [eventDateLabel, setEventDateLabel] = useState('');
  const [aspectOrientation, setAspectOrientation] = useState<ShowcaseAspectOrientation>('landscape');
  const [linkedTalkId, setLinkedTalkId] = useState('');
  const [displayOrder, setDisplayOrder] = useState(1);
  const [publicationStatus, setPublicationStatus] = useState<'published' | 'draft'>('published');
  const [featured, setFeatured] = useState(false);

  const setFormError = (msg: string | null) => {
    setFormErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: isVideoMode ? 'Creator Clip / Short Issue' : 'Upcoming Poster Issue',
        where: 'Sportech Podcast Showcase Uploader',
        message: msg,
        source: 'TalkShowcaseAdminSection',
      });
    }
  };

  const baseKindItems = useMemo(() => {
    return items.filter((item) => {
      if (item.kind !== kind) return false;
      if (!isAdmin && item.createdBy !== currentUser.uid) return false;
      return true;
    });
  }, [items, kind, isAdmin, currentUser.uid]);

  const { sportFilterList, techFilterList } = useMemo(() => {
    const sportsSet = new Set<string>(sportOptions);
    const techSet = new Set<string>(PODCAST_TECH_TOPIC_OPTIONS);
    baseKindItems.forEach((item) => {
      const clean = (item.sportTopic || '').trim();
      if (!clean) return;
      if (inferTalkCategory(item) === 'tech') techSet.add(clean);
      else sportsSet.add(clean);
    });
    return {
      sportFilterList: Array.from(sportsSet),
      techFilterList: Array.from(techSet),
    };
  }, [baseKindItems, sportOptions]);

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

  const filteredItems = useMemo(() => {
    return baseKindItems.filter((item) => {
      if (isVideoMode && formatFilter !== 'all' && inferShowcaseContentFormat(item) !== formatFilter) {
        return false;
      }
      if (languageFilter !== 'all' && inferTalkLanguage(item) !== languageFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && inferTalkCategory(item) !== categoryFilter) {
        return false;
      }
      if (
        sportTopicFilter !== 'all' &&
        inferTalkSportTopic(item).toLowerCase() !== sportTopicFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [baseKindItems, isVideoMode, formatFilter, languageFilter, categoryFilter, sportTopicFilter]);

  const formatCounts = useMemo(() => {
    const map: Record<string, number> = { all: baseKindItems.length };
    SHOWCASE_HIGHLIGHT_FORMAT_OPTIONS.forEach((opt) => {
      map[opt.id] = baseKindItems.filter((i) => inferShowcaseContentFormat(i) === opt.id).length;
    });
    return map;
  }, [baseKindItems]);

  const applyFormatPreset = (fmt: ShowcaseContentFormat) => {
    setContentFormat(fmt);
    const meta = SHOWCASE_HIGHLIGHT_FORMAT_OPTIONS.find((o) => o.id === fmt);
    if (meta) {
      setMediaKind(meta.mediaKind);
      setAspectOrientation(meta.defaultOrientation);
      setDurationLabel(meta.defaultDuration);
    } else {
      setMediaKind('video');
    }
  };

  const openModal = (item?: SportechTalkShowcaseItem, presetFormat?: ShowcaseContentFormat) => {
    setFormErrorState(null);
    if (item) {
      const inferredFmt = inferShowcaseContentFormat(item);
      const inferredKind = inferShowcaseMediaKind(item);
      setEditingItem(item);
      setContentFormat(inferredFmt);
      setMediaKind(inferredKind);
      setTitle(item.title);
      setCaption(item.caption || '');
      setBadgeText(item.badgeText || '');
      setShowBadge(item.showBadge !== false);
      setEyebrowText(item.eyebrowText || '');
      setShowOverlayText(item.showOverlayText !== false);
      setActionButtons(
        Array.isArray(item.actionButtons) ? item.actionButtons.map((b) => ({ ...b })) : []
      );
      setDomain(item.domain);
      const inferredLang = inferTalkLanguage(item);
      const inferredCat = inferTalkCategory(item);
      const existingTopic = inferTalkSportTopic(item);
      setLanguage(inferredLang);
      setPodcastCategory(inferredCat);
      const presetPool = inferredCat === 'tech' ? PODCAST_TECH_TOPIC_OPTIONS : sportOptions;
      if (!existingTopic) {
        setSportTopicPreset(presetPool[0] || '');
        setCustomSportTopic('');
      } else if (presetPool.includes(existingTopic)) {
        setSportTopicPreset(existingTopic);
        setCustomSportTopic('');
      } else {
        setSportTopicPreset(CUSTOM_SPORT_TOPIC_VALUE);
        setCustomSportTopic(existingTopic);
      }
      setTargetApps(item.targetApps?.length ? item.targetApps : ['all']);
      setSpeakerName(item.speakerName || '');
      setSpeakerRole(item.speakerRole || TALK_SPEAKER_ROLE_PRESETS[0]);
      setImageUrl(item.imageUrl || '');
      setVideoUrl(item.videoUrl || '');
      setAudioUrl(item.audioUrl || '');
      setDurationLabel(item.durationLabel || '01:45 Reel');
      setEventDateLabel(item.eventDateLabel || '');
      setAspectOrientation(item.aspectOrientation || 'landscape');
      setLinkedTalkId(item.linkedTalkId || '');
      setDisplayOrder(item.displayOrder ?? 1);
      setPublicationStatus(item.publicationStatus || 'published');
      setFeatured(Boolean(item.featured));
      setReviewChoice(item.reviewStatus === 'draft' ? 'draft' : 'in_review');
    } else {
      const initialFmt: ShowcaseContentFormat = isVideoMode
        ? presetFormat || (formatFilter !== 'all' ? formatFilter : 'short')
        : 'poster';
      const meta = SHOWCASE_HIGHLIGHT_FORMAT_OPTIONS.find((o) => o.id === initialFmt);
      setEditingItem(null);
      setContentFormat(initialFmt);
      setMediaKind(meta?.mediaKind || 'video');
      setTitle('');
      setCaption('');
      setBadgeText('');
      setShowBadge(true);
      setEyebrowText('');
      setShowOverlayText(true);
      setActionButtons([]);
      setLanguage('English');
      setPodcastCategory(
        isAdmin || allowedCategoryOptions.some((c) => c.id === 'sports_tech')
          ? 'sports_tech'
          : allowedCategoryOptions[0]?.id || 'sports_tech',
      );
      setReviewChoice('in_review');
      setSportTopicPreset(sportOptions[0] || 'Football');
      setCustomSportTopic('');
      setDomain('sports_tech');
      setTargetApps(selectedService === 'all' ? ['all'] : [selectedService]);
      setSpeakerName(currentUser.displayName || '');
      setSpeakerRole(TALK_SPEAKER_ROLE_PRESETS[0]);
      setImageUrl('');
      setVideoUrl('');
      setAudioUrl('');
      setDurationLabel('');
      setEventDateLabel('');
      setAspectOrientation(meta?.defaultOrientation || (isVideoMode ? 'portrait' : 'portrait'));
      setLinkedTalkId('');
      setDisplayOrder(baseKindItems.length + 1);
      setPublicationStatus('published');
      setFeatured(baseKindItems.length === 0);
    }
    setModalOpen(true);
  };

  const handlePodcastCategoryChange = (nextCategory: PodcastCategory) => {
    setPodcastCategory(nextCategory);
    setDomain(mapPodcastCategoryToDefaultDomain(nextCategory));
    const nextPool = nextCategory === 'tech' ? PODCAST_TECH_TOPIC_OPTIONS : sportOptions;
    if (sportTopicPreset !== CUSTOM_SPORT_TOPIC_VALUE && !nextPool.includes(sportTopicPreset)) {
      setSportTopicPreset(nextPool[0] || '');
    }
  };

  const handleAddActionButton = () => {
    if (actionButtons.length >= 4) return;
    setActionButtons((prev) => [
      ...prev,
      {
        id: `btn_${Date.now()}_${prev.length + 1}`,
        label: prev.length === 0 ? 'Register Now' : 'Learn More',
        actionType: 'open_preview',
        url: '',
        variant: prev.length === 0 ? 'primary' : 'outline',
      },
    ]);
  };

  const handleUpdateActionButton = (idx: number, patch: Partial<ShowcaseActionButton>) => {
    setActionButtons((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  const handleMoveActionButton = (idx: number, direction: -1 | 1) => {
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= actionButtons.length) return;
    setActionButtons((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleRemoveActionButton = (idx: number) => {
    setActionButtons((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleToggleTargetApp = (appId: TalkTargetApp) => {
    if (appId === 'all') {
      setTargetApps(['all']);
      return;
    }
    setTargetApps((prev) => {
      const withoutAll = prev.filter((id) => id !== 'all');
      if (withoutAll.includes(appId)) {
        const remaining = withoutAll.filter((id) => id !== appId);
        return remaining.length > 0 ? remaining : ['all'];
      }
      return [...withoutAll, appId];
    });
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingMedia(true);
    setFormErrorState(null);
    try {
      const compressed = await compressImageForFirestore(file, 235000);
      setImageUrl(compressed.dataUrl);
    } catch (err) {
      setFormError(getReadableErrorMessage(err, 'Could not process image file.'));
    } finally {
      setProcessingMedia(false);
      e.target.value = '';
    }
  };

  const handleVideoFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingMedia(true);
    setFormErrorState(null);
    try {
      if (!imageUrl.trim()) {
        const autoFrame = await extractVideoFramePoster(file);
        if (autoFrame) setImageUrl(autoFrame);
      }

      const clip = await readSmallVideoClipForFirestore(file, 390000);
      setVideoUrl(clip.dataUrl);
    } catch (err) {
      setFormError(
        getReadableErrorMessage(
          err,
          'Upload longer HD video highlights or Shorts to YouTube, Google Drive, or Vimeo and paste the URL.'
        )
      );
    } finally {
      setProcessingMedia(false);
      e.target.value = '';
    }
  };

  const handleAudioFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessingMedia(true);
    setFormErrorState(null);
    try {
      const clip = await readSmallAudioClipForFirestore(file, 390000);
      setAudioUrl(clip.dataUrl);
    } catch (err) {
      setFormError(
        getReadableErrorMessage(
          err,
          'For longer audio episodes, host on Spotify, SoundCloud, Apple Podcasts, or Google Drive and paste the link.'
        )
      );
    } finally {
      setProcessingMedia(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrorState(null);

    if (!title.trim()) {
      setFormError(`Please enter a title for this ${getShowcaseContentFormatLabel(contentFormat).toLowerCase()}.`);
      return;
    }

    let finalVideoUrl = videoUrl.trim() ? normalizeExternalStreamUrl(videoUrl.trim()) : undefined;
    let finalAudioUrl = audioUrl.trim() ? normalizeExternalStreamUrl(audioUrl.trim()) : undefined;
    let finalImageUrl = imageUrl.trim() || undefined;
    const isAudioClip = isVideoMode && contentFormat === 'audio_clip';

    if (isAudioClip) {
      if (!finalAudioUrl) {
        setFormError('Paste a Spotify, SoundCloud, Apple Podcasts, Google Drive, or MP3 audio link — or upload an audio bite (<390KB).');
        return;
      }
      finalVideoUrl = undefined;
    } else if (isVideoMode) {
      finalAudioUrl = undefined;
      if (!finalVideoUrl) {
        setFormError('Paste a YouTube, YouTube Shorts, Reels, Vimeo, Google Drive, or MP4 video URL — or upload a short clip.');
        return;
      }
      if (!/^data:video\//i.test(finalVideoUrl)) {
        const ytCheck = validateYouTubeLiveUrl(finalVideoUrl);
        if (ytCheck.isYouTube && !ytCheck.isEmbeddable) {
          setFormError(ytCheck.message || 'Paste a valid YouTube Video or Shorts URL.');
          return;
        }
        if (!finalImageUrl) {
          const ytThumb = getYouTubeThumbnailUrl(finalVideoUrl);
          if (ytThumb) finalImageUrl = ytThumb;
        }
      }
    } else {
      finalAudioUrl = undefined;
      finalVideoUrl = undefined;
      if (!finalImageUrl) {
        setFormError('Upload an image/poster or paste an image URL for this upcoming talk.');
        return;
      }
    }

    for (let i = 0; i < actionButtons.length; i += 1) {
      const btn = actionButtons[i];
      if (!btn.label.trim()) {
        setFormError(`Image Button #${i + 1} needs a label (or delete that button).`);
        return;
      }
      if (btn.actionType === 'external_link') {
        const normalizedBtnUrl = normalizeExternalStreamUrl(btn.url || '');
        if (!normalizedBtnUrl || !/^https?:\/\//i.test(normalizedBtnUrl)) {
          setFormError(`Button "${btn.label}" needs a valid https:// external URL.`);
          return;
        }
      }
    }

    const resolvedSportTopic =
      sportTopicPreset === CUSTOM_SPORT_TOPIC_VALUE
        ? customSportTopic.trim()
        : sportTopicPreset.trim();
    if (sportTopicPreset === CUSTOM_SPORT_TOPIC_VALUE && !resolvedSportTopic) {
      setFormError(
        podcastCategory === 'tech'
          ? 'Write your custom Tech topic or choose one from the dropdown.'
          : 'Write your custom Sport name or choose one from the dropdown.'
      );
      return;
    }

    setSaving(true);
    try {
      const saved = await sportechTalksService.saveTalkShowcaseItem({
        id: editingItem?.id,
        kind,
        mediaKind: isAudioClip ? 'audio' : isVideoMode ? mediaKind : 'video',
        contentFormat: isVideoMode ? contentFormat : 'poster',
        title: title.trim(),
        caption: caption.trim() || undefined,
        badgeText: badgeText.trim() || undefined,
        showBadge,
        eyebrowText: eyebrowText.trim() || undefined,
        showOverlayText,
        actionButtons: actionButtons.map((b) => ({
          ...b,
          label: b.label.trim().slice(0, 40),
          url:
            b.actionType === 'external_link' && b.url?.trim()
              ? normalizeExternalStreamUrl(b.url.trim())
              : undefined,
        })),
        domain,
        language,
        podcastCategory,
        sportTopic: resolvedSportTopic || undefined,
        targetApps: targetApps.length > 0 ? targetApps : ['all'],
        speakerName: speakerName.trim() || undefined,
        speakerRole: speakerName.trim() ? speakerRole.trim() || undefined : undefined,
        imageUrl: finalImageUrl,
        videoUrl: isVideoMode && !isAudioClip ? finalVideoUrl : undefined,
        audioUrl: isAudioClip ? finalAudioUrl : undefined,
        durationLabel: isVideoMode ? durationLabel.trim() || undefined : undefined,
        eventDateLabel: !isVideoMode ? eventDateLabel.trim() || undefined : undefined,
        aspectOrientation,
        linkedTalkId: linkedTalkId.trim() || undefined,
        featured: isAdmin ? featured : Boolean(editingItem?.featured),
        displayOrder: Math.max(0, Math.min(10000, Number(displayOrder) || 0)),
        publicationStatus: isAdmin ? publicationStatus : editingItem?.publicationStatus || 'draft',
        reviewStatus: isAdmin
          ? editingItem?.reviewStatus
          : editingItem?.publicationStatus === 'published'
            ? editingItem.reviewStatus
            : reviewChoice,
        createdBy: editingItem?.createdBy || currentUser.uid,
        createdByName: editingItem?.createdByName || currentUser.displayName,
        createdAt: editingItem?.createdAt,
      });

      setModalOpen(false);
      setActionSuccess(
        saved.publicationStatus === 'published'
          ? `${getShowcaseContentFormatLabel(contentFormat)} "${saved.title}" saved and live on Sportech Podcast.`
          : saved.reviewStatus === 'in_review'
            ? `"${saved.title}" saved and sent to the Podcast admin for review.`
            : `"${saved.title}" saved as a draft.`
      );
      window.setTimeout(() => setActionSuccess(null), 5000);
    } catch (err) {
      setFormError(getReadableErrorMessage(err, 'Unable to save showcase media item.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await sportechTalksService.deleteTalkShowcaseItem(deleteTarget.id);
      setDeleteTarget(null);
      setActionSuccess(`Removed "${deleteTarget.title}" from Sportech Podcast.`);
      window.setTimeout(() => setActionSuccess(null), 4000);
    } catch (err) {
      setFormError(getReadableErrorMessage(err, 'Failed to delete showcase item.'));
    } finally {
      setDeleting(false);
    }
  };

  const liveVideoPreview = useMemo(() => {
    if (!isVideoMode || contentFormat === 'audio_clip' || !videoUrl.trim()) return null;
    return resolveExternalStreamSource(videoUrl.trim(), { autoplay: false });
  }, [isVideoMode, contentFormat, videoUrl]);

  const liveAudioPreview = useMemo(() => {
    if (!isVideoMode || contentFormat !== 'audio_clip' || !audioUrl.trim()) return null;
    return resolveExternalStreamSource(audioUrl.trim(), { autoplay: false, preferAudio: true });
  }, [isVideoMode, contentFormat, audioUrl]);

  return (
    <div className="space-y-5">
      {actionSuccess && (
        <PopupMessageNotice
          variant="success"
          message={actionSuccess}
          onDismiss={() => setActionSuccess(null)}
        />
      )}

      {/* Section Intro & Upload Trigger */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-700">
              {isVideoMode ? <Clapperboard className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />}
              <span>
                {isVideoMode
                  ? 'Shorts, Reels, Video Highlights & Audio Soundbites'
                  : 'Upcoming Episodes Visual Flyer Gallery'}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
              {isVideoMode
                ? 'Curate Vertical Shorts, Reels, Highlights & Audio Clips'
                : 'Upload Images & Posters of Upcoming Episodes'}
            </h3>
            <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
              {isVideoMode
                ? 'Publish specific creator formats: 9:16 Video Shorts, Creator Reels, Widescreen 16:9 Highlights, Episode Trailers, and Audio Soundbites.'
                : 'Upload event flyers, guest speaker announcements, and promotional graphics for upcoming Sportech Podcast episodes.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isVideoMode ? (
              <>
                <button
                  type="button"
                  onClick={() => openModal(undefined, 'short')}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5 text-pink-400" />
                  <span>Add Short / Reel</span>
                </button>
                <button
                  type="button"
                  onClick={() => openModal(undefined, 'audio_clip')}
                  className="px-3.5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1B47D6] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <Headphones className="w-3.5 h-3.5" />
                  <span>Add Audio Soundbite</span>
                </button>
                <button
                  type="button"
                  onClick={() => openModal(undefined, 'highlight')}
                  className="px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Video Highlight</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => openModal()}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Upload Episode Poster</span>
              </button>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          {isVideoMode ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setFormatFilter('all')}
                className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer tabular-nums ${
                  formatFilter === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                All ({formatCounts.all || 0})
              </button>
              {SHOWCASE_HIGHLIGHT_FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFormatFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-xl font-semibold cursor-pointer tabular-nums ${
                    formatFilter === opt.id
                      ? opt.mediaKind === 'audio'
                        ? 'bg-[#245BFF] text-white'
                        : 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {opt.shortLabel} ({formatCounts[opt.id] || 0})
                </button>
              ))}
            </div>
          ) : (
            <div className="text-[11px] font-semibold text-slate-500">
              Filter posters by Language, Podcast Category &amp; Sport / Tech Focus
            </div>
          )}

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value as 'all' | PodcastLanguage)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
            >
              <option value="all">Language: All</option>
              {PODCAST_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => handleCategoryFilterChange(e.target.value as 'all' | PodcastCategory)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
            >
              <option value="all">Category: All</option>
              {PODCAST_CATEGORY_OPTIONS.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.label}
                </option>
              ))}
            </select>
            <select
              value={sportTopicFilter}
              onChange={(e) => setSportTopicFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
            >
              <option value="all">
                {categoryFilter === 'tech'
                  ? 'All Tech Topics'
                  : categoryFilter === 'sports' || categoryFilter === 'sports_tech'
                  ? 'All Sports'
                  : 'Sport / Tech: All'}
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
          </div>
        </div>
      </div>

      {/* Showcase Items Grid */}
      {filteredItems.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-dashed border-slate-300 text-center space-y-3">
          {isVideoMode ? (
            <Film className="w-10 h-10 text-slate-300 mx-auto" />
          ) : (
            <ImageIcon className="w-10 h-10 text-slate-300 mx-auto" />
          )}
          <h4 className="text-base font-bold text-slate-900">
            {isVideoMode
              ? formatFilter === 'all'
                ? 'No Shorts, Reels, Highlights or Audio Clips Added Yet'
                : `No ${getShowcaseContentFormatLabel(formatFilter)} Items Yet`
              : 'No Upcoming Episode Posters Uploaded Yet'}
          </h4>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {isVideoMode
              ? 'Publish vertical 9:16 Shorts, Creator Reels, 16:9 Highlights, Trailers, or Audio Soundbites to feature on Sportech Podcast.'
              : 'Upload event posters and speaker flyers so visitors see upcoming episodes visually.'}
          </p>
          <button
            type="button"
            onClick={() => openModal()}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>
              {isVideoMode ? 'Create First Clip / Soundbite' : 'Upload First Episode Poster'}
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredItems.map((item) => {
            const thumb = resolveTalkVisualImage(item.imageUrl, item.videoUrl, item.domain);
            const linked = item.linkedTalkId ? talks.find((t) => t.id === item.linkedTalkId) : null;
            const itemFormat = inferShowcaseContentFormat(item);
            const itemIsAudio = inferShowcaseMediaKind(item) === 'audio' || itemFormat === 'audio_clip';
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div
                    onClick={() => setPreviewItem(item)}
                    className="relative aspect-video bg-slate-900 overflow-hidden cursor-pointer group"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex items-center justify-center">
                        <ImageIcon className="w-7 h-7 text-slate-500" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-linear-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

                    {isVideoMode && (
                      <div className="absolute top-3 left-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1 ${
                            itemIsAudio
                              ? 'bg-[#245BFF] text-white'
                              : itemFormat === 'short' || itemFormat === 'reel'
                              ? 'bg-pink-600 text-white'
                              : 'bg-blue-600 text-white'
                          }`}
                        >
                          {itemIsAudio ? (
                            <Headphones className="w-3 h-3" />
                          ) : itemFormat === 'short' || itemFormat === 'reel' ? (
                            <Smartphone className="w-3 h-3" />
                          ) : (
                            <Film className="w-3 h-3" />
                          )}
                          <span>{getShowcaseContentFormatLabel(itemFormat)}</span>
                        </span>
                      </div>
                    )}

                    {isVideoMode && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span
                          className={`w-11 h-11 rounded-full flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform ${
                            itemIsAudio ? 'bg-[#245BFF] text-white' : 'bg-white/95 text-slate-950'
                          }`}
                        >
                          {itemIsAudio ? (
                            <Headphones className="w-5 h-5" />
                          ) : (
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          )}
                        </span>
                      </div>
                    )}

                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-[11px] text-white font-medium">
                      <span className="min-w-0 wrap-break-word">
                        {inferTalkLanguage(item)} · {getPodcastCategoryLabel(inferTalkCategory(item), true)}
                        {item.sportTopic ? ` · ${item.sportTopic}` : ''}
                        {item.featured ? ' · Featured' : ''}
                        {item.publicationStatus === 'draft'
                          ? ` · ${REVIEW_STATUS_LABELS[item.reviewStatus || 'draft']}`
                          : ''}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {isVideoMode ? item.durationLabel || getShowcaseContentFormatLabel(itemFormat) : item.eventDateLabel || 'Upcoming'}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 space-y-2">
                    <h4 className="text-sm sm:text-base font-bold text-slate-900 wrap-break-word">
                      {item.title}
                    </h4>
                    {item.speakerName && (
                      <div className="text-xs text-slate-600 flex items-center gap-1.5 min-w-0 wrap-break-word">
                        <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="font-semibold text-slate-800 min-w-0 wrap-break-word">{item.speakerName}</span>
                        {item.speakerRole && <span className="text-slate-500 min-w-0 wrap-break-word">· {item.speakerRole}</span>}
                      </div>
                    )}
                    {item.caption && (
                      <ReadMore lines={2} className="text-xs text-slate-600 leading-relaxed">{item.caption}</ReadMore>
                    )}
                    <div className="text-[11px] text-slate-500 min-w-0 wrap-break-word">
                      {(item.targetApps || ['all']).map(getTalkTargetAppLabel).join(' · ')}
                      {linked ? ` · Linked: ${linked.title}` : ''}
                    </div>
                    {!isAdmin && item.reviewStatus === 'changes_requested' && item.reviewNote && (
                      <p className="rounded-lg bg-[#D92D20]/5 px-2.5 py-1.5 text-[11px] text-[#B42318]">
                        <span className="font-bold">Note from the Podcast admin:</span> {item.reviewNote}
                      </p>
                    )}
                    {Array.isArray(item.actionButtons) && item.actionButtons.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {item.actionButtons.map((btn) => (
                          <span
                            key={btn.id}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${getShowcaseButtonClassName(
                              btn.variant
                            )}`}
                          >
                            {btn.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        void sportechTalksService.updateTalkShowcaseItem(item.id, {
                          featured: !item.featured,
                        })
                      }
                      className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
                        item.featured
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{item.featured ? 'Featured' : 'Feature'}</span>
                    </button>
                    )}

                    {(isAdmin || item.publicationStatus !== 'published') && (
                    <button
                      type="button"
                      onClick={() => setOverlayEditItem(item)}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold flex items-center gap-1 cursor-pointer"
                      title="Edit badge, text & buttons on this image"
                    >
                      <Type className="w-3 h-3" />
                      <span>Text &amp; Buttons</span>
                    </button>
                    )}
                    {!isAdmin && item.publicationStatus !== 'published' && item.reviewStatus !== 'in_review' && (
                      <button
                        type="button"
                        onClick={() => void sendItemForReview(item)}
                        className="px-2.5 py-1 rounded-lg bg-[#245BFF] hover:bg-[#1B47D6] text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        <span>Send for review</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        void sportechTalksService.updateTalkShowcaseItem(item.id, {
                          publicationStatus: item.publicationStatus === 'published' ? 'draft' : 'published',
                        })
                      }
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                      title={item.publicationStatus === 'published' ? 'Unpublish' : 'Publish'}
                    >
                      {item.publicationStatus === 'published' ? (
                        <Eye className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <EyeOff className="w-4 h-4 text-amber-600" />
                      )}
                    </button>
                    )}
                    {(isAdmin || item.publicationStatus !== 'published') && (
                    <button
                      type="button"
                      onClick={() => openModal(item)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 hover:text-blue-600 cursor-pointer"
                      title="Edit full item"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    )}
                    {(isAdmin || item.publicationStatus !== 'published') && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="p-1.5 rounded-lg hover:bg-red-50 text-slate-600 hover:text-red-600 cursor-pointer"
                      title="Delete item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[91] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                {isVideoMode ? (
                  <Film className="w-5 h-5 text-blue-400" />
                ) : (
                  <ImageIcon className="w-5 h-5 text-amber-400" />
                )}
                <h3 className="text-base font-bold text-white">
                  {editingItem
                    ? `Edit ${getShowcaseContentFormatLabel(contentFormat)}`
                    : isVideoMode
                    ? 'Add Short, Reel, Highlight or Audio Soundbite'
                    : 'Upload Upcoming Episode Image / Poster'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form noValidate onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {formError && (
                <PopupMessageNotice
                  variant="error"
                  title="Check Media Details"
                  message={formError}
                  onDismiss={() => setFormErrorState(null)}
                />
              )}

              {/* Specific Creator Format Selector for Shorts, Reels, Highlights, Trailers & Audio Soundbites */}
              {isVideoMode && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="font-bold text-slate-900">Creator Format Type *</div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {SHOWCASE_HIGHLIGHT_FORMAT_OPTIONS.map((opt) => {
                      const active = contentFormat === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => applyFormatPreset(opt.id)}
                          className={`px-2.5 py-2 rounded-xl border text-left font-semibold cursor-pointer transition-colors ${
                            active
                              ? opt.mediaKind === 'audio'
                                ? 'bg-[#245BFF] text-white border-[#245BFF]'
                                : 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div className="min-w-0 wrap-break-word">{opt.shortLabel}</div>
                          <div className="text-[10px] opacity-80 min-w-0 wrap-break-word">
                            {opt.defaultOrientation === 'portrait'
                              ? '9:16 Vertical'
                              : opt.mediaKind === 'audio'
                              ? 'Audio Clip'
                              : '16:9 Wide'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Primary Media Upload Box */}
              {isVideoMode && contentFormat === 'audio_clip' ? (
                <div className="p-4 rounded-2xl bg-[#245BFF]/5 border border-[#245BFF]/20 space-y-3">
                  <div className="font-bold text-slate-900 flex items-center justify-between gap-2 flex-wrap">
                    <span className="flex items-center gap-1.5">
                      <Headphones className="w-4 h-4 text-[#1B47D6]" />
                      <span>1. Audio Soundbite Source *</span>
                    </span>
                    <label className="px-3 py-1.5 rounded-xl bg-[#1B47D6] hover:bg-[#1B47D6] text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{processingMedia ? 'Processing...' : 'Upload MP3/WAV/OGG (<390KB)'}</span>
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        disabled={processingMedia}
                        onChange={handleAudioFileSelect}
                      />
                    </label>
                  </div>

                  <input
                    type="text"
                    value={audioUrl}
                    onChange={(e) => setAudioUrl(e.target.value)}
                    placeholder="Paste Spotify, SoundCloud, Apple Podcasts, Google Drive, or MP3 link"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                  />

                  {liveAudioPreview && liveAudioPreview.kind !== 'none' && (
                    <div className="rounded-xl overflow-hidden border border-slate-800">
                      <PodcastAudioPlayer
                        title={title || 'Audio Soundbite Preview'}
                        speakerLine={speakerName || 'Sportech Podcast'}
                        coverImage={imageUrl || undefined}
                        resolvedSource={liveAudioPreview}
                        compact={true}
                      />
                    </div>
                  )}

                  <div className="pt-1 border-t border-[#245BFF]/20 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="font-semibold text-slate-800">
                        Audio Artwork Cover (upload JPG/PNG)
                      </label>
                      <label className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Upload Cover Artwork</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={processingMedia}
                          onChange={handleImageFileSelect}
                        />
                      </label>
                    </div>
                    <input
                      type="text"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://... or upload square cover artwork above"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                    />
                  </div>
                </div>
              ) : isVideoMode ? (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-900 flex items-center justify-between gap-2 flex-wrap">
                    <span>1. {getShowcaseContentFormatLabel(contentFormat)} Source *</span>
                    <label className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{processingMedia ? 'Processing...' : 'Upload Short MP4/WebM (<390KB)'}</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/*"
                        className="hidden"
                        disabled={processingMedia}
                        onChange={handleVideoFileSelect}
                      />
                    </label>
                  </div>

                  <input
                    type="text"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="Paste YouTube, YouTube Shorts, Vimeo, Google Drive, or MP4 link"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                  />

                  {liveVideoPreview && liveVideoPreview.kind !== 'none' && (
                    <div className="rounded-xl overflow-hidden bg-black aspect-video max-h-48">
                      {liveVideoPreview.kind === 'iframe' ? (
                        <iframe
                          src={liveVideoPreview.src}
                          title="Highlight preview"
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <video
                          src={liveVideoPreview.src}
                          controls
                          playsInline
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>
                  )}

                  <div className="pt-1 border-t border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="font-semibold text-slate-800">
                        Custom Cover Poster Image (auto-captured from video or upload JPG/PNG)
                      </label>
                      <label className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer inline-flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Upload Cover Image</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={processingMedia}
                          onChange={handleImageFileSelect}
                        />
                      </label>
                    </div>
                    <input
                      type="text"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="https://... or upload cover image above"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold text-slate-900">1. Upcoming Episode Poster / Flyer Image *</span>
                    <label className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{processingMedia ? 'Compressing...' : 'Choose Poster Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={processingMedia}
                        onChange={handleImageFileSelect}
                      />
                    </label>
                  </div>

                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="Or paste direct image URL (https://...)"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                  />

                  {imageUrl.trim() && (
                    <div className="rounded-xl overflow-hidden bg-slate-950 max-h-56 flex items-center justify-center p-2">
                      <img
                        src={imageUrl}
                        alt="Poster preview"
                        referrerPolicy="no-referrer"
                        className="max-h-52 w-auto rounded-lg object-contain"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-800 mb-1">
                    {isVideoMode ? 'Highlight Headline *' : 'Upcoming Talk Title / Flyer Heading *'}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                    placeholder={
                      isVideoMode
                        ? 'Enter highlight headline...'
                        : 'Enter upcoming talk title or flyer heading...'
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-800 mb-1">Caption / Visual Summary</label>
                  <textarea
                    rows={2}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    maxLength={1000}
                    placeholder="Brief key quote, panel overview, or why learners should watch..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 resize-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Speaker / Featured Guest</label>
                  <input
                    type="text"
                    value={speakerName}
                    onChange={(e) => setSpeakerName(e.target.value)}
                    maxLength={120}
                    placeholder="Speaker full name"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Speaker Role</label>
                  <select
                    value={speakerRole}
                    onChange={(e) => setSpeakerRole(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  >
                    {TALK_SPEAKER_ROLE_PRESETS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="font-bold text-slate-900">
                    Language, Podcast Track &amp; Sport / Focus Classification *
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Language *</label>
                      <select
                        value={language}
                        onChange={(e) => setLanguage(e.target.value as PodcastLanguage)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                      >
                        {PODCAST_LANGUAGES.map((lang) => (
                          <option key={lang} value={lang}>
                            {lang}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Podcast Track *</label>
                      <select
                        value={podcastCategory}
                        onChange={(e) => handlePodcastCategoryChange(e.target.value as PodcastCategory)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                      >
                        {allowedCategoryOptions.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {podcastCategory === 'tech' ? 'Tech Focus / Custom Topic' : 'Sport *'}
                      </label>
                      <select
                        value={sportTopicPreset}
                        onChange={(e) => setSportTopicPreset(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                      >
                        {(podcastCategory === 'tech' ? PODCAST_TECH_TOPIC_OPTIONS : sportOptions).map(
                          (item) => (
                            <option key={item} value={item}>
                              {item}
                            </option>
                          )
                        )}
                        <option value={CUSTOM_SPORT_TOPIC_VALUE}>
                          {podcastCategory === 'tech'
                            ? 'Custom (Write another tech topic)...'
                            : 'Custom (Write another sport)...'}
                        </option>
                      </select>
                    </div>
                  </div>
                  {sportTopicPreset === CUSTOM_SPORT_TOPIC_VALUE && (
                    <input
                      type="text"
                      value={customSportTopic}
                      onChange={(e) => setCustomSportTopic(e.target.value)}
                      maxLength={100}
                      placeholder={
                        podcastCategory === 'tech'
                          ? 'Write custom tech podcast topic...'
                          : 'Write custom sport name...'
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white border border-blue-400 text-slate-900"
                      required
                    />
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Topic Pillar *</label>
                  <select
                    value={domain}
                    onChange={(e) => setDomain(e.target.value as TalkTopicDomain)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  >
                    {TALK_DOMAIN_LIST.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                {isVideoMode ? (
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      <Clock className="w-3 h-3 inline mr-1" />
                      Clip Duration Label
                    </label>
                    <input
                      type="text"
                      value={durationLabel}
                      onChange={(e) => setDurationLabel(e.target.value)}
                      maxLength={40}
                      placeholder="e.g. 01:45 Reel"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      <Calendar className="w-3 h-3 inline mr-1" />
                      Event Date &amp; Time Label
                    </label>
                    <input
                      type="text"
                      value={eventDateLabel}
                      onChange={(e) => setEventDateLabel(e.target.value)}
                      maxLength={80}
                      placeholder="e.g. Fri 28 Nov · 16:00 EAT"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-800 mb-1">
                    <Link2 className="w-3 h-3 inline mr-1" />
                    Link to Scheduled / Full Talk Stage (Optional)
                  </label>
                  <select
                    value={linkedTalkId}
                    onChange={(e) => setLinkedTalkId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  >
                    <option value="">Standalone Showcase Item</option>
                    {talks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} ({t.speakerName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Visual Card Aspect Ratio</label>
                  <select
                    value={aspectOrientation}
                    onChange={(e) => setAspectOrientation(e.target.value as ShowcaseAspectOrientation)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  >
                    <option value="landscape">Landscape (16:9 Widescreen)</option>
                    <option value="portrait">Poster / Vertical Flyer (4:5)</option>
                    <option value="square">Square Card (4:3 / 1:1)</option>
                  </select>
                </div>
              </div>

              {/* Target Apps */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-800">Display Inside Apps</div>
                <div className="flex flex-wrap gap-1.5">
                  {TALK_TARGET_APP_OPTIONS.map((opt) => {
                    const active = targetApps.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleToggleTargetApp(opt.id)}
                        className={`px-3 py-1 rounded-xl font-semibold border cursor-pointer ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {opt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* On-Image Badge, Eyebrow Text & Action Buttons CRUD */}
              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Type className="w-4 h-4 text-[#245BFF]" />
                    <span>Card Badge, Text Overlay &amp; Buttons on Image</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowBadge((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer border ${
                        showBadge
                          ? 'bg-white text-emerald-700 border-emerald-200'
                          : 'bg-slate-200 text-slate-700 border-slate-300'
                      }`}
                    >
                      <Tag className="w-3 h-3" />
                      <span>{showBadge ? 'Badge Visible' : 'Badge Hidden'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOverlayText((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer border ${
                        showOverlayText
                          ? 'bg-white text-emerald-700 border-emerald-200'
                          : 'bg-slate-200 text-slate-700 border-slate-300'
                      }`}
                    >
                      {showOverlayText ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      <span>{showOverlayText ? 'Text Footer On' : 'Image Only'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-800">Custom Top Badge Text</label>
                      {badgeText && (
                        <button
                          type="button"
                          onClick={() => setBadgeText('')}
                          className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer inline-flex items-center gap-0.5"
                        >
                          <Eraser className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={badgeText}
                      onChange={(e) => setBadgeText(e.target.value)}
                      maxLength={60}
                      disabled={!showBadge}
                      placeholder={isVideoMode ? 'VIDEO HIGHLIGHT' : 'UPCOMING TALK POSTER'}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 disabled:opacity-50"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-semibold text-slate-800">Custom Top Eyebrow Line</label>
                      {eyebrowText && (
                        <button
                          type="button"
                          onClick={() => setEyebrowText('')}
                          className="text-[11px] text-slate-500 hover:text-red-600 cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={eyebrowText}
                      onChange={(e) => setEyebrowText(e.target.value)}
                      maxLength={140}
                      placeholder="Auto from topic · date · speaker if blank"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1 border-t border-blue-200/70">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <MousePointerClick className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span>Action Buttons on Image ({actionButtons.length}/4)</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleAddActionButton}
                      disabled={actionButtons.length >= 4}
                      className="px-3 py-1 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Button</span>
                    </button>
                  </div>

                  {actionButtons.length > 0 && (
                    <div className="space-y-2">
                      {actionButtons.map((btn, idx) => (
                        <div
                          key={btn.id}
                          className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-700">Button #{idx + 1}</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleMoveActionButton(idx, -1)}
                                disabled={idx === 0}
                                className="p-1 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveActionButton(idx, 1)}
                                disabled={idx === actionButtons.length - 1}
                                className="p-1 rounded hover:bg-slate-100 text-slate-600 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveActionButton(idx)}
                                className="p-1 rounded hover:bg-red-50 text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={btn.label}
                              onChange={(e) =>
                                handleUpdateActionButton(idx, { label: e.target.value })
                              }
                              maxLength={40}
                              placeholder="Button label"
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 font-semibold"
                            />
                            <select
                              value={btn.variant}
                              onChange={(e) =>
                                handleUpdateActionButton(idx, {
                                  variant: e.target.value as ShowcaseButtonVariant,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900"
                            >
                              <option value="primary">Vivid Blue</option>
                              <option value="dark">Slate Dark</option>
                              <option value="outline">White Outline</option>
                            </select>
                            <select
                              value={btn.actionType}
                              onChange={(e) =>
                                handleUpdateActionButton(idx, {
                                  actionType: e.target.value as ShowcaseButtonActionType,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900"
                            >
                              <option value="open_preview">Open Preview</option>
                              <option value="open_linked_talk">Open Linked Talk</option>
                              <option value="external_link">External URL</option>
                              <option value="scroll_directory">Jump to Directory</option>
                            </select>
                          </div>

                          {btn.actionType === 'external_link' && (
                            <input
                              type="url"
                              value={btn.url || ''}
                              onChange={(e) =>
                                handleUpdateActionButton(idx, { url: e.target.value })
                              }
                              maxLength={500}
                              placeholder="https://registration-or-resource-link..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Display Order</label>
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  />
                </div>
                {isAdmin ? (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Visibility</label>
                  <select
                    value={publicationStatus}
                    onChange={(e) => setPublicationStatus(e.target.value as 'published' | 'draft')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  >
                    <option value="published">Published (Visible)</option>
                    <option value="draft">Draft (Staff Only)</option>
                  </select>
                </div>
                ) : (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">When you save</label>
                  <select
                    value={reviewChoice}
                    onChange={(e) => setReviewChoice(e.target.value as 'draft' | 'in_review')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  >
                    <option value="in_review">Send to the Podcast admin for review</option>
                    <option value="draft">Keep as a draft</option>
                  </select>
                  {editingItem?.reviewStatus === 'changes_requested' && editingItem.reviewNote && (
                    <p className="mt-2 rounded-lg bg-[#D92D20]/5 px-3 py-2 text-[12px] text-[#B42318]">
                      <span className="font-bold">Note from the Podcast admin:</span> {editingItem.reviewNote}
                    </p>
                  )}
                </div>
                )}
                {isAdmin && (
                <label className="flex items-center gap-2 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                  />
                  <span className="font-semibold text-slate-800 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    Lead Spotlight
                  </span>
                </label>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || processingMedia}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Publish to Sportech Podcast'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <TalkShowcaseLightboxModal
        item={previewItem}
        linkedTalk={
          previewItem?.linkedTalkId
            ? talks.find((t) => t.id === previewItem.linkedTalkId) || null
            : null
        }
        isStaff={true}
        onEditOverlay={(itemToEdit) => {
          setPreviewItem(null);
          setOverlayEditItem(itemToEdit);
        }}
        onClose={() => setPreviewItem(null)}
      />

      <TalkShowcaseOverlayEditorModal
        isOpen={Boolean(overlayEditItem)}
        item={overlayEditItem}
        onClose={() => setOverlayEditItem(null)}
        onSaved={(saved) => {
          setActionSuccess(`Updated text & buttons on "${saved.title}".`);
          window.setTimeout(() => setActionSuccess(null), 4000);
        }}
        onRequestDelete={(target) => {
          setOverlayEditItem(null);
          setDeleteTarget(target);
        }}
      />

      <ConfirmDialogModal
        isOpen={Boolean(deleteTarget)}
        title={isVideoMode ? 'Delete Video Highlight' : 'Delete Upcoming Episode Poster'}
        message={deleteTarget ? `Permanently delete "${deleteTarget.title}"?` : ''}
        confirmLabel="Delete"
        isProcessing={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
};
