import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  Unsubscribe,
} from '../backend/compat/firestore';
import { auth, db } from '../backend/compat/instances';
import { getActionableErrorDetails, handleFirestoreError, OperationType } from '../firebase/errors';
import {
  PodcastCategory,
  PodcastFormatType,
  PodcastLanguage,
  PodcastMediaKind,
  ServiceId,
  ShowcaseActionButton,
  ShowcaseAspectOrientation,
  ShowcaseButtonActionType,
  ShowcaseButtonVariant,
  ShowcaseContentFormat,
  SportechTalk,
  PodcastReviewStatus,
  SportechTalkMessage,
  SportechTalkShowcaseItem,
  TalkShowcaseItemKind,
  TalkStatus,
  TalkTargetApp,
  TalkTopicDomain,
} from '../types';
import { normalizeExternalStreamUrl } from '../utils/streamEmbed';
import {
  dispatchRuntimeNotice,
  safeStorageGet,
  safeStorageSet,
} from '../utils/safeHelpers';
import { doesShowcaseMatchApp, doesTalkMatchApp } from '../utils/talkHelpers';

function cleanFirestorePayload<T extends object>(obj: T): T {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      result[k] = v;
    }
  }
  return result as T;
}

function reportSnapshotIssue(source: string, err: unknown): void {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') && !auth.currentUser) {
    return;
  }
  if (
    lower.includes('resource-exhausted') ||
    lower.includes('quota') ||
    lower.includes('permission-denied') ||
    lower.includes('unavailable')
  ) {
    const details = getActionableErrorDetails(err);
    dispatchRuntimeNotice({
      ...details,
      source,
    });
  }
}

function safeReadCachedArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = safeStorageGet(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteCachedJson(key: string, value: unknown): void {
  try {
    safeStorageSet(key, JSON.stringify(value));
  } catch {
    // Ignore serialization or storage quota issues
  }
}

const TALKS_CACHE_KEY = 'sportech_talks_cache';
const SHOWCASE_CACHE_KEY = 'sportech_talk_showcase_cache';

export function sortShowcaseItems(list: SportechTalkShowcaseItem[]): SportechTalkShowcaseItem[] {
  return [...list].sort((a, b) => {
    if (a.featured && !b.featured) return -1;
    if (!a.featured && b.featured) return 1;
    const orderDiff = (a.displayOrder ?? 100) - (b.displayOrder ?? 100);
    if (orderDiff !== 0) return orderDiff;
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

function applyShowcaseFilters(
  list: SportechTalkShowcaseItem[],
  filters?: {
    kind?: TalkShowcaseItemKind | 'all';
    appId?: ServiceId | 'all' | 'teenager-education' | null;
    domain?: TalkTopicDomain | 'all';
    includeDrafts?: boolean;
  }
): SportechTalkShowcaseItem[] {
  let next = [...list];
  if (!filters?.includeDrafts) {
    next = next.filter((item) => item.publicationStatus === 'published');
  }
  if (filters?.kind && filters.kind !== 'all') {
    next = next.filter((item) => item.kind === filters.kind);
  }
  if (filters?.appId && filters.appId !== 'all') {
    next = next.filter((item) => doesShowcaseMatchApp(item, filters.appId));
  }
  if (filters?.domain && filters.domain !== 'all') {
    next = next.filter((item) => item.domain === filters.domain);
  }
  return sortShowcaseItems(next);
}

export function sortSportechTalks(list: SportechTalk[]): SportechTalk[] {
  const rank: Record<TalkStatus, number> = {
    live: 0,
    scheduled: 1,
    recorded: 2,
    ended: 3,
    pending_upload: 4,
  };
  return [...list].sort((a, b) => {
    const rDiff = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
    if (rDiff !== 0) return rDiff;
    if (a.featured && !b.featured) return -1;
    if (!a.featured && b.featured) return 1;
    if (a.status === 'scheduled') {
      return (a.scheduledStart || a.createdAt || '').localeCompare(b.scheduledStart || b.createdAt || '');
    }
    return (b.startedAt || b.createdAt || '').localeCompare(a.startedAt || a.createdAt || '');
  });
}

function applyTalkFilters(
  list: SportechTalk[],
  filters?: {
    appId?: ServiceId | 'all' | 'teenager-education' | null;
    domain?: TalkTopicDomain | 'all';
    includeDrafts?: boolean;
    createdBy?: string;
  }
): SportechTalk[] {
  let next = [...list];
  if (!filters?.includeDrafts) {
    next = next.filter((t) => t.publicationStatus === 'published');
  }
  if (filters?.appId && filters.appId !== 'all') {
    next = next.filter((t) => doesTalkMatchApp(t, filters.appId));
  }
  if (filters?.domain && filters.domain !== 'all') {
    next = next.filter((t) => t.domain === filters.domain);
  }
  if (filters?.createdBy) {
    next = next.filter((t) => t.createdBy === filters.createdBy);
  }
  return sortSportechTalks(next);
}

/** Team members may only keep an item as a draft or send it for review (task 5.2c). */
const normalizeReviewStatus = (value: unknown): PodcastReviewStatus | undefined =>
  value === 'draft' || value === 'in_review' || value === 'changes_requested' || value === 'approved'
    ? value
    : undefined;

export const sportechTalksService = {
  async getSportechTalks(filters?: {
    appId?: ServiceId | 'all' | 'teenager-education' | null;
    domain?: TalkTopicDomain | 'all';
    includeDrafts?: boolean;
    createdBy?: string;
  }): Promise<SportechTalk[]> {
    let list: SportechTalk[] = [];
    try {
      const snapshot = await getDocs(collection(db, 'sportech_talks'));
      list = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as SportechTalk);
      safeWriteCachedJson(TALKS_CACHE_KEY, list);
    } catch (err) {
      console.warn('Could not fetch sportech_talks from the database, using cache fallback:', err);
      list = safeReadCachedArray<SportechTalk>(TALKS_CACHE_KEY, []);
    }
    return applyTalkFilters(list, filters);
  },

  subscribeSportechTalks(
    callback: (talks: SportechTalk[]) => void,
    filters?: {
      appId?: ServiceId | 'all' | 'teenager-education' | null;
      domain?: TalkTopicDomain | 'all';
      includeDrafts?: boolean;
      createdBy?: string;
    }
  ): Unsubscribe {
    try {
      return onSnapshot(
        collection(db, 'sportech_talks'),
        (snapshot) => {
          const list = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as SportechTalk);
          safeWriteCachedJson(TALKS_CACHE_KEY, list);
          callback(applyTalkFilters(list, filters));
        },
        (err) => {
          console.warn('Sportech Talks snapshot listener error:', err);
          reportSnapshotIssue('sportech_talks.subscribe', err);
          const cached = safeReadCachedArray<SportechTalk>(TALKS_CACHE_KEY, []);
          callback(applyTalkFilters(cached, filters));
        }
      );
    } catch (err) {
      console.warn('Sportech Talks subscribe failed:', err);
      const cached = safeReadCachedArray<SportechTalk>(TALKS_CACHE_KEY, []);
      callback(applyTalkFilters(cached, filters));
      return () => {};
    }
  },

  subscribeTalkById(
    talkId: string,
    callback: (talk: SportechTalk | null) => void
  ): Unsubscribe {
    try {
      return onSnapshot(
        doc(db, 'sportech_talks', talkId),
        (snapshot) => {
          if (snapshot.exists()) {
            callback({ ...snapshot.data(), id: snapshot.id } as SportechTalk);
          } else {
            callback(null);
          }
        },
        (err) => {
          console.warn('Sportech Talk doc listener warning:', err);
          reportSnapshotIssue('sportech_talks.doc', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async saveSportechTalk(
    input: Omit<SportechTalk, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: string;
    }
  ): Promise<SportechTalk> {
    const talkId =
      input.id && /^[a-zA-Z0-9_-]+$/.test(input.id)
        ? input.id.slice(0, 128)
        : `talk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    const normalizedStreamUrl = input.streamUrl ? normalizeExternalStreamUrl(input.streamUrl).slice(0, 1000) : undefined;
    const normalizedRecordingUrl = input.recordingUrl
      ? normalizeExternalStreamUrl(input.recordingUrl).slice(0, 550000)
      : undefined;
    const normalizedAudioUrl = input.audioUrl
      ? normalizeExternalStreamUrl(input.audioUrl).slice(0, 550000)
      : undefined;
    const normalizedChannelUrl = input.youtubeChannelUrl
      ? normalizeExternalStreamUrl(input.youtubeChannelUrl).slice(0, 500)
      : undefined;

    const resolvedMediaKind: PodcastMediaKind =
      input.mediaKind === 'audio' ||
      input.deliveryMode === 'audio_upload' ||
      input.deliveryMode === 'audio_recording' ||
      input.podcastFormat?.startsWith('audio_')
        ? 'audio'
        : 'video';

    const resolvedPodcastFormat: PodcastFormatType =
      input.podcastFormat ||
      (resolvedMediaKind === 'audio'
        ? 'audio_episode'
        : input.deliveryMode === 'youtube_live'
        ? 'live_stream'
        : 'full_episode');

    const targetApps: TalkTargetApp[] =
      Array.isArray(input.targetApps) && input.targetApps.length > 0
        ? (Array.from(new Set(input.targetApps)).slice(0, 8) as TalkTargetApp[])
        : ['all'];

    const cleanTags = Array.isArray(input.tags)
      ? input.tags
          .map((t) => String(t).trim().slice(0, 50))
          .filter(Boolean)
          .slice(0, 8)
      : undefined;

    const publicationStatus: 'draft' | 'published' =
      input.publicationStatus === 'draft' ? 'draft' : 'published';

    const normalizedHighlightUrl = input.highlightVideoUrl
      ? normalizeExternalStreamUrl(input.highlightVideoUrl).slice(0, 1000)
      : undefined;

    const cleanSeasonNumber =
      input.seasonNumber !== undefined && !Number.isNaN(Number(input.seasonNumber)) && Number(input.seasonNumber) >= 1
        ? Math.max(1, Math.min(200, Math.round(Number(input.seasonNumber))))
        : undefined;
    const cleanEpisodeNumber =
      input.episodeNumber !== undefined && !Number.isNaN(Number(input.episodeNumber)) && Number(input.episodeNumber) >= 1
        ? Math.max(1, Math.min(5000, Math.round(Number(input.episodeNumber))))
        : undefined;

    const resolvedLanguage: PodcastLanguage =
      input.language === 'Luganda' || input.language === 'Swahili' ? input.language : 'English';
    const resolvedCategory: PodcastCategory =
      input.podcastCategory === 'tech' ||
      input.podcastCategory === 'sports' ||
      input.podcastCategory === 'sports_tech'
        ? input.podcastCategory
        : input.domain === 'technology'
        ? 'tech'
        : input.domain === 'sports' || input.domain === 'officiating_ethics'
        ? 'sports'
        : 'sports_tech';
    const cleanSportTopic = input.sportTopic?.trim().slice(0, 100) || undefined;

    const record: SportechTalk = cleanFirestorePayload<SportechTalk>({
      id: talkId,
      title: (input.title || '').trim().slice(0, 200),
      topicTheme: (input.topicTheme || input.title || 'Featured Talk').trim().slice(0, 160),
      description: (input.description || '').trim().slice(0, 3000),
      domain: input.domain || 'sports_tech',
      language: resolvedLanguage,
      podcastCategory: resolvedCategory,
      sportTopic: cleanSportTopic,
      mediaKind: resolvedMediaKind,
      podcastFormat: resolvedPodcastFormat,
      seriesName: input.seriesName?.trim().slice(0, 140) || undefined,
      seasonNumber: cleanSeasonNumber,
      episodeNumber: cleanEpisodeNumber,
      tags: cleanTags && cleanTags.length > 0 ? cleanTags : undefined,
      targetApps,
      speakerName: (input.speakerName || '').trim().slice(0, 120),
      speakerRole: (input.speakerRole || 'Guest Speaker').trim().slice(0, 120),
      speakerOrganization: input.speakerOrganization?.trim().slice(0, 140) || undefined,
      speakerBio: input.speakerBio?.trim().slice(0, 1000) || undefined,
      thumbnailUrl: input.thumbnailUrl?.trim().slice(0, 250000) || undefined,
      highlightVideoUrl: normalizedHighlightUrl || undefined,
      deliveryMode: input.deliveryMode || (resolvedMediaKind === 'audio' ? 'audio_upload' : 'recorded_upload'),
      status: input.status || 'recorded',
      streamUrl: normalizedStreamUrl || undefined,
      recordingUrl: normalizedRecordingUrl || undefined,
      audioUrl: normalizedAudioUrl || undefined,
      youtubeChannelUrl: normalizedChannelUrl || undefined,
      youtubeDetectedVideoId: input.youtubeDetectedVideoId?.trim().slice(0, 64) || undefined,
      autoStartOnYouTubeLive: input.autoStartOnYouTubeLive === true ? true : input.autoStartOnYouTubeLive === false ? false : undefined,
      listeningStartedAt: input.listeningStartedAt?.trim().slice(0, 64) || undefined,
      scheduledStart: input.scheduledStart?.trim().slice(0, 64) || undefined,
      durationMinutes:
        input.durationMinutes !== undefined
          ? Math.max(1, Math.min(600, Math.round(Number(input.durationMinutes) || 30)))
          : undefined,
      startedAt: input.startedAt?.trim().slice(0, 64) || undefined,
      endedAt: input.endedAt?.trim().slice(0, 64) || undefined,
      publicationStatus,
      reviewStatus: normalizeReviewStatus(input.reviewStatus),
      topicProposalId: input.topicProposalId?.trim().slice(0, 128) || undefined,
      featured: Boolean(input.featured),
      createdBy: (input.createdBy || 'staff').slice(0, 128),
      createdByName: input.createdByName?.trim().slice(0, 120) || undefined,
      createdAt: (input.createdAt || nowIso).slice(0, 64),
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'sportech_talks', talkId), record, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sportech_talks/${talkId}`);
    }

    {
      const cached = safeReadCachedArray<SportechTalk>(TALKS_CACHE_KEY, []);
      const next = [record, ...cached.filter((t) => t.id !== talkId)];
      safeWriteCachedJson(TALKS_CACHE_KEY, next);
    }

    return record;
  },

  async updateSportechTalkStatus(
    talkId: string,
    status: TalkStatus,
    extras?: Partial<
      Pick<
        SportechTalk,
        | 'streamUrl'
        | 'recordingUrl'
        | 'audioUrl'
        | 'mediaKind'
        | 'podcastFormat'
        | 'language'
        | 'podcastCategory'
        | 'sportTopic'
        | 'startedAt'
        | 'endedAt'
        | 'autoStartOnYouTubeLive'
        | 'youtubeChannelUrl'
        | 'listeningStartedAt'
        | 'youtubeDetectedVideoId'
        | 'publicationStatus'
        | 'durationMinutes'
        | 'deliveryMode'
        | 'featured'
      >
    >
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const normalizedExtras = extras
      ? {
          ...extras,
          ...(extras.streamUrl !== undefined
            ? { streamUrl: extras.streamUrl ? normalizeExternalStreamUrl(extras.streamUrl).slice(0, 1000) : undefined }
            : {}),
          ...(extras.recordingUrl !== undefined
            ? {
                recordingUrl: extras.recordingUrl
                  ? normalizeExternalStreamUrl(extras.recordingUrl).slice(0, 550000)
                  : undefined,
              }
            : {}),
          ...(extras.audioUrl !== undefined
            ? {
                audioUrl: extras.audioUrl
                  ? normalizeExternalStreamUrl(extras.audioUrl).slice(0, 550000)
                  : undefined,
              }
            : {}),
          ...(extras.youtubeChannelUrl !== undefined
            ? {
                youtubeChannelUrl: extras.youtubeChannelUrl
                  ? normalizeExternalStreamUrl(extras.youtubeChannelUrl).slice(0, 500)
                  : undefined,
              }
            : {}),
        }
      : {};

    const updatePayload = cleanFirestorePayload({
      status,
      ...(status === 'live' && !extras?.startedAt ? { startedAt: nowIso } : {}),
      ...(status === 'ended' && !extras?.endedAt ? { endedAt: nowIso } : {}),
      ...normalizedExtras,
      updatedAt: nowIso,
    });

    try {
      await updateDoc(doc(db, 'sportech_talks', talkId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sportech_talks/${talkId}`);
    }

    {
      const cached = safeReadCachedArray<SportechTalk>(TALKS_CACHE_KEY, []);
      if (cached.length > 0) {
        const next = cached.map((t) => (t.id === talkId ? { ...t, ...updatePayload } : t));
        safeWriteCachedJson(TALKS_CACHE_KEY, next);
      }
    }
  },

  async deleteSportechTalk(talkId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'sportech_talks', talkId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `sportech_talks/${talkId}`);
    }

    {
      const cached = safeReadCachedArray<SportechTalk>(TALKS_CACHE_KEY, []);
      if (cached.length > 0) {
        safeWriteCachedJson(TALKS_CACHE_KEY, cached.filter((t) => t.id !== talkId));
      }
    }
  },

  // ==========================================
  // AUDIENCE DISCUSSION & Q&A FOR TALKS
  // ==========================================
  subscribeTalkMessages(
    talkId: string,
    callback: (messages: SportechTalkMessage[]) => void
  ): Unsubscribe {
    try {
      return onSnapshot(
        collection(db, 'sportech_talks', talkId, 'messages'),
        (snapshot) => {
          const msgs = snapshot.docs
            .map((d) => ({ ...d.data(), id: d.id }) as SportechTalkMessage)
            .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
          callback(msgs);
        },
        (err) => {
          console.warn('Talk messages listener warning:', err);
          reportSnapshotIssue('sportech_talks.messages', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async sendTalkMessage(
    talkId: string,
    input: Omit<SportechTalkMessage, 'id' | 'talkId' | 'createdAt'>
  ): Promise<SportechTalkMessage> {
    const msgId = `tmsg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const record: SportechTalkMessage = cleanFirestorePayload({
      id: msgId,
      talkId,
      userId: input.userId,
      senderName: (input.senderName || 'Sportech Member').trim().slice(0, 120),
      senderRole: input.senderRole || 'learner',
      type: input.type || 'comment',
      text: (input.text || '').trim().slice(0, 1500),
      isPinned: Boolean(input.isPinned),
      isAnswered: Boolean(input.isAnswered),
      createdAt: new Date().toISOString(),
    });

    try {
      await setDoc(doc(db, 'sportech_talks', talkId, 'messages', msgId), record);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `sportech_talks/${talkId}/messages/${msgId}`);
    }

    return record;
  },

  async updateTalkMessageFlags(
    talkId: string,
    messageId: string,
    flags: Partial<Pick<SportechTalkMessage, 'isPinned' | 'isAnswered'>>
  ): Promise<void> {
    try {
      await updateDoc(doc(db, 'sportech_talks', talkId, 'messages', messageId), cleanFirestorePayload(flags));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sportech_talks/${talkId}/messages/${messageId}`);
    }
  },

  async deleteTalkMessage(talkId: string, messageId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'sportech_talks', talkId, 'messages', messageId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `sportech_talks/${talkId}/messages/${messageId}`);
    }
  },

  // ==========================================
  // VISUAL SHOWCASE: VIDEO HIGHLIGHTS & UPCOMING POSTERS
  // ==========================================
  async getTalkShowcaseItems(filters?: {
    kind?: TalkShowcaseItemKind | 'all';
    appId?: ServiceId | 'all' | 'teenager-education' | null;
    domain?: TalkTopicDomain | 'all';
    includeDrafts?: boolean;
  }): Promise<SportechTalkShowcaseItem[]> {
    let list: SportechTalkShowcaseItem[] = [];
    try {
      const snapshot = await getDocs(collection(db, 'sportech_talk_showcase'));
      list = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as SportechTalkShowcaseItem);
      safeWriteCachedJson(SHOWCASE_CACHE_KEY, list);
    } catch (err) {
      console.warn('Could not fetch sportech_talk_showcase from the database, using cache fallback:', err);
      list = safeReadCachedArray<SportechTalkShowcaseItem>(SHOWCASE_CACHE_KEY, []);
    }
    return applyShowcaseFilters(list, filters);
  },

  subscribeTalkShowcaseItems(
    callback: (items: SportechTalkShowcaseItem[]) => void,
    filters?: {
      kind?: TalkShowcaseItemKind | 'all';
      appId?: ServiceId | 'all' | 'teenager-education' | null;
      domain?: TalkTopicDomain | 'all';
      includeDrafts?: boolean;
    }
  ): Unsubscribe {
    try {
      return onSnapshot(
        collection(db, 'sportech_talk_showcase'),
        (snapshot) => {
          const list = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as SportechTalkShowcaseItem);
          safeWriteCachedJson(SHOWCASE_CACHE_KEY, list);
          callback(applyShowcaseFilters(list, filters));
        },
        (err) => {
          console.warn('Talk Showcase snapshot listener error:', err);
          reportSnapshotIssue('sportech_talk_showcase.subscribe', err);
          const cached = safeReadCachedArray<SportechTalkShowcaseItem>(SHOWCASE_CACHE_KEY, []);
          callback(applyShowcaseFilters(cached, filters));
        }
      );
    } catch {
      const cached = safeReadCachedArray<SportechTalkShowcaseItem>(SHOWCASE_CACHE_KEY, []);
      callback(applyShowcaseFilters(cached, filters));
      return () => {};
    }
  },

  async saveTalkShowcaseItem(
    input: Omit<SportechTalkShowcaseItem, 'id' | 'createdAt' | 'updatedAt'> & {
      id?: string;
      createdAt?: string;
    }
  ): Promise<SportechTalkShowcaseItem> {
    const itemId =
      input.id && /^[a-zA-Z0-9_-]+$/.test(input.id)
        ? input.id.slice(0, 128)
        : `showcase_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    const targetApps: TalkTargetApp[] =
      Array.isArray(input.targetApps) && input.targetApps.length > 0
        ? (Array.from(new Set(input.targetApps)).slice(0, 8) as TalkTargetApp[])
        : ['all'];

    const publicationStatus: 'draft' | 'published' =
      input.publicationStatus === 'draft' ? 'draft' : 'published';
    const aspectOrientation: ShowcaseAspectOrientation =
      input.aspectOrientation === 'portrait' || input.aspectOrientation === 'square'
        ? input.aspectOrientation
        : 'landscape';

    const cleanVideoUrl = input.videoUrl?.trim()
      ? normalizeExternalStreamUrl(input.videoUrl.trim()).slice(0, 550000)
      : undefined;
    const cleanAudioUrl = input.audioUrl?.trim()
      ? normalizeExternalStreamUrl(input.audioUrl.trim()).slice(0, 550000)
      : undefined;

    const resolvedShowcaseKind =
      input.kind === 'upcoming_poster' ? 'upcoming_poster' : 'video_highlight';
    const resolvedContentFormat: ShowcaseContentFormat =
      input.contentFormat ||
      (resolvedShowcaseKind === 'upcoming_poster'
        ? 'poster'
        : cleanAudioUrl && !cleanVideoUrl
        ? 'audio_clip'
        : 'highlight');
    const resolvedShowcaseMediaKind: PodcastMediaKind =
      input.mediaKind || (resolvedContentFormat === 'audio_clip' ? 'audio' : 'video');

    const validActions: ShowcaseButtonActionType[] = [
      'open_preview',
      'open_linked_talk',
      'external_link',
      'scroll_directory',
    ];
    const validVariants: ShowcaseButtonVariant[] = ['primary', 'dark', 'outline'];

    const cleanButtons: ShowcaseActionButton[] = Array.isArray(input.actionButtons)
      ? input.actionButtons
          .filter((btn) => btn && typeof btn.label === 'string' && btn.label.trim().length > 0)
          .slice(0, 4)
          .map((btn, idx) => {
            const actionType: ShowcaseButtonActionType = validActions.includes(btn.actionType)
              ? btn.actionType
              : 'open_preview';
            const variant: ShowcaseButtonVariant = validVariants.includes(btn.variant)
              ? btn.variant
              : 'primary';
            const normalizedBtnUrl =
              actionType === 'external_link' && btn.url?.trim()
                ? normalizeExternalStreamUrl(btn.url.trim()).slice(0, 500)
                : undefined;
            return cleanFirestorePayload<ShowcaseActionButton>({
              id: (btn.id || `btn_${idx + 1}_${Date.now()}`).slice(0, 64),
              label: btn.label.trim().slice(0, 40),
              actionType,
              url: normalizedBtnUrl,
              variant,
            });
          })
      : [];

    const resolvedShowcaseLanguage: PodcastLanguage =
      input.language === 'Luganda' || input.language === 'Swahili' ? input.language : 'English';
    const resolvedShowcaseCategory: PodcastCategory =
      input.podcastCategory === 'tech' ||
      input.podcastCategory === 'sports' ||
      input.podcastCategory === 'sports_tech'
        ? input.podcastCategory
        : input.domain === 'technology'
        ? 'tech'
        : input.domain === 'sports' || input.domain === 'officiating_ethics'
        ? 'sports'
        : 'sports_tech';
    const cleanShowcaseSportTopic = input.sportTopic?.trim().slice(0, 100) || undefined;

    const record: SportechTalkShowcaseItem = cleanFirestorePayload<SportechTalkShowcaseItem>({
      id: itemId,
      kind: resolvedShowcaseKind,
      mediaKind: resolvedShowcaseMediaKind,
      contentFormat: resolvedContentFormat,
      title: (input.title || '').trim().slice(0, 200),
      caption: input.caption?.trim().slice(0, 1000) || undefined,
      badgeText: input.badgeText?.trim().slice(0, 60) || undefined,
      showBadge: input.showBadge === false ? false : input.showBadge === true ? true : undefined,
      eyebrowText: input.eyebrowText?.trim().slice(0, 140) || undefined,
      showOverlayText:
        input.showOverlayText === false ? false : input.showOverlayText === true ? true : undefined,
      actionButtons: cleanButtons.length > 0 ? cleanButtons : undefined,
      domain: input.domain || 'sports_tech',
      language: resolvedShowcaseLanguage,
      podcastCategory: resolvedShowcaseCategory,
      sportTopic: cleanShowcaseSportTopic,
      targetApps,
      speakerName: input.speakerName?.trim().slice(0, 120) || undefined,
      speakerRole: input.speakerRole?.trim().slice(0, 120) || undefined,
      imageUrl: input.imageUrl?.trim().slice(0, 250000) || undefined,
      videoUrl: cleanVideoUrl || undefined,
      audioUrl: cleanAudioUrl || undefined,
      durationLabel: input.durationLabel?.trim().slice(0, 40) || undefined,
      eventDateLabel: input.eventDateLabel?.trim().slice(0, 80) || undefined,
      aspectOrientation,
      linkedTalkId: input.linkedTalkId?.trim().slice(0, 128) || undefined,
      featured: Boolean(input.featured),
      displayOrder: Math.max(0, Math.min(10000, Math.round(Number(input.displayOrder) || 0))),
      publicationStatus,
      reviewStatus: normalizeReviewStatus(input.reviewStatus),
      createdBy: (input.createdBy || 'staff').slice(0, 128),
      createdByName: input.createdByName?.trim().slice(0, 120) || undefined,
      createdAt: (input.createdAt || nowIso).slice(0, 64),
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'sportech_talk_showcase', itemId), record);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sportech_talk_showcase/${itemId}`);
    }

    {
      const cached = safeReadCachedArray<SportechTalkShowcaseItem>(SHOWCASE_CACHE_KEY, []);
      const next = [record, ...cached.filter((i) => i.id !== itemId)];
      safeWriteCachedJson(SHOWCASE_CACHE_KEY, next);
    }

    return record;
  },

  async updateTalkShowcaseItem(
    itemId: string,
    updates: Partial<
      Pick<
        SportechTalkShowcaseItem,
        'publicationStatus' | 'featured' | 'displayOrder' | 'title' | 'caption' | 'eventDateLabel'
      >
    >
  ): Promise<void> {
    const payload = cleanFirestorePayload({
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    try {
      await updateDoc(doc(db, 'sportech_talk_showcase', itemId), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sportech_talk_showcase/${itemId}`);
    }

    {
      const cached = safeReadCachedArray<SportechTalkShowcaseItem>(SHOWCASE_CACHE_KEY, []);
      if (cached.length > 0) {
        const next = cached.map((item) => (item.id === itemId ? { ...item, ...payload } : item));
        safeWriteCachedJson(SHOWCASE_CACHE_KEY, next);
      }
    }
  },

  async deleteTalkShowcaseItem(itemId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'sportech_talk_showcase', itemId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `sportech_talk_showcase/${itemId}`);
    }

    {
      const cached = safeReadCachedArray<SportechTalkShowcaseItem>(SHOWCASE_CACHE_KEY, []);
      if (cached.length > 0) {
        safeWriteCachedJson(SHOWCASE_CACHE_KEY, cached.filter((i) => i.id !== itemId));
      }
    }
  },
};
