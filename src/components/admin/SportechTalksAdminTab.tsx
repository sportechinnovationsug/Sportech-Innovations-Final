import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Send,
  Radio,
  Plus,
  Youtube,
  ExternalLink,
  Film,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  RotateCw,
  Satellite,
  Play,
  Upload,
  StopCircle,
  Download,
  MonitorUp,
  Camera,
  Eye,
  EyeOff,
  Sparkles,
  UserCheck,
  Building2,
  Image as ImageIcon,
  Headphones,
  Smartphone,
  Clapperboard,
  Volume2,
} from 'lucide-react';
import {
  PodcastCategory,
  PodcastFormatType,
  PodcastLanguage,
  PodcastMediaKind,
  ServiceId,
  SportechTalk,
  SportechTalkShowcaseItem,
  TalkDeliveryMode,
  TalkStatus,
  TalkTargetApp,
  TalkTopicDomain,
} from '../../types';
import { sportechTalksService } from '../../services/sportechTalksService';
import { podcastTeamService } from '../../services/podcastTeamService';
import { podcastTopicService, type PodcastTopicProposal } from '../../services/podcastTopicService';
import { podcastReviewService, REVIEW_STATUS_LABELS } from '../../services/podcastReviewService';
import { educationService } from '../../services/educationService';
import {
  getLatestSessionProbe,
  getSavedYouTubeChannelUrl,
  resolveYouTubeStudioLiveUrl,
  saveDefaultYouTubeChannelUrl,
  subscribeYouTubeProbeUpdates,
  triggerImmediateYouTubeLiveCheck,
} from '../../services/youtubeLiveService';
import {
  extractYouTubeVideoId,
  formatCountdownUntil,
  formatScheduledDateTime,
  isMonitorableYouTubeSource,
  normalizeExternalStreamUrl,
  normalizeYouTubeMonitorUrl,
  toDatetimeLocalInput,
  validateYouTubeLiveUrl,
} from '../../utils/streamEmbed';
import {
  CUSTOM_SPORT_TOPIC_VALUE,
  PODCAST_AUDIO_FORMAT_OPTIONS,
  PODCAST_CATEGORY_OPTIONS,
  PODCAST_LANGUAGES,
  PODCAST_SPORT_OPTIONS,
  PODCAST_TECH_TOPIC_OPTIONS,
  PODCAST_VIDEO_FORMAT_OPTIONS,
  TALK_DOMAIN_LIST,
  TALK_SPEAKER_ROLE_PRESETS,
  TALK_TARGET_APP_OPTIONS,
  compressImageForFirestore,
  deleteLocalTalkRecordingBlob,
  formatEpisodeNumberTag,
  getPodcastCategoryLabel,
  getPodcastFormatLabel,
  getTalkDomainFullLabel,
  getTalkDomainLabel,
  getTalkStatusLabel,
  getTalkTargetAppLabel,
  inferTalkCategory,
  inferTalkFormat,
  inferTalkLanguage,
  inferTalkMediaKind,
  inferTalkSportTopic,
  mapPodcastCategoryToDefaultDomain,
  readSmallAudioClipForFirestore,
  readSmallVideoClipForFirestore,
  saveLocalTalkRecordingBlob,
} from '../../utils/talkHelpers';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice, notifyPopupError } from '../../utils/safeHelpers';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { SportechTalkPlayerModal } from '../talks/SportechTalkPlayerModal';
import { TalkShowcaseAdminSection } from './TalkShowcaseAdminSection';

interface SportechTalksAdminTabProps {
  isAdmin: boolean;
  selectedService: ServiceId | 'all';
  currentUser: {
    uid: string;
    displayName: string;
    email?: string;
    role: 'educator' | 'admin';
  };
}

export const SportechTalksAdminTab: React.FC<SportechTalksAdminTabProps> = ({
  isAdmin,
  selectedService,
  currentUser,
}) => {
  const [talks, setTalks] = useState<SportechTalk[]>([]);
  // Task 5.2c: team members work in their own categories and send items for review.
  const [memberCategories, setMemberCategories] = useState<PodcastCategory[] | null>(null);
  const [approvedTopics, setApprovedTopics] = useState<PodcastTopicProposal[]>([]);
  const [reviewChoice, setReviewChoice] = useState<'draft' | 'in_review'>('in_review');
  const [topicProposalId, setTopicProposalId] = useState('');
  useEffect(() => {
    if (isAdmin) return;
    let cancelled = false;
    void podcastTeamService.getMembership(currentUser.uid).then((m) => {
      if (!cancelled) setMemberCategories(m?.categories ?? []);
    });
    void podcastTopicService
      .listProposals()
      .then((rows) => {
        if (!cancelled) setApprovedTopics(rows.filter((r) => r.status === 'approved'));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isAdmin, currentUser.uid]);
  const allowedCategoryOptions = useMemo(
    () =>
      isAdmin || !memberCategories
        ? PODCAST_CATEGORY_OPTIONS
        : PODCAST_CATEGORY_OPTIONS.filter((c) => memberCategories.includes(c.id)),
    [isAdmin, memberCategories],
  );
  useEffect(() => {
    if (isAdmin || !allowedCategoryOptions.length) return;
    const first = allowedCategoryOptions[0].id;
    setQuickCategory((c) => (allowedCategoryOptions.some((o) => o.id === c) ? c : first));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, allowedCategoryOptions]);
  const sendTalkForReview = async (talk: SportechTalk) => {
    try {
      await podcastReviewService.sendForReview('episode', talk.id);
      setActionSuccess(`"${talk.title}" was sent to the Podcast admin for review.`);
      window.setTimeout(() => setActionSuccess(null), 5000);
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Could not send it for review.'));
    }
  };
  const [showcaseItems, setShowcaseItems] = useState<SportechTalkShowcaseItem[]>([]);
  const [studioSection, setStudioSection] = useState<
    'talks_video' | 'talks_audio' | 'video_highlight' | 'upcoming_poster'
  >('talks_video');
  const [loading, setLoading] = useState(true);
  const [formatFilter, setFormatFilter] = useState<'all' | PodcastFormatType>('all');
  const [languageFilter, setLanguageFilter] = useState<'all' | PodcastLanguage>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PodcastCategory>('all');
  const [sportTopicFilter, setSportTopicFilter] = useState<string>('all');
  const [sportOptions, setSportOptions] = useState<string[]>(PODCAST_SPORT_OPTIONS);

  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [, setProbeTick] = useState(0);

  // Instant 1-Click YouTube Studio Talk Quick Launcher
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSpeakerName, setQuickSpeakerName] = useState(currentUser.displayName || '');
  const [quickSpeakerRole, setQuickSpeakerRole] = useState(TALK_SPEAKER_ROLE_PRESETS[0]);
  const [quickLanguage, setQuickLanguage] = useState<PodcastLanguage>('English');
  const [quickCategory, setQuickCategory] = useState<PodcastCategory>('sports_tech');
  const [quickSportPreset, setQuickSportPreset] = useState<string>('Football');
  const [quickCustomSport, setQuickCustomSport] = useState('');
  const [quickDomain, setQuickDomain] = useState<TalkTopicDomain>('sports_tech');
  const [quickTargetApp, setQuickTargetApp] = useState<TalkTargetApp>(
    selectedService === 'all' ? 'all' : selectedService
  );
  const [quickChannelUrl, setQuickChannelUrl] = useState(() => getSavedYouTubeChannelUrl());
  const [launchingQuick, setLaunchingQuick] = useState(false);

  // Create / Edit Episode Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTalk, setEditingTalk] = useState<SportechTalk | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingMediaFile, setUploadingMediaFile] = useState(false);
  const [formError, setFormErrorState] = useState<string | null>(null);

  const setFormError = (msg: string | null) => {
    setFormErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Sportech Podcast Episode Form Issue',
        where: 'Sportech Podcast Studio',
        message: msg,
        source: 'SportechTalksAdminTab.form',
      });
    }
  };

  // Modal Form Fields
  const [mediaKind, setMediaKind] = useState<PodcastMediaKind>('video');
  const [podcastFormat, setPodcastFormat] = useState<PodcastFormatType>('full_episode');
  const [seriesName, setSeriesName] = useState('');
  const [seasonNumber, setSeasonNumber] = useState('');
  const [episodeNumber, setEpisodeNumber] = useState('');

  const [title, setTitle] = useState('');
  const [topicTheme, setTopicTheme] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<PodcastLanguage>('English');
  const [podcastCategory, setPodcastCategory] = useState<PodcastCategory>('sports_tech');
  const [sportTopicPreset, setSportTopicPreset] = useState<string>('Football');
  const [customSportTopic, setCustomSportTopic] = useState('');
  const [domain, setDomain] = useState<TalkTopicDomain>('sports_tech');
  const [targetApps, setTargetApps] = useState<TalkTargetApp[]>(['all']);
  const [speakerName, setSpeakerName] = useState('');
  const [speakerRole, setSpeakerRole] = useState(TALK_SPEAKER_ROLE_PRESETS[0]);
  const [customSpeakerRole, setCustomSpeakerRole] = useState('');
  const [speakerOrganization, setSpeakerOrganization] = useState('');
  const [speakerBio, setSpeakerBio] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [highlightVideoUrl, setHighlightVideoUrl] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  const [deliveryMode, setDeliveryMode] = useState<TalkDeliveryMode>('youtube_live');
  const [streamUrl, setStreamUrl] = useState('');
  const [recordingUrl, setRecordingUrl] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [autoStartOnYouTubeLive, setAutoStartOnYouTubeLive] = useState(true);
  const [deferUploadLater, setDeferUploadLater] = useState(false);
  const [scheduledLocal, setScheduledLocal] = useState(() => toDatetimeLocalInput());
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [publicationStatus, setPublicationStatus] = useState<'published' | 'draft'>('published');
  const [featured, setFeatured] = useState(false);

  // In-Browser Studio Recorder (MediaRecorder) for Video (camera/screen) or Audio (mic)
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string | null>(null);
  const [recordingSourceKind, setRecordingSourceKind] = useState<'camera' | 'screen' | 'mic'>('camera');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const liveVideoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);

  // Stage Preview & Attach Recording Modal & Delete Confirm
  const [stageTalk, setStageTalk] = useState<SportechTalk | null>(null);
  const [attachModalTalk, setAttachModalTalk] = useState<SportechTalk | null>(null);
  const [attachUrlInput, setAttachUrlInput] = useState('');
  const [attachDurationInput, setAttachDurationInput] = useState(45);
  const [attachPublishNow, setAttachPublishNow] = useState(true);
  const [attachingVideo, setAttachingVideo] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SportechTalk | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!actionError) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Sportech Podcast Action Issue',
      message: actionError,
      userTaskPrompt: 'Review the YouTube Live URL, recording link, or episode inputs and try again.',
      source: 'SportechTalksAdminTab',
      dedupeKey: 'sportech-talks-action-error',
    });
    setActionError(null);
  }, [actionError]);

  useEffect(() => {
    setLoading(true);
    const unsub = sportechTalksService.subscribeSportechTalks(
      (list) => {
        setTalks(list);
        setLoading(false);
      },
      { includeDrafts: true }
    );
    const unsubShowcase = sportechTalksService.subscribeTalkShowcaseItems(
      (items) => {
        setShowcaseItems(items);
      },
      { includeDrafts: true }
    );
    const unsubProbe = subscribeYouTubeProbeUpdates(() => {
      setProbeTick((t) => t + 1);
    });
    void educationService.getSports().then((remoteSports) => {
      const merged = Array.from(
        new Set([...PODCAST_SPORT_OPTIONS, ...remoteSports.map((s) => s.name.trim()).filter(Boolean)])
      );
      setSportOptions(merged);
    });
    return () => {
      unsub();
      unsubShowcase();
      unsubProbe();
    };
  }, []);

  // Recording timer & cleanup
  useEffect(() => {
    if (!isRecording) return;
    const timer = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecording]);

  useEffect(() => {
    return () => {
      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, [recordedPreviewUrl]);

  const stopRecorderTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (liveVideoPreviewRef.current) {
      liveVideoPreviewRef.current.srcObject = null;
    }
  };

  const startInBrowserRecording = async (kind: 'camera' | 'screen' | 'mic') => {
    setFormError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof MediaRecorder === 'undefined') {
      setFormError(
        kind === 'mic'
          ? 'Your browser does not support in-browser microphone recording. Record externally and paste your audio link.'
          : 'Your browser does not support in-browser video recording. Record externally and paste the video URL.'
      );
      return;
    }

    try {
      stopRecorderTracks();
      if (recordedPreviewUrl) {
        URL.revokeObjectURL(recordedPreviewUrl);
        setRecordedPreviewUrl(null);
      }
      setRecordedBlob(null);
      setRecordingSourceKind(kind);

      const stream =
        kind === 'mic'
          ? await navigator.mediaDevices.getUserMedia({ audio: true })
          : kind === 'screen'
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
          : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });

      mediaStreamRef.current = stream;
      if (kind !== 'mic' && liveVideoPreviewRef.current) {
        liveVideoPreviewRef.current.srcObject = stream;
        void liveVideoPreviewRef.current.play().catch(() => {});
      }

      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const defaultMime = kind === 'mic' ? 'audio/webm' : 'video/webm';
        const mimeType = recorder.mimeType || defaultMime;
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        setRecordedBlob(blob);
        const objUrl = URL.createObjectURL(blob);
        setRecordedPreviewUrl(objUrl);
        setIsRecording(false);
        stopRecorderTracks();
      };

      const tracksToWatch = kind === 'mic' ? stream.getAudioTracks() : stream.getVideoTracks();
      tracksToWatch.forEach((track) => {
        track.onended = () => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        };
      });

      setRecordingSeconds(0);
      recorder.start(1000);
      setIsRecording(true);
    } catch (err) {
      stopRecorderTracks();
      setFormError(
        getReadableErrorMessage(
          err,
          kind === 'mic'
            ? 'Microphone permission was declined. Allow mic access or paste an audio URL.'
            : 'Camera or screen capture permission was declined. Allow access or paste a YouTube/Drive video URL.'
        )
      );
    }
  };

  const stopInBrowserRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      setIsRecording(false);
      stopRecorderTracks();
    }
  };

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const activeTalkMediaKind: PodcastMediaKind =
    studioSection === 'talks_audio' ? 'audio' : 'video';

  const ownedTalks = useMemo(() => {
    return isAdmin ? talks : talks.filter((t) => t.createdBy === currentUser.uid);
  }, [talks, isAdmin, currentUser.uid]);

  const videoTalksAll = useMemo(
    () => ownedTalks.filter((t) => inferTalkMediaKind(t) === 'video'),
    [ownedTalks]
  );

  const audioTalksAll = useMemo(
    () => ownedTalks.filter((t) => inferTalkMediaKind(t) === 'audio'),
    [ownedTalks]
  );

  const activeKindTalks = studioSection === 'talks_audio' ? audioTalksAll : videoTalksAll;

  const { sportFilterList, techFilterList } = useMemo(() => {
    const sportsSet = new Set<string>(sportOptions);
    const techSet = new Set<string>(PODCAST_TECH_TOPIC_OPTIONS);
    activeKindTalks.forEach((t) => {
      const clean = (t.sportTopic || '').trim();
      if (!clean) return;
      if (inferTalkCategory(t) === 'tech') techSet.add(clean);
      else sportsSet.add(clean);
    });
    return {
      sportFilterList: Array.from(sportsSet),
      techFilterList: Array.from(techSet),
    };
  }, [activeKindTalks, sportOptions]);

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

  const visibleTalks = useMemo(() => {
    return activeKindTalks.filter((talk) => {
      if (formatFilter !== 'all' && inferTalkFormat(talk) !== formatFilter) return false;
      if (languageFilter !== 'all' && inferTalkLanguage(talk) !== languageFilter) return false;
      if (categoryFilter !== 'all' && inferTalkCategory(talk) !== categoryFilter) return false;
      if (
        sportTopicFilter !== 'all' &&
        inferTalkSportTopic(talk).toLowerCase() !== sportTopicFilter.toLowerCase()
      ) {
        return false;
      }
      return true;
    });
  }, [activeKindTalks, formatFilter, languageFilter, categoryFilter, sportTopicFilter]);

  const counts = useMemo(() => {
    return {
      videoTotal: videoTalksAll.length,
      audioTotal: audioTalksAll.length,
    };
  }, [videoTalksAll, audioTalksAll]);

  const switchMediaKindInModal = (nextKind: PodcastMediaKind) => {
    stopRecorderTracks();
    setIsRecording(false);
    setRecordedBlob(null);
    if (recordedPreviewUrl) {
      URL.revokeObjectURL(recordedPreviewUrl);
      setRecordedPreviewUrl(null);
    }
    setMediaKind(nextKind);
    if (nextKind === 'audio') {
      setPodcastFormat((prev) => (prev.startsWith('audio_') ? prev : 'audio_episode'));
      setDeliveryMode((prev) =>
        prev === 'audio_upload' || prev === 'audio_recording' ? prev : 'audio_upload'
      );
      setAutoStartOnYouTubeLive(false);
    } else {
      setPodcastFormat((prev) => (!prev.startsWith('audio_') ? prev : 'full_episode'));
      setDeliveryMode((prev) =>
        prev === 'youtube_live' || prev === 'recorded_upload' || prev === 'in_app_recording'
          ? prev
          : 'youtube_live'
      );
    }
  };

  const openTalkModal = (
    talk?: SportechTalk,
    presetKind?: PodcastMediaKind,
    presetDelivery?: TalkDeliveryMode
  ) => {
    setFormError(null);
    stopRecorderTracks();
    setIsRecording(false);
    setRecordedBlob(null);
    if (recordedPreviewUrl) {
      URL.revokeObjectURL(recordedPreviewUrl);
      setRecordedPreviewUrl(null);
    }

    if (talk) {
      if (!isAdmin && talk.createdBy !== currentUser.uid) {
        setActionError('Access denied: you can only edit podcast episodes that you created.');
        return;
      }
      const inferredKind = inferTalkMediaKind(talk);
      const inferredFmt = inferTalkFormat(talk);
      setEditingTalk(talk);
      setMediaKind(inferredKind);
      setPodcastFormat(inferredFmt);
      setSeriesName(talk.seriesName || '');
      setSeasonNumber(talk.seasonNumber ? String(talk.seasonNumber) : '');
      setEpisodeNumber(talk.episodeNumber ? String(talk.episodeNumber) : '');
      setTitle(talk.title);
      setTopicTheme(talk.topicTheme);
      setDescription(talk.description || '');
      const inferredLang = inferTalkLanguage(talk);
      const inferredCat = inferTalkCategory(talk);
      const existingTopic = inferTalkSportTopic(talk);
      setLanguage(inferredLang);
      setPodcastCategory(inferredCat);
      const presetPool =
        inferredCat === 'tech' ? PODCAST_TECH_TOPIC_OPTIONS : sportOptions;
      if (!existingTopic) {
        setSportTopicPreset(inferredCat === 'tech' ? PODCAST_TECH_TOPIC_OPTIONS[0] : sportOptions[0]);
        setCustomSportTopic('');
      } else if (presetPool.includes(existingTopic)) {
        setSportTopicPreset(existingTopic);
        setCustomSportTopic('');
      } else {
        setSportTopicPreset(CUSTOM_SPORT_TOPIC_VALUE);
        setCustomSportTopic(existingTopic);
      }
      setDomain(talk.domain);
      setTargetApps(talk.targetApps && talk.targetApps.length > 0 ? talk.targetApps : ['all']);
      setSpeakerName(talk.speakerName);
      if (TALK_SPEAKER_ROLE_PRESETS.includes(talk.speakerRole)) {
        setSpeakerRole(talk.speakerRole);
        setCustomSpeakerRole('');
      } else {
        setSpeakerRole('__custom__');
        setCustomSpeakerRole(talk.speakerRole);
      }
      setSpeakerOrganization(talk.speakerOrganization || '');
      setSpeakerBio(talk.speakerBio || '');
      setThumbnailUrl(talk.thumbnailUrl || '');
      setHighlightVideoUrl(talk.highlightVideoUrl || '');
      setTagsInput((talk.tags || []).join(', '));
      setDeliveryMode(talk.deliveryMode);
      setStreamUrl(talk.streamUrl || talk.youtubeChannelUrl || '');
      setRecordingUrl(talk.recordingUrl || '');
      setAudioUrl(talk.audioUrl || '');
      setAutoStartOnYouTubeLive(Boolean(talk.autoStartOnYouTubeLive));
      setDeferUploadLater(talk.status === 'pending_upload');
      setScheduledLocal(toDatetimeLocalInput(talk.scheduledStart));
      setDurationMinutes(talk.durationMinutes || 45);
      setPublicationStatus(talk.publicationStatus || 'published');
      setFeatured(Boolean(talk.featured));
      setReviewChoice(talk.reviewStatus === 'draft' ? 'draft' : 'in_review');
      setTopicProposalId(talk.topicProposalId || '');
    } else {
      const targetKind: PodcastMediaKind =
        presetKind || (studioSection === 'talks_audio' ? 'audio' : 'video');
      setEditingTalk(null);
      setMediaKind(targetKind);
      setPodcastFormat(targetKind === 'audio' ? 'audio_episode' : 'full_episode');
      setSeriesName('');
      setSeasonNumber('');
      setEpisodeNumber('');
      setTitle('');
      setTopicTheme('');
      setDescription('');
      setLanguage('English');
      {
        const startCategory: PodcastCategory =
          isAdmin || allowedCategoryOptions.some((c) => c.id === 'sports_tech')
            ? 'sports_tech'
            : allowedCategoryOptions[0]?.id || 'sports_tech';
        setPodcastCategory(startCategory);
        setDomain(mapPodcastCategoryToDefaultDomain(startCategory));
      }
      setSportTopicPreset(sportOptions[0] || 'Football');
      setCustomSportTopic('');
      setTargetApps(selectedService === 'all' ? ['all'] : [selectedService]);
      setSpeakerName(currentUser.displayName || '');
      setSpeakerRole(TALK_SPEAKER_ROLE_PRESETS[0]);
      setCustomSpeakerRole('');
      setSpeakerOrganization('');
      setSpeakerBio('');
      setThumbnailUrl('');
      setHighlightVideoUrl('');
      setTagsInput('');
      setDeliveryMode(
        presetDelivery || (targetKind === 'audio' ? 'audio_upload' : 'youtube_live')
      );
      setStreamUrl(targetKind === 'video' ? getSavedYouTubeChannelUrl() : '');
      setRecordingUrl('');
      setAudioUrl('');
      setAutoStartOnYouTubeLive(targetKind === 'video');
      setDeferUploadLater(false);
      setScheduledLocal(toDatetimeLocalInput());
      setDurationMinutes(targetKind === 'audio' ? 25 : 45);
      setPublicationStatus(isAdmin ? 'published' : 'draft');
      setFeatured(false);
      setReviewChoice('in_review');
      setTopicProposalId('');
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

  const handleSaveTalk = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (editingTalk && !isAdmin && editingTalk.createdBy !== currentUser.uid) {
      setFormError('Access denied: you can only modify podcast episodes that you created.');
      return;
    }

    if (!title.trim()) {
      setFormError('Please provide a title for this Podcast Episode.');
      return;
    }
    if (!speakerName.trim()) {
      setFormError('Please provide the speaker or pundit name.');
      return;
    }

    const resolvedSpeakerRole =
      speakerRole === '__custom__' ? customSpeakerRole.trim() : speakerRole.trim();
    if (!resolvedSpeakerRole) {
      setFormError('Please specify the host or speaker role.');
      return;
    }

    const resolvedSportTopic =
      sportTopicPreset === CUSTOM_SPORT_TOPIC_VALUE
        ? customSportTopic.trim()
        : sportTopicPreset.trim();
    if (sportTopicPreset === CUSTOM_SPORT_TOPIC_VALUE && !resolvedSportTopic) {
      setFormError(
        podcastCategory === 'tech'
          ? 'Write your custom Tech podcast topic or choose one from the dropdown.'
          : 'Write your custom Sport name or choose one from the dropdown.'
      );
      return;
    }
    if ((podcastCategory === 'sports' || podcastCategory === 'sports_tech') && !resolvedSportTopic) {
      setFormError('Please select a sport (or choose Custom to enter one) for this podcast session.');
      return;
    }

    const effectiveTheme = topicTheme.trim() || resolvedSportTopic || title.trim();

    let resolvedStatus: TalkStatus = editingTalk?.status || 'recorded';
    let normalizedStream: string | undefined;
    let normalizedMonitor: string | undefined;
    let normalizedRec: string | undefined =
      mediaKind === 'video' && recordingUrl.trim()
        ? normalizeExternalStreamUrl(recordingUrl.trim())
        : undefined;
    let normalizedAudio: string | undefined =
      mediaKind === 'audio' && audioUrl.trim()
        ? normalizeExternalStreamUrl(audioUrl.trim())
        : undefined;

    if (mediaKind === 'audio') {
      normalizedStream = undefined;
      normalizedMonitor = undefined;
      normalizedRec = undefined;
      if (normalizedAudio) {
        resolvedStatus = 'recorded';
      } else if (deferUploadLater || recordedBlob) {
        resolvedStatus = 'pending_upload';
      } else {
        setFormError(
          'Paste a Spotify, SoundCloud, Apple Podcasts, Google Drive, or MP3 link, upload a short audio clip (<390KB), record mic audio, or check "Save now & attach audio later".'
        );
        return;
      }
    } else if (deliveryMode === 'youtube_live') {
      const rawUrl = streamUrl.trim();
      const isMonitorChannel = rawUrl ? isMonitorableYouTubeSource(rawUrl) : false;
      const directVideoId = rawUrl ? extractYouTubeVideoId(rawUrl) : null;

      if (!rawUrl && !autoStartOnYouTubeLive) {
        setFormError('Paste a YouTube Live broadcast URL or enable YouTube Studio Auto-Start listening.');
        return;
      }

      if (rawUrl && !autoStartOnYouTubeLive) {
        const validation = validateYouTubeLiveUrl(rawUrl);
        if (validation.isYouTube && !validation.isEmbeddable) {
          setFormError(validation.message || 'Enter an embeddable YouTube Live link (e.g. youtube.com/live/VIDEO_ID).');
          return;
        }
      }

      normalizedMonitor = isMonitorChannel ? normalizeYouTubeMonitorUrl(rawUrl) : undefined;
      normalizedStream = directVideoId
        ? normalizeExternalStreamUrl(rawUrl)
        : rawUrl && !isMonitorChannel
        ? normalizeExternalStreamUrl(rawUrl)
        : undefined;

      if (normalizedMonitor && !directVideoId) {
        saveDefaultYouTubeChannelUrl(normalizedMonitor);
        setQuickChannelUrl(normalizedMonitor);
      }

      if (!editingTalk || editingTalk.status === 'pending_upload' || editingTalk.status === 'recorded') {
        resolvedStatus = 'scheduled';
      }
    } else {
      if (normalizedRec) {
        if (!/^data:video\//i.test(normalizedRec)) {
          const recValidation = validateYouTubeLiveUrl(normalizedRec);
          if (recValidation.isYouTube && !recValidation.isEmbeddable) {
            setFormError(recValidation.message || 'Enter a valid YouTube, Vimeo, Google Drive, or MP4 video URL.');
            return;
          }
        }
        resolvedStatus = 'recorded';
      } else if (deferUploadLater || recordedBlob) {
        resolvedStatus = 'pending_upload';
      } else {
        setFormError(
          'Paste a recorded video URL (YouTube, Shorts, Drive, Vimeo, MP4), record in the studio, or check "Save now & upload recorded video later".'
        );
        return;
      }
    }

    const parsedTags = tagsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

    const parsedSeason = Number(seasonNumber);
    const parsedEpisode = Number(episodeNumber);

    const nowIso = new Date().toISOString();
    setSaving(true);
    try {
      const saved = await sportechTalksService.saveSportechTalk({
        id: editingTalk?.id,
        mediaKind,
        podcastFormat,
        seriesName: seriesName.trim() || undefined,
        seasonNumber:
          Number.isFinite(parsedSeason) && parsedSeason >= 1 && parsedSeason <= 200
            ? Math.round(parsedSeason)
            : undefined,
        episodeNumber:
          Number.isFinite(parsedEpisode) && parsedEpisode >= 1 && parsedEpisode <= 5000
            ? Math.round(parsedEpisode)
            : undefined,
        title: title.trim(),
        topicTheme: effectiveTheme,
        description: description.trim(),
        domain,
        language,
        podcastCategory,
        sportTopic: resolvedSportTopic || undefined,
        tags: parsedTags.length > 0 ? parsedTags : undefined,
        targetApps: targetApps.length > 0 ? targetApps : ['all'],
        speakerName: speakerName.trim(),
        speakerRole: resolvedSpeakerRole,
        speakerOrganization: speakerOrganization.trim() || undefined,
        speakerBio: speakerBio.trim() || undefined,
        thumbnailUrl: thumbnailUrl.trim() || undefined,
        highlightVideoUrl: highlightVideoUrl.trim()
          ? normalizeExternalStreamUrl(highlightVideoUrl.trim())
          : undefined,
        deliveryMode,
        status: resolvedStatus,
        streamUrl: normalizedStream,
        recordingUrl: normalizedRec,
        audioUrl: normalizedAudio,
        youtubeChannelUrl: normalizedMonitor,
        autoStartOnYouTubeLive:
          mediaKind === 'video' && deliveryMode === 'youtube_live' ? autoStartOnYouTubeLive : false,
        listeningStartedAt:
          mediaKind === 'video' && deliveryMode === 'youtube_live' && autoStartOnYouTubeLive
            ? editingTalk?.listeningStartedAt || nowIso
            : undefined,
        scheduledStart: scheduledLocal ? new Date(scheduledLocal).toISOString() : undefined,
        durationMinutes: Math.max(1, Math.min(600, Number(durationMinutes) || 45)),
        publicationStatus: isAdmin ? publicationStatus : editingTalk?.publicationStatus || 'draft',
        featured: isAdmin ? featured : Boolean(editingTalk?.featured),
        reviewStatus: isAdmin
          ? editingTalk?.reviewStatus
          : editingTalk?.publicationStatus === 'published'
            ? editingTalk.reviewStatus
            : reviewChoice,
        topicProposalId: isAdmin ? editingTalk?.topicProposalId || undefined : topicProposalId || undefined,
        createdBy: editingTalk?.createdBy || currentUser.uid,
        createdByName: editingTalk?.createdByName || currentUser.displayName,
        createdAt: editingTalk?.createdAt,
      });

      if (recordedBlob) {
        await saveLocalTalkRecordingBlob(saved.id, recordedBlob);
      }

      setModalOpen(false);
      setStudioSection(mediaKind === 'audio' ? 'talks_audio' : 'talks_video');
      setActionSuccess(
        saved.status === 'pending_upload'
          ? `Saved ${mediaKind === 'audio' ? 'Audio Podcast' : 'Video Podcast'} "${saved.title}" as Pending Upload.`
          : saved.autoStartOnYouTubeLive
          ? `"${saved.title}" is now listening for YouTube Studio Go-Live.`
          : `Saved ${getPodcastFormatLabel(podcastFormat, true)} "${saved.title}".`
      );
      window.setTimeout(() => setActionSuccess(null), 5000);
    } catch (err) {
      setFormError(getReadableErrorMessage(err, 'Failed to save Podcast Episode.'));
    } finally {
      setSaving(false);
    }
  };

  const handleInstantYouTubeTalk = async () => {
    setActionError(null);
    const rawChannel = quickChannelUrl.trim();
    const monitorUrl =
      rawChannel && isMonitorableYouTubeSource(rawChannel) ? normalizeYouTubeMonitorUrl(rawChannel) : '';
    const directVideoId = rawChannel ? extractYouTubeVideoId(rawChannel) : null;

    if (rawChannel && !monitorUrl && !directVideoId) {
      setActionError(
        'Enter a valid YouTube Channel URL (e.g. https://www.youtube.com/@ChannelName) or leave it blank to link later.'
      );
      return;
    }

    if (monitorUrl) {
      saveDefaultYouTubeChannelUrl(monitorUrl);
      setQuickChannelUrl(monitorUrl);
    }

    setLaunchingQuick(true);
    try {
      const nowIso = new Date().toISOString();
      const chosenSpeaker = quickSpeakerName.trim() || currentUser.displayName;
      const resolvedQuickTopic =
        quickSportPreset === CUSTOM_SPORT_TOPIC_VALUE
          ? quickCustomSport.trim()
          : quickSportPreset.trim();
      const chosenTitle =
        quickTitle.trim() ||
        `${getPodcastCategoryLabel(quickCategory, true)}${resolvedQuickTopic ? ` (${resolvedQuickTopic})` : ''} Talk with ${chosenSpeaker}`;

      const created = await sportechTalksService.saveSportechTalk({
        mediaKind: 'video',
        podcastFormat: 'live_stream',
        title: chosenTitle,
        topicTheme: resolvedQuickTopic || `${getTalkDomainFullLabel(quickDomain)} Dialogue`,
        description: `Live Sportech Podcast episode in ${quickLanguage} hosted by ${chosenSpeaker} (${quickSpeakerRole}). Automatically starts inside Sportech as soon as YouTube Studio goes live.`,
        domain: quickDomain,
        language: quickLanguage,
        podcastCategory: quickCategory,
        sportTopic: resolvedQuickTopic || undefined,
        targetApps: [quickTargetApp],
        speakerName: chosenSpeaker,
        speakerRole: quickSpeakerRole,
        deliveryMode: 'youtube_live',
        status: 'scheduled',
        streamUrl: directVideoId ? `https://youtube.com/live/${directVideoId}` : undefined,
        youtubeChannelUrl: monitorUrl || undefined,
        autoStartOnYouTubeLive: true,
        listeningStartedAt: nowIso,
        scheduledStart: nowIso,
        durationMinutes: 45,
        publicationStatus: isAdmin ? 'published' : 'draft',
        reviewStatus: isAdmin ? undefined : 'in_review',
        createdBy: currentUser.uid,
        createdByName: currentUser.displayName,
      });

      setQuickTitle('');
      if (monitorUrl) {
        triggerImmediateYouTubeLiveCheck(created.id);
      }
      setStageTalk(created);
      setActionSuccess(
        `"${created.title}" is listening for YouTube Studio! Start your stream on YouTube Studio and listeners will watch live inside Sportech Podcast.`
      );
      window.setTimeout(() => setActionSuccess(null), 6000);
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Could not launch Sportech Podcast listener.'));
    } finally {
      setLaunchingQuick(false);
    }
  };

  const handleAttachRecordingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attachModalTalk) return;
    if (!isAdmin && attachModalTalk.createdBy !== currentUser.uid) {
      setActionError('Access denied: you can only attach media to podcast episodes that you created.');
      setAttachModalTalk(null);
      return;
    }
    const isAudioAttach = inferTalkMediaKind(attachModalTalk) === 'audio';
    const cleanUrl = attachUrlInput.trim();
    if (!cleanUrl) {
      setActionError(
        isAudioAttach
          ? 'Paste a Spotify, SoundCloud, Apple Podcasts, Google Drive, or MP3 link (or upload an MP3/WAV file).'
          : 'Paste a YouTube, Google Drive, Vimeo, or direct MP4 video link.'
      );
      return;
    }
    if (!isAudioAttach && !/^data:video\//i.test(cleanUrl)) {
      const validation = validateYouTubeLiveUrl(cleanUrl);
      if (validation.isYouTube && !validation.isEmbeddable) {
        setActionError(validation.message || 'Please enter an embeddable YouTube video link.');
        return;
      }
    }

    setAttachingVideo(true);
    try {
      const normalized = normalizeExternalStreamUrl(cleanUrl);
      await sportechTalksService.updateSportechTalkStatus(
        attachModalTalk.id,
        'recorded',
        isAudioAttach
          ? {
              mediaKind: 'audio',
              deliveryMode: 'audio_upload',
              audioUrl: normalized,
              durationMinutes: Math.max(1, Math.min(600, Number(attachDurationInput) || 25)),
              ...(isAdmin ? { publicationStatus: attachPublishNow ? 'published' as const : attachModalTalk.publicationStatus } : {}),
              autoStartOnYouTubeLive: false,
            }
          : {
              mediaKind: 'video',
              recordingUrl: normalized,
              durationMinutes: Math.max(1, Math.min(600, Number(attachDurationInput) || 45)),
              ...(isAdmin ? { publicationStatus: attachPublishNow ? 'published' as const : attachModalTalk.publicationStatus } : {}),
              autoStartOnYouTubeLive: false,
            }
      );
      setAttachModalTalk(null);
      setAttachUrlInput('');
      setActionSuccess(
        `${isAudioAttach ? 'Audio' : 'Video'} attached to "${attachModalTalk.title}" and ready for members.`
      );
      window.setTimeout(() => setActionSuccess(null), 5000);
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Unable to attach media link.'));
    } finally {
      setAttachingVideo(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (!isAdmin && deleteTarget.createdBy !== currentUser.uid) {
      setActionError('Access denied: you can only delete podcast episodes that you created.');
      setDeleteTarget(null);
      return;
    }
    setDeleting(true);
    try {
      await sportechTalksService.deleteSportechTalk(deleteTarget.id);
      await deleteLocalTalkRecordingBlob(deleteTarget.id);
      setActionSuccess(`Deleted talk "${deleteTarget.title}".`);
      setDeleteTarget(null);
      window.setTimeout(() => setActionSuccess(null), 4000);
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Failed to delete Podcast Episode.'));
    } finally {
      setDeleting(false);
    }
  };

  const studioHref = resolveYouTubeStudioLiveUrl(quickChannelUrl);

  return (
    <div className="space-y-6">
      {actionSuccess && (
        <PopupMessageNotice
          variant="success"
          message={actionSuccess}
          onDismiss={() => setActionSuccess(null)}
        />
      )}

      {/* 1. Studio Header + Separated Launchers */}
      <div className="p-5 sm:p-6 rounded-2xl bg-slate-900 text-white border border-slate-800 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
              <Radio className="w-4 h-4 text-red-400" />
              <span>Sportech Podcast Studio · Video, Audio, Shorts &amp; Reels</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold">
              Creator Broadcast &amp; Episode Manager
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Manage Video Podcasts (Episodes, 9:16 Shorts, Reels, YouTube Live) and Audio Podcasts (Full Episodes, Soundbites, Audio Q&amp;As) in dedicated creator workspaces.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openTalkModal(undefined, 'video')}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Film className="w-4 h-4" />
              <span>New Video Podcast</span>
            </button>
            <button
              type="button"
              onClick={() => openTalkModal(undefined, 'audio')}
              className="px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Headphones className="w-4 h-4" />
              <span>New Audio Podcast</span>
            </button>
          </div>
        </div>

        {/* Video 1-Click Live YouTube Quick Start (shown on Video Podcasts tab) */}
        {studioSection === 'talks_video' && (
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-bold text-white flex items-center gap-2">
                <Youtube className="w-4 h-4 text-red-500" />
                <span>Quick 1-Click YouTube Live Broadcast &amp; Studio Auto-Listener</span>
              </span>
              <a
                href={studioHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-red-300 hover:text-red-200 flex items-center gap-1"
              >
                <span>YouTube Studio Dashboard</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Episode Title (e.g. AI in Youth Football)"
                className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-400 focus:outline-none focus:border-blue-400"
              />
              <input
                type="text"
                value={quickSpeakerName}
                onChange={(e) => setQuickSpeakerName(e.target.value)}
                placeholder="Host / Pundit Name"
                className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-400 focus:outline-none focus:border-blue-400"
              />
              <select
                value={quickLanguage}
                onChange={(e) => setQuickLanguage(e.target.value as PodcastLanguage)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:border-blue-400"
              >
                {PODCAST_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    Language: {lang}
                  </option>
                ))}
              </select>
              <select
                value={quickCategory}
                onChange={(e) => {
                  const cat = e.target.value as PodcastCategory;
                  setQuickCategory(cat);
                  setQuickDomain(mapPodcastCategoryToDefaultDomain(cat));
                  const pool = cat === 'tech' ? PODCAST_TECH_TOPIC_OPTIONS : sportOptions;
                  if (quickSportPreset !== CUSTOM_SPORT_TOPIC_VALUE && !pool.includes(quickSportPreset)) {
                    setQuickSportPreset(pool[0] || '');
                  }
                }}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:border-blue-400"
              >
                {allowedCategoryOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={quickSportPreset}
                onChange={(e) => setQuickSportPreset(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white focus:outline-none focus:border-blue-400"
              >
                {(quickCategory === 'tech' ? PODCAST_TECH_TOPIC_OPTIONS : sportOptions).map((opt) => (
                  <option key={opt} value={opt}>
                    {quickCategory === 'tech' ? `Tech: ${opt}` : `Sport: ${opt}`}
                  </option>
                ))}
                <option value={CUSTOM_SPORT_TOPIC_VALUE}>
                  {quickCategory === 'tech' ? 'Custom Tech Topic...' : 'Custom Sport...'}
                </option>
              </select>
              <input
                type="text"
                value={quickChannelUrl}
                onChange={(e) => setQuickChannelUrl(e.target.value)}
                placeholder="YouTube @Channel or Live URL"
                className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-white placeholder-slate-400 focus:outline-none focus:border-blue-400"
              />
            </div>

            {quickSportPreset === CUSTOM_SPORT_TOPIC_VALUE && (
              <div className="pt-1">
                <input
                  type="text"
                  value={quickCustomSport}
                  onChange={(e) => setQuickCustomSport(e.target.value)}
                  maxLength={100}
                  placeholder={
                    quickCategory === 'tech'
                      ? 'Write custom tech podcast topic...'
                      : 'Write custom sport name...'
                  }
                  className="w-full sm:w-80 px-3 py-1.5 rounded-xl bg-slate-800 border border-blue-400 text-xs text-white placeholder-slate-400 focus:outline-none"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                <span>Role:</span>
                <select
                  value={quickSpeakerRole}
                  onChange={(e) => setQuickSpeakerRole(e.target.value)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-white text-[11px]"
                >
                  {TALK_SPEAKER_ROLE_PRESETS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={quickTargetApp}
                  onChange={(e) => setQuickTargetApp(e.target.value as TalkTargetApp)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-white text-[11px]"
                >
                  {TALK_TARGET_APP_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      App: {opt.shortLabel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={launchingQuick}
                  onClick={handleInstantYouTubeTalk}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>{launchingQuick ? 'Arming Listener...' : 'Start Live Video & Listen'}</span>
                </button>
                <a
                  href={studioHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Open YouTube Studio</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* Audio Studio Quick Bar (shown on Audio Podcasts tab) */}
        {studioSection === 'talks_audio' && (
          <div className="p-4 rounded-2xl bg-violet-950/50 border border-violet-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-bold text-violet-200 flex items-center gap-2">
                <Headphones className="w-4 h-4 text-violet-300" />
                <span>Audio Podcast Desk · Full Episodes, Soundbites, Audio Q&amp;A &amp; Serialized Briefings</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Record directly with your studio microphone, upload short MP3/WAV/OGG audio clips, or embed Spotify, SoundCloud, Apple Podcasts, and Google Drive audio streams.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openTalkModal(undefined, 'audio', 'audio_recording')}
                className="px-3.5 py-2 rounded-xl bg-white text-slate-950 hover:bg-violet-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5 text-violet-700" />
                <span>Record Mic Audio</span>
              </button>
              <button
                type="button"
                onClick={() => openTalkModal(undefined, 'audio', 'audio_upload')}
                className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload / Link Audio</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Studio Workspace Tabs: Video Podcasts / Audio Podcasts / Shorts, Reels & Highlights / Upcoming Posters */}
      <div className="p-2 rounded-2xl bg-white border border-slate-200 flex items-center gap-2 overflow-x-auto">
        <button
          type="button"
          onClick={() => {
            setStudioSection('talks_video');
            setFormatFilter('all');
          }}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            studioSection === 'talks_video'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Video Podcasts</span>
          <span className="opacity-75 tabular-nums">({counts.videoTotal})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setStudioSection('talks_audio');
            setFormatFilter('all');
          }}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            studioSection === 'talks_audio'
              ? 'bg-violet-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Headphones className="w-4 h-4" />
          <span>Audio Podcasts</span>
          <span className="opacity-75 tabular-nums">({counts.audioTotal})</span>
        </button>

        <button
          type="button"
          onClick={() => setStudioSection('video_highlight')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            studioSection === 'video_highlight'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Clapperboard className="w-4 h-4" />
          <span>Shorts, Reels &amp; Highlights</span>
          <span className="opacity-75 tabular-nums">
            ({showcaseItems.filter((i) => i.kind === 'video_highlight').length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStudioSection('upcoming_poster')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            studioSection === 'upcoming_poster'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          <span>Upcoming Posters</span>
          <span className="opacity-75 tabular-nums">
            ({showcaseItems.filter((i) => i.kind === 'upcoming_poster').length})
          </span>
        </button>
      </div>

      {studioSection === 'video_highlight' || studioSection === 'upcoming_poster' ? (
        <TalkShowcaseAdminSection
          kind={studioSection}
          items={showcaseItems}
          talks={talks}
          isAdmin={isAdmin}
          memberCategories={isAdmin ? undefined : memberCategories ?? []}
          selectedService={selectedService}
          currentUser={currentUser}
        />
      ) : (
        <>
          {/* 2. Filter Bar */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-600 tabular-nums">
                Showing {visibleTalks.length} of {activeKindTalks.length}{' '}
                {activeTalkMediaKind === 'audio' ? 'audio' : 'video'} episodes
              </div>
              {(languageFilter !== 'all' ||
                categoryFilter !== 'all' ||
                sportTopicFilter !== 'all' ||
                formatFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setLanguageFilter('all');
                    setCategoryFilter('all');
                    setSportTopicFilter('all');
                    setFormatFilter('all');
                  }}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer self-start sm:self-auto"
                >
                  Reset Filters
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Language
                </label>
                <select
                  value={languageFilter}
                  onChange={(e) => setLanguageFilter(e.target.value as 'all' | PodcastLanguage)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <option value="all">All Languages (English · Luganda · Swahili)</option>
                  {PODCAST_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Podcast Category
                </label>
                <select
                  value={categoryFilter}
                  onChange={(e) => handleCategoryFilterChange(e.target.value as 'all' | PodcastCategory)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <option value="all">All Categories (Tech · Sports · Sports Tech)</option>
                  {PODCAST_CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  {categoryFilter === 'tech'
                    ? 'Tech Focus / Custom Topic'
                    : categoryFilter === 'sports' || categoryFilter === 'sports_tech'
                    ? 'Sport Discipline'
                    : 'Sport / Tech Focus'}
                </label>
                <select
                  value={sportTopicFilter}
                  onChange={(e) => setSportTopicFilter(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <option value="all">
                    {categoryFilter === 'tech'
                      ? 'All Tech Topics'
                      : categoryFilter === 'sports' || categoryFilter === 'sports_tech'
                      ? 'All Sports'
                      : 'All Sports & Tech Topics'}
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
                      <optgroup label="Sports (Sports & Sports Tech Podcasts)">
                        {sportFilterList.map((sport) => (
                          <option key={`sp_${sport}`} value={sport}>
                            {sport}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Tech Topics (Tech Podcasts)">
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

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Format
                </label>
                <select
                  value={formatFilter}
                  onChange={(e) => setFormatFilter(e.target.value as 'all' | PodcastFormatType)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
                >
                  <option value="all">
                    All {activeTalkMediaKind === 'audio' ? 'Audio Formats' : 'Video Formats'}
                  </option>
                  {(activeTalkMediaKind === 'audio'
                    ? PODCAST_AUDIO_FORMAT_OPTIONS
                    : PODCAST_VIDEO_FORMAT_OPTIONS
                  ).map((fmt) => (
                    <option key={fmt.id} value={fmt.id}>
                      {fmt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

      {/* 3. Episodes List */}
      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500">Loading Sportech Podcast Episodes...</div>
      ) : visibleTalks.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
          {activeTalkMediaKind === 'audio' ? (
            <Headphones className="w-10 h-10 text-violet-300 mx-auto" />
          ) : (
            <Film className="w-10 h-10 text-slate-300 mx-auto" />
          )}
          <h3 className="text-base font-bold text-slate-900">
            No {activeTalkMediaKind === 'audio' ? 'Audio Podcasts' : 'Video Podcasts'} in This Filter Yet
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {activeTalkMediaKind === 'audio'
              ? 'Create a full audio episode, micro-cast soundbite, or serialized audio briefing by uploading, linking Spotify/SoundCloud, or recording with your mic.'
              : 'Create a live YouTube broadcast, full video episode, 9:16 video short, or creator reel.'}
          </p>
          <button
            type="button"
            onClick={() => openTalkModal(undefined, activeTalkMediaKind)}
            className={`px-4 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTalkMediaKind === 'audio'
                ? 'bg-violet-600 hover:bg-violet-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {activeTalkMediaKind === 'audio' ? 'New Audio Podcast' : 'New Video Podcast'}
            </span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleTalks.map((talk) => {
            const probe = getLatestSessionProbe(talk.id);
            const itemKind = inferTalkMediaKind(talk);
            const itemFormat = inferTalkFormat(talk);
            const epTag = formatEpisodeNumberTag(talk);
            const isVertical = itemKind === 'video' && (itemFormat === 'short' || itemFormat === 'reel');
            return (
              <div
                key={talk.id}
                className={`p-5 rounded-2xl bg-white border shadow-xs flex flex-col justify-between gap-4 ${
                  talk.status === 'live'
                    ? 'border-red-300 ring-1 ring-red-200'
                    : itemKind === 'audio'
                    ? 'border-violet-200'
                    : 'border-slate-200'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      {talk.status === 'live' ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black uppercase flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                          <span>LIVE NOW</span>
                        </span>
                      ) : talk.status === 'scheduled' && talk.autoStartOnYouTubeLive ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold uppercase flex items-center gap-1">
                          <Satellite className="w-3 h-3 text-red-600 animate-pulse" />
                          <span>Listening for YouTube</span>
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold uppercase">
                          {getTalkStatusLabel(talk.status)}
                        </span>
                      )}

                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase inline-flex items-center gap-1 ${
                          itemKind === 'audio'
                            ? 'bg-violet-50 text-violet-700 border border-violet-200'
                            : isVertical
                            ? 'bg-pink-50 text-pink-700 border border-pink-200'
                            : 'bg-blue-50 text-blue-700 border border-blue-200'
                        }`}
                      >
                        {itemKind === 'audio' ? (
                          <Headphones className="w-3 h-3" />
                        ) : isVertical ? (
                          <Smartphone className="w-3 h-3" />
                        ) : (
                          <Film className="w-3 h-3" />
                        )}
                        <span>{getPodcastFormatLabel(itemFormat, true)}</span>
                      </span>

                      <span className="text-[11px] font-semibold text-blue-700">
                        {inferTalkLanguage(talk)} · {getPodcastCategoryLabel(inferTalkCategory(talk), true)}
                        {talk.sportTopic ? ` · ${talk.sportTopic}` : ''}
                      </span>
                      {talk.publicationStatus === 'draft' && (
                        <span
                          className={`text-[11px] font-bold ${
                            talk.reviewStatus === 'changes_requested'
                              ? 'text-[#B42318]'
                              : talk.reviewStatus === 'in_review'
                                ? 'text-[#245BFF]'
                                : 'text-black/60'
                          }`}
                        >
                          · {REVIEW_STATUS_LABELS[talk.reviewStatus || 'draft']}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setStageTalk(talk)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                          itemKind === 'audio'
                            ? 'bg-violet-50 hover:bg-violet-100 text-violet-700'
                            : 'bg-blue-50 hover:bg-blue-100 text-blue-700'
                        }`}
                      >
                        {itemKind === 'audio' ? (
                          <Headphones className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                        <span>{itemKind === 'audio' ? 'Listen' : 'Stage'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openTalkModal(talk)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-blue-600 cursor-pointer"
                        title="Edit episode"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      {(isAdmin || talk.publicationStatus !== 'published') && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(talk)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-slate-500 hover:text-red-600 cursor-pointer"
                        title="Delete episode"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      )}
                    </div>
                  </div>

                  {epTag && (
                    <div className="text-[11px] font-bold uppercase tracking-wider text-violet-700 tabular-nums">
                      {epTag}
                    </div>
                  )}

                  <h3 className="text-base font-bold text-slate-900">
                    {talk.title}
                  </h3>
                  <div className="text-xs text-slate-700 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold flex items-center gap-1">
                      <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                      {talk.speakerName}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">{talk.speakerRole}</span>
                    {talk.speakerOrganization && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-500 flex items-center gap-1">
                          <Building2 className="w-3 h-3" />
                          {talk.speakerOrganization}
                        </span>
                      </>
                    )}
                  </div>

                  <p className="text-xs text-slate-500 line-clamp-2">
                    {talk.description || talk.topicTheme}
                  </p>

                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                    <span>Apps: {(talk.targetApps || ['all']).map(getTalkTargetAppLabel).join(', ')}</span>
                    {talk.durationMinutes && (
                      <>
                        <span>·</span>
                        <span>{talk.durationMinutes} min</span>
                      </>
                    )}
                    {talk.scheduledStart && (
                      <>
                        <span>·</span>
                        <span>{formatScheduledDateTime(talk.scheduledStart)}</span>
                      </>
                    )}
                    {talk.status === 'scheduled' && talk.scheduledStart && !talk.autoStartOnYouTubeLive && (
                      <>
                        <span>·</span>
                        <span className="text-blue-700 font-semibold">
                          {formatCountdownUntil(talk.scheduledStart)}
                        </span>
                      </>
                    )}
                  </div>

                  {probe && talk.status === 'scheduled' && talk.autoStartOnYouTubeLive && (
                    <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                      {probe.status === 'live'
                        ? `Live YouTube stream detected${probe.title ? `: ${probe.title}` : ''}`
                        : probe.status === 'upcoming'
                        ? `Upcoming YouTube broadcast ready${probe.title ? `: ${probe.title}` : ''}`
                        : probe.error
                        ? probe.error
                        : `Listening for YouTube Studio live broadcast (last checked ${new Date(probe.checkedAt).toLocaleTimeString()})`}
                    </div>
                  )}
                </div>

                {/* Quick Actions Footer */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px]">
                  {itemKind === 'video' && talk.status === 'scheduled' && talk.autoStartOnYouTubeLive && (
                    <button
                      type="button"
                      onClick={() => triggerImmediateYouTubeLiveCheck(talk.id)}
                      className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" />
                      <span>Check YouTube Live Now</span>
                    </button>
                  )}

                  {itemKind === 'video' && talk.status === 'scheduled' && (isAdmin || talk.publicationStatus === 'published') && (
                    <button
                      type="button"
                      onClick={() =>
                        void sportechTalksService.updateSportechTalkStatus(talk.id, 'live', {
                          startedAt: new Date().toISOString(),
                          autoStartOnYouTubeLive: false,
                          ...(isAdmin ? { publicationStatus: 'published' as const } : {}),
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Radio className="w-3 h-3" />
                      <span>Go Live Now</span>
                    </button>
                  )}

                  {itemKind === 'video' && talk.status === 'live' && (
                    <button
                      type="button"
                      onClick={() =>
                        void sportechTalksService.updateSportechTalkStatus(
                          talk.id,
                          talk.streamUrl ? 'recorded' : 'ended',
                          {
                            endedAt: new Date().toISOString(),
                            recordingUrl: talk.recordingUrl || talk.streamUrl || undefined,
                          }
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <StopCircle className="w-3 h-3" />
                      <span>End Live &amp; Archive Replay</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setAttachModalTalk(talk);
                      setAttachUrlInput(
                        itemKind === 'audio'
                          ? talk.audioUrl || ''
                          : talk.recordingUrl || talk.streamUrl || ''
                      );
                      setAttachDurationInput(talk.durationMinutes || (itemKind === 'audio' ? 25 : 45));
                      setAttachPublishNow(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>
                      {itemKind === 'audio'
                        ? talk.audioUrl
                          ? 'Update Audio Link'
                          : 'Attach Audio'
                        : talk.recordingUrl
                        ? 'Update Video Link'
                        : 'Upload / Attach Video'}
                    </span>
                  </button>

                  {!isAdmin && talk.publicationStatus === 'draft' && talk.reviewStatus !== 'in_review' && (
                    <button
                      type="button"
                      onClick={() => void sendTalkForReview(talk)}
                      className="px-3 py-1.5 rounded-lg bg-[#245BFF] hover:bg-[#1B47D6] text-white font-bold flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <Send className="w-3 h-3" />
                      <span>Send for review</span>
                    </button>
                  )}
                  {!isAdmin && talk.reviewStatus === 'changes_requested' && talk.reviewNote && (
                    <p className="basis-full rounded-lg bg-[#D92D20]/5 px-3 py-2 text-[12px] text-[#B42318]">
                      <span className="font-bold">Note from the Podcast admin:</span> {talk.reviewNote}
                    </p>
                  )}
                  {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      void sportechTalksService.updateSportechTalkStatus(talk.id, talk.status, {
                        publicationStatus: talk.publicationStatus === 'published' ? 'draft' : 'published',
                      });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer ml-auto"
                  >
                    {talk.publicationStatus === 'published' ? (
                      <>
                        <EyeOff className="w-3 h-3" />
                        <span>Move to Draft</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3 h-3" />
                        <span>Publish</span>
                      </>
                    )}
                  </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Create / Edit / In-Browser Record Talk Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                {mediaKind === 'audio' ? (
                  <Headphones className="w-5 h-5 text-violet-400" />
                ) : (
                  <Film className="w-5 h-5 text-blue-400" />
                )}
                <h3 className="text-base font-bold">
                  {editingTalk
                    ? `Edit ${mediaKind === 'audio' ? 'Audio Podcast' : 'Video Podcast'}: ${editingTalk.title}`
                    : `Create or Record ${mediaKind === 'audio' ? 'Audio Podcast' : 'Video Podcast'}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopRecorderTracks();
                  setIsRecording(false);
                  setModalOpen(false);
                }}
                className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveTalk} className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {formError && (
                <PopupMessageNotice
                  variant="error"
                  title="Check Episode Details"
                  message={formError}
                  onDismiss={() => setFormError(null)}
                />
              )}

              {/* Stream Type (Video vs Audio) & Specific Creator Format */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <div className="space-y-2">
                  <div className="font-bold text-slate-900">1. Podcast Stream Type *</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => switchMediaKindInModal('video')}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        mediaKind === 'video'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Film className="w-4 h-4" />
                        <span>Video Podcast</span>
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        Full episodes, 9:16 Shorts, Reels, YouTube Live &amp; Mini-Docs
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => switchMediaKindInModal('audio')}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        mediaKind === 'audio'
                          ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Headphones className="w-4 h-4" />
                        <span>Audio Podcast</span>
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        Studio audio episodes, Soundbites, Audio Q&amp;As &amp; Spotify/MP3 feeds
                      </div>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-bold text-slate-900">2. Specific Creator Format *</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {(mediaKind === 'audio'
                      ? PODCAST_AUDIO_FORMAT_OPTIONS
                      : PODCAST_VIDEO_FORMAT_OPTIONS
                    ).map((fmt) => {
                      const active = podcastFormat === fmt.id;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          onClick={() => setPodcastFormat(fmt.id)}
                          className={`p-2.5 rounded-xl border text-left cursor-pointer transition-colors ${
                            active
                              ? mediaKind === 'audio'
                                ? 'bg-violet-600 text-white border-violet-600'
                                : 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <div className="font-bold">{fmt.label}</div>
                          <div className="text-[10px] opacity-80 mt-0.5 line-clamp-2">
                            {fmt.description}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Episode Title, Series / Season / Episode # & Domain */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-800 mb-1">Episode Title *</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      mediaKind === 'audio'
                        ? 'e.g. Matchday Psychology: Inside Elite Coach Briefings'
                        : 'e.g. Navigating Teenager Sports Careers & Academic Balance'
                    }
                    maxLength={200}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                    required
                  />
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Series / Show Name (Optional)</label>
                    <input
                      type="text"
                      value={seriesName}
                      onChange={(e) => setSeriesName(e.target.value)}
                      maxLength={120}
                      placeholder="e.g. Sportech Lab Diaries"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Season #</label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={seasonNumber}
                      onChange={(e) => setSeasonNumber(e.target.value)}
                      placeholder="1"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Episode #</label>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={episodeNumber}
                      onChange={(e) => setEpisodeNumber(e.target.value)}
                      placeholder="12"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 tabular-nums"
                    />
                  </div>
                </div>

                {/* Language, Podcast Category & Dependent Sport / Custom Topic Dropdowns */}
                <div className="sm:col-span-2 p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-900">
                    Language, Podcast Track &amp; Sport / Focus Classification *
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Language *</label>
                      <select
                        value={language}
                        onChange={(e) => setLanguage(e.target.value as PodcastLanguage)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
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
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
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
                        {podcastCategory === 'tech' ? 'Tech Focus / Custom Topic' : 'Sport Discipline *'}
                      </label>
                      <select
                        value={sportTopicPreset}
                        onChange={(e) => setSportTopicPreset(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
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
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        {podcastCategory === 'tech'
                          ? 'Write Custom Tech Podcast Topic *'
                          : 'Write Custom Sport Name *'}
                      </label>
                      <input
                        type="text"
                        value={customSportTopic}
                        onChange={(e) => setCustomSportTopic(e.target.value)}
                        maxLength={100}
                        placeholder={
                          podcastCategory === 'tech'
                            ? 'e.g. Sports Broadcast AI, Embedded Sensors, Cloud Live Streaming'
                            : 'e.g. Futsal, Squash, Rowing, Woodball'
                        }
                        className="w-full px-3 py-2 rounded-xl bg-white border border-blue-400 text-slate-900 focus:outline-none focus:border-blue-600"
                        required
                      />
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Topic Focus / Theme</label>
                  <input
                    type="text"
                    value={topicTheme}
                    onChange={(e) => setTopicTheme(e.target.value)}
                    placeholder="e.g. Sports Telemetry, Teen Mentorship, VAR Insights"
                    maxLength={160}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-800 mb-1">Topic Domain Pillar *</label>
                  <select
                    value={domain}
                    onChange={(e) => setDomain(e.target.value as TalkTopicDomain)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    {TALK_DOMAIN_LIST.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-800 mb-1">Episode Summary &amp; Key Takeaways</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={3000}
                    placeholder="Describe what listeners or viewers will gain from this episode..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 resize-none focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Target Apps Multi-Select */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="font-bold text-slate-800">
                  Target Apps &amp; Audiences * (where this talk appears)
                </div>
                <div className="flex flex-wrap gap-2">
                  {TALK_TARGET_APP_OPTIONS.map((opt) => {
                    const active = targetApps.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleToggleTargetApp(opt.id)}
                        className={`px-3 py-1.5 rounded-xl font-semibold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Speaker / Pundit Section */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-blue-600" />
                  <span>Podcast Host / Guest Professional / Pundit Details</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Speaker Name *</label>
                    <input
                      type="text"
                      value={speakerName}
                      onChange={(e) => setSpeakerName(e.target.value)}
                      maxLength={120}
                      placeholder="e.g. Dr. Sarah Namukasa / Coach Kato"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                      required
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Professional Role *</label>
                    <select
                      value={speakerRole}
                      onChange={(e) => setSpeakerRole(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                    >
                      {TALK_SPEAKER_ROLE_PRESETS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                      <option value="__custom__">Custom Role...</option>
                    </select>
                  </div>

                  {speakerRole === '__custom__' && (
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">Custom Speaker Role *</label>
                      <input
                        type="text"
                        value={customSpeakerRole}
                        onChange={(e) => setCustomSpeakerRole(e.target.value)}
                        maxLength={120}
                        placeholder="e.g. Former National Team Captain / Teen Robotics Mentor"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Organization / Club / Company</label>
                    <input
                      type="text"
                      value={speakerOrganization}
                      onChange={(e) => setSpeakerOrganization(e.target.value)}
                      maxLength={140}
                      placeholder="e.g. FUFA, Makerere Robotics, Sportech"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Cover Poster / Thumbnail (URL or Upload)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={thumbnailUrl}
                        onChange={(e) => setThumbnailUrl(e.target.value)}
                        placeholder="https://... (optional)"
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                      />
                      <label className="px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 font-semibold text-slate-700 cursor-pointer shrink-0">
                        <span>Upload</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (ev) => {
                            const file = ev.target.files?.[0];
                            if (!file) return;
                            try {
                              const compressed = await compressImageForFirestore(file, 235000);
                              setThumbnailUrl(compressed.dataUrl);
                            } catch (err) {
                              setFormError(getReadableErrorMessage(err, 'Could not process thumbnail image.'));
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {thumbnailUrl.trim() && (
                    <div className="sm:col-span-2 rounded-xl overflow-hidden bg-slate-900 max-h-40 flex items-center justify-center border border-slate-200">
                      <img
                        src={thumbnailUrl}
                        alt="Talk cover preview"
                        referrerPolicy="no-referrer"
                        className="max-h-40 w-full object-cover"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Highlight Clip URL (Optional — featured inside the landing page Video Highlights reel)
                    </label>
                    <input
                      type="text"
                      value={highlightVideoUrl}
                      onChange={(e) => setHighlightVideoUrl(e.target.value)}
                      placeholder="https://youtube.com/shorts/... or https://youtu.be/... (optional)"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Short Speaker Bio</label>
                    <textarea
                      rows={2}
                      value={speakerBio}
                      onChange={(e) => setSpeakerBio(e.target.value)}
                      maxLength={1000}
                      placeholder="Background, achievements, or expertise of the speaker..."
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* Delivery Mode: Separate Video vs Audio Delivery Options */}
              {mediaKind === 'audio' ? (
                <div className="p-4 rounded-2xl bg-violet-50/70 border border-violet-200 space-y-4">
                  <div className="font-bold text-slate-900 flex items-center gap-2">
                    <Headphones className="w-4 h-4 text-violet-700" />
                    <span>Audio Podcast Source &amp; Studio Recorder *</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('audio_upload')}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        deliveryMode === 'audio_upload'
                          ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Upload className="w-4 h-4" />
                        <span>Upload Audio or Paste Feed Link</span>
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        Spotify, SoundCloud, Apple Podcasts, Google Drive, MP3 URL, or upload clip (&lt;390KB)
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryMode('audio_recording')}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        deliveryMode === 'audio_recording'
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Mic className="w-4 h-4" />
                        <span>Record Mic Audio in Studio</span>
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        Record clean voice / soundbite directly from your microphone
                      </div>
                    </button>
                  </div>

                  {deliveryMode === 'audio_upload' && (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="font-semibold text-slate-800">
                          Audio Episode Link (Spotify, SoundCloud, Apple Podcasts, Drive, or MP3)
                        </label>
                        <label className="px-3 py-1.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadingMediaFile ? 'Reading...' : 'Upload Audio File (<390KB)'}</span>
                          <input
                            type="file"
                            accept="audio/*"
                            className="hidden"
                            disabled={uploadingMediaFile}
                            onChange={async (ev) => {
                              const file = ev.target.files?.[0];
                              if (!file) return;
                              setUploadingMediaFile(true);
                              setFormError(null);
                              try {
                                const clip = await readSmallAudioClipForFirestore(file, 390000);
                                setAudioUrl(clip.dataUrl);
                              } catch (err) {
                                setFormError(
                                  getReadableErrorMessage(err, 'Use Spotify, SoundCloud, Drive, or an MP3 link for larger episodes.')
                                );
                              } finally {
                                setUploadingMediaFile(false);
                                ev.target.value = '';
                              }
                            }}
                          />
                        </label>
                      </div>
                      <input
                        type="text"
                        value={audioUrl}
                        onChange={(e) => setAudioUrl(e.target.value)}
                        placeholder="https://open.spotify.com/episode/... or https://soundcloud.com/... or .mp3 URL"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                      />

                      <label className="flex items-start gap-2.5 cursor-pointer bg-white p-3 rounded-xl border border-slate-200">
                        <input
                          type="checkbox"
                          checked={deferUploadLater}
                          onChange={(e) => setDeferUploadLater(e.target.checked)}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="font-bold text-slate-900">
                            Save audio episode details now &amp; upload audio later
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Saves as &ldquo;Pending Upload&rdquo; so you can prepare speaker details &amp; cover artwork first.
                          </div>
                        </div>
                      </label>
                    </div>
                  )}

                  {deliveryMode === 'audio_recording' && (
                    <div className="space-y-3 pt-1 bg-white p-3.5 rounded-xl border border-slate-200">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <Volume2 className="w-4 h-4 text-violet-700" />
                            <span>In-Browser Microphone Studio Recorder</span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Record straight from your mic, preview immediately, download .webm to upload to Drive/Spotify, or paste your hosted audio link below.
                          </div>
                        </div>
                        {isRecording && (
                          <span className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-mono font-bold text-xs flex items-center gap-1.5 tabular-nums">
                            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                            REC {formatTimer(recordingSeconds)}
                          </span>
                        )}
                      </div>

                      {recordedPreviewUrl && !isRecording && (
                        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800">
                          <audio src={recordedPreviewUrl} controls className="w-full" />
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {!isRecording ? (
                          <button
                            type="button"
                            onClick={() => void startInBrowserRecording('mic')}
                            className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Mic className="w-3.5 h-3.5" />
                            <span>Start Mic Recording</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={stopInBrowserRecording}
                            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <StopCircle className="w-4 h-4" />
                            <span>Stop Audio Recording</span>
                          </button>
                        )}

                        {recordedPreviewUrl && recordedBlob && (
                          <a
                            href={recordedPreviewUrl}
                            download={`${(title || 'sportech-audio-podcast').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.webm`}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download Audio (.webm)</span>
                          </a>
                        )}
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Hosted Audio Link (optional — leave blank to preview your local studio recording first)
                        </label>
                        <input
                          type="text"
                          value={audioUrl}
                          onChange={(e) => setAudioUrl(e.target.value)}
                          placeholder="https://open.spotify.com/... or https://drive.google.com/..."
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 space-y-4">
                  <div className="font-bold text-slate-900">Video Podcast Delivery Format *</div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('youtube_live')}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        deliveryMode === 'youtube_live'
                          ? 'bg-red-600 text-white border-red-600 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Youtube className="w-4 h-4" />
                        <span>YouTube Live</span>
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        Stream via YouTube Studio &amp; auto-start in app
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryMode('recorded_upload')}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        deliveryMode === 'recorded_upload'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Film className="w-4 h-4" />
                        <span>Upload / Link Video</span>
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        Paste YouTube, Shorts, Drive, MP4 link or upload clip (&lt;390KB)
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryMode('in_app_recording')}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        deliveryMode === 'in_app_recording'
                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <Camera className="w-4 h-4" />
                        <span>Record in Studio</span>
                      </div>
                      <div className="text-[10px] opacity-85 mt-0.5">
                        Record camera or screen now for upload later
                      </div>
                    </button>
                  </div>

                  {deliveryMode === 'youtube_live' && (
                    <div className="space-y-3 pt-1">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          YouTube Channel URL (@handle / UC...) or Direct Live Link
                        </label>
                        <input
                          type="text"
                          value={streamUrl}
                          onChange={(e) => setStreamUrl(e.target.value)}
                          placeholder="https://www.youtube.com/@YourChannel or https://youtube.com/live/VIDEO_ID"
                          className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                        />
                      </div>

                      <label className="flex items-start gap-2.5 cursor-pointer bg-white p-3 rounded-xl border border-slate-200">
                        <input
                          type="checkbox"
                          checked={autoStartOnYouTubeLive}
                          onChange={(e) => setAutoStartOnYouTubeLive(e.target.checked)}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="font-bold text-slate-900">
                            Auto-Listen to YouTube Studio (Go Live Automatically)
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Head to YouTube Studio to start your broadcast; Sportech listens in and goes LIVE automatically for viewers.
                          </div>
                        </div>
                      </label>
                    </div>
                  )}

                  {deliveryMode === 'recorded_upload' && (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <label className="font-semibold text-slate-800">
                          Recorded Video Link (YouTube, Shorts, Vimeo, Google Drive, or MP4)
                        </label>
                        <label className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer inline-flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadingMediaFile ? 'Reading...' : 'Upload Short Video (<390KB)'}</span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/*"
                            className="hidden"
                            disabled={uploadingMediaFile}
                            onChange={async (ev) => {
                              const file = ev.target.files?.[0];
                              if (!file) return;
                              setUploadingMediaFile(true);
                              setFormError(null);
                              try {
                                const clip = await readSmallVideoClipForFirestore(file, 390000);
                                setRecordingUrl(clip.dataUrl);
                              } catch (err) {
                                setFormError(
                                  getReadableErrorMessage(err, 'Host longer HD video on YouTube or Google Drive and paste the link.')
                                );
                              } finally {
                                setUploadingMediaFile(false);
                                ev.target.value = '';
                              }
                            }}
                          />
                        </label>
                      </div>
                      <input
                        type="text"
                        value={recordingUrl}
                        onChange={(e) => setRecordingUrl(e.target.value)}
                        placeholder="https://youtu.be/... or https://youtube.com/shorts/... or https://drive.google.com/..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900"
                      />

                      <label className="flex items-start gap-2.5 cursor-pointer bg-white p-3 rounded-xl border border-slate-200">
                        <input
                          type="checkbox"
                          checked={deferUploadLater}
                          onChange={(e) => setDeferUploadLater(e.target.checked)}
                          className="mt-0.5"
                        />
                        <div>
                          <div className="font-bold text-slate-900">
                            Save episode now &amp; upload recorded video later
                          </div>
                          <div className="text-[11px] text-slate-600">
                            Creates the episode as &ldquo;Pending Upload&rdquo; so you can prepare speaker details first and attach the video URL once uploaded.
                          </div>
                        </div>
                      </label>
                    </div>
                  )}

                  {deliveryMode === 'in_app_recording' && (
                    <div className="space-y-3 pt-1 bg-white p-3.5 rounded-xl border border-slate-200">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900">In-Browser Video Studio Recorder</div>
                          <div className="text-[11px] text-slate-600">
                            Record your episode with camera or screen share, download the file to upload to YouTube/Drive, and paste the link below.
                          </div>
                        </div>
                        {isRecording && (
                          <span className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-mono font-bold text-xs flex items-center gap-1.5 tabular-nums">
                            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                            REC {formatTimer(recordingSeconds)}
                          </span>
                        )}
                      </div>

                      {(isRecording || recordedPreviewUrl) && (
                        <div className="rounded-xl overflow-hidden bg-slate-950 aspect-video max-h-56 w-full flex items-center justify-center">
                          {isRecording ? (
                            <video
                              ref={liveVideoPreviewRef}
                              muted
                              playsInline
                              className="w-full h-full object-contain"
                            />
                          ) : recordedPreviewUrl ? (
                            <video
                              src={recordedPreviewUrl}
                              controls
                              playsInline
                              className="w-full h-full object-contain"
                            />
                          ) : null}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {!isRecording ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void startInBrowserRecording('camera')}
                              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Camera className="w-3.5 h-3.5" />
                              <span>Record Camera + Mic</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void startInBrowserRecording('screen')}
                              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <MonitorUp className="w-3.5 h-3.5" />
                              <span>Record Screen + Mic</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={stopInBrowserRecording}
                            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <StopCircle className="w-4 h-4" />
                            <span>Stop Recording ({recordingSourceKind})</span>
                          </button>
                        )}

                        {recordedPreviewUrl && recordedBlob && (
                          <a
                            href={recordedPreviewUrl}
                            download={`${(title || 'sportech-podcast').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.webm`}
                            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download Recording (.webm)</span>
                          </a>
                        )}
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Uploaded Video Link (paste after uploading downloaded video, or leave blank to attach later)
                        </label>
                        <input
                          type="text"
                          value={recordingUrl}
                          onChange={(e) => setRecordingUrl(e.target.value)}
                          placeholder="https://youtu.be/... or https://drive.google.com/..."
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-slate-900"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Scheduling & Publication */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Scheduled Date &amp; Time</label>
                  <input
                    type="datetime-local"
                    value={scheduledLocal}
                    onChange={(e) => setScheduledLocal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estimated Duration (mins)</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value) || 45)}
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
                    <option value="published">Published (Visible in Apps)</option>
                    <option value="draft">Draft (Staff Only)</option>
                  </select>
                </div>
                ) : editingTalk?.publicationStatus === 'published' ? (
                <div>
                  <span className="block font-semibold text-slate-700 mb-1">Review</span>
                  <p className="text-sm text-black/70">Published. Ask a Podcast admin to unpublish it before changing the content.</p>
                </div>
                ) : (
                <div>
                  <label htmlFor="talk-review-choice" className="block font-semibold text-slate-700 mb-1">When you save</label>
                  <select
                    id="talk-review-choice"
                    value={reviewChoice}
                    onChange={(e) => setReviewChoice(e.target.value as 'draft' | 'in_review')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  >
                    <option value="in_review">Send to the Podcast admin for review</option>
                    <option value="draft">Keep as a draft for now</option>
                  </select>
                </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tags (comma separated)</label>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="youth, coding, sports science, punditry"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  />
                </div>
                {isAdmin ? (
                <label className="flex items-center gap-2 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featured}
                    onChange={(e) => setFeatured(e.target.checked)}
                  />
                  <span className="font-semibold text-slate-800 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    Feature this Episode at top of Sportech Podcast
                  </span>
                </label>
                ) : (
                <div>
                  <label htmlFor="talk-topic" className="block font-semibold text-slate-700 mb-1">Approved topic (optional)</label>
                  <select
                    id="talk-topic"
                    value={topicProposalId}
                    onChange={(e) => setTopicProposalId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                  >
                    <option value="">Not linked to a topic</option>
                    {approvedTopics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stopRecorderTracks();
                    setIsRecording(false);
                    setModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Episode...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{editingTalk ? 'Save Changes' : 'Save Podcast Episode'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Attach / Upload Recorded Video OR Audio Link Modal */}
      {attachModalTalk && (() => {
        const attachIsAudio = inferTalkMediaKind(attachModalTalk) === 'audio';
        return (
          <div
            className="fixed inset-0 z-[92] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  {attachIsAudio ? (
                    <Headphones className="w-4 h-4 text-violet-600 shrink-0" />
                  ) : (
                    <Film className="w-4 h-4 text-blue-600 shrink-0" />
                  )}
                  <span className="truncate">
                    {attachIsAudio ? 'Attach Audio:' : 'Attach Video:'} {attachModalTalk.title}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setAttachModalTalk(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAttachRecordingSubmit} className="space-y-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block font-semibold text-slate-700">
                      {attachIsAudio
                        ? 'Audio URL (Spotify, SoundCloud, Apple, Drive, MP3) *'
                        : 'Video URL (YouTube, Shorts, Drive, Vimeo, MP4) *'}
                    </label>
                    <label className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold cursor-pointer">
                      <span>{attachIsAudio ? 'Upload MP3 (<390KB)' : 'Upload Clip (<390KB)'}</span>
                      <input
                        type="file"
                        accept={attachIsAudio ? 'audio/*' : 'video/mp4,video/webm,video/*'}
                        className="hidden"
                        onChange={async (ev) => {
                          const file = ev.target.files?.[0];
                          if (!file) return;
                          try {
                            const res = attachIsAudio
                              ? await readSmallAudioClipForFirestore(file, 390000)
                              : await readSmallVideoClipForFirestore(file, 390000);
                            setAttachUrlInput(res.dataUrl);
                          } catch (err) {
                            setActionError(getReadableErrorMessage(err, 'File exceeds inline upload limit; paste hosted URL instead.'));
                          }
                          ev.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={attachUrlInput}
                    onChange={(e) => setAttachUrlInput(e.target.value)}
                    placeholder={
                      attachIsAudio
                        ? 'https://open.spotify.com/episode/... or https://soundcloud.com/...'
                        : 'https://youtu.be/... or https://drive.google.com/...'
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900"
                    required
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Duration (minutes)</label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={attachDurationInput}
                    onChange={(e) => setAttachDurationInput(Number(e.target.value) || 30)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 tabular-nums"
                  />
                </div>

                {isAdmin && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={attachPublishNow}
                    onChange={(e) => setAttachPublishNow(e.target.checked)}
                  />
                  <span className="font-semibold text-slate-800">
                    Publish episode immediately to members
                  </span>
                </label>
                )}

                <div className="pt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAttachModalTalk(null)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={attachingVideo}
                    className={`px-4 py-2 rounded-xl text-white font-bold cursor-pointer disabled:opacity-50 ${
                      attachIsAudio
                        ? 'bg-violet-600 hover:bg-violet-700'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {attachingVideo
                      ? 'Saving...'
                      : attachIsAudio
                      ? 'Save & Publish Audio'
                      : 'Save & Publish Video'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Stage Preview Modal */}
      <SportechTalkPlayerModal
        isOpen={Boolean(stageTalk)}
        talk={stageTalk}
        isStaff={true}
        currentUser={{
          uid: currentUser.uid,
          displayName: currentUser.displayName,
          email: currentUser.email,
          role: currentUser.role,
        }}
        onClose={() => setStageTalk(null)}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDialogModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Podcast Episode"
        message={
          deleteTarget
            ? `Permanently delete "${deleteTarget.title}" by ${deleteTarget.speakerName}?`
            : ''
        }
        confirmLabel="Delete Episode"
        isProcessing={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
};
