import {
  PodcastCategory,
  PodcastFormatType,
  PodcastLanguage,
  PodcastMediaKind,
  ServiceId,
  ShowcaseAspectOrientation,
  ShowcaseContentFormat,
  SportechTalk,
  SportechTalkShowcaseItem,
  TalkDeliveryMode,
  TalkStatus,
  TalkTargetApp,
  TalkTopicDomain,
} from '../types';
import { getYouTubeThumbnailUrl } from './streamEmbed';
import { formatFileSize, readAndCompressImage } from './fileUpload';
import { validateBrowserFileMagicBytes } from './fileSecurity';

export interface TalkDomainMeta {
  id: TalkTopicDomain;
  label: string;
  shortLabel: string;
  description: string;
  accentBg: string;
  accentText: string;
  gradientClass: string;
}

export const TALK_DOMAIN_LIST: TalkDomainMeta[] = [
  {
    id: 'sports',
    label: 'Sports & Performance',
    shortLabel: 'Sports',
    description: 'Insights from athletes, coaches, referees, scouts, and match analysts.',
    accentBg: 'bg-blue-50',
    accentText: 'text-blue-700',
    gradientClass: 'from-slate-900 via-blue-950 to-slate-900',
  },
  {
    id: 'technology',
    label: 'Technology & Engineering',
    shortLabel: 'Technology',
    description: 'Software architecture, AI, telemetry, mobile systems, and digital innovation.',
    accentBg: 'bg-indigo-50',
    accentText: 'text-indigo-700',
    gradientClass: 'from-slate-900 via-indigo-950 to-slate-900',
  },
  {
    id: 'teenager_education',
    label: 'Teenager Education',
    shortLabel: 'Teen Education',
    description: 'Academic balance, digital literacy, life skills, and mentorship for teens.',
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
    gradientClass: 'from-slate-900 via-emerald-950 to-slate-900',
  },
  {
    id: 'sports_tech',
    label: 'Sports & Technology',
    shortLabel: 'Sports Tech',
    description: 'Wearables, VAR systems, data analytics, and modern officiating technology.',
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-700',
    gradientClass: 'from-slate-900 via-sky-950 to-slate-900',
  },
  {
    id: 'career_leadership',
    label: 'Career & Leadership',
    shortLabel: 'Leadership',
    description: 'Dual-career guidance, contracts, communication, and sports governance.',
    accentBg: 'bg-amber-50',
    accentText: 'text-amber-800',
    gradientClass: 'from-slate-900 via-slate-800 to-slate-950',
  },
  {
    id: 'officiating_ethics',
    label: 'Officiating & Integrity',
    shortLabel: 'Officiating',
    description: 'Laws of the game, conflict resolution, safeguarding, and fair play.',
    accentBg: 'bg-slate-100',
    accentText: 'text-slate-700',
    gradientClass: 'from-slate-900 via-zinc-900 to-slate-950',
  },
];

export const TALK_DOMAIN_MAP: Record<TalkTopicDomain, TalkDomainMeta> = TALK_DOMAIN_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<TalkTopicDomain, TalkDomainMeta>
);

export const TALK_TARGET_APP_OPTIONS: {
  id: TalkTargetApp;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'all', label: 'All Sportech Apps', shortLabel: 'All Apps' },
  { id: 'code-academy', label: 'Sportech Code Academy', shortLabel: 'Code Academy' },
  { id: 'athlete-education', label: 'Sportech Athlete Academy', shortLabel: 'Athlete Academy' },
  { id: 'coach-education', label: 'Sportech Coaches Academy', shortLabel: 'Coaches Academy' },
  { id: 'referees-academy', label: 'Sportech Referees Academy', shortLabel: 'Referees Academy' },
  { id: 'teenager-education', label: 'Teenager Education Hub', shortLabel: 'Teen Education' },
];

export const TALK_SPEAKER_ROLE_PRESETS: string[] = [
  'Podcast Host',
  'Podcast Host & Moderator',
  'Sports Pundit & Analyst',
  'Software Architect / Engineer',
  'Youth Program Host / Coach',
  'Professional Athlete',
  'Head Coach / Tactician',
  'FIFA / Federation Referee Instructor',
  'Sports Scientist & Physiologist',
  'AI & Sports Data Specialist',
  'Sports Psychologist & Mentor',
  'Founder / Industry Leader',
  'Guest Pundit / Commentator',
];

export const PODCAST_LANGUAGES: PodcastLanguage[] = ['English', 'Luganda', 'Swahili'];

export interface PodcastCategoryMeta {
  id: PodcastCategory;
  label: string;
  shortLabel: string;
  description: string;
  defaultDomain: TalkTopicDomain;
  accentBg: string;
  accentText: string;
  borderClass: string;
}

export const PODCAST_CATEGORY_OPTIONS: PodcastCategoryMeta[] = [
  {
    id: 'tech',
    label: 'Tech Podcasts',
    shortLabel: 'Tech',
    description: 'Software engineering, AI, cloud architecture, cybersecurity, and digital product craft.',
    defaultDomain: 'technology',
    accentBg: 'bg-indigo-50',
    accentText: 'text-indigo-700',
    borderClass: 'border-indigo-200',
  },
  {
    id: 'sports',
    label: 'Sports Podcasts',
    shortLabel: 'Sports',
    description: 'Coaching tactics, athlete stories, officiating ethics, competitions, and grassroots sport.',
    defaultDomain: 'sports',
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
    borderClass: 'border-emerald-200',
  },
  {
    id: 'sports_tech',
    label: 'Sports Tech Podcasts',
    shortLabel: 'Sports Tech',
    description: 'Wearables, telemetry, VAR officiating systems, match analytics, and sports innovation.',
    defaultDomain: 'sports_tech',
    accentBg: 'bg-blue-50',
    accentText: 'text-blue-700',
    borderClass: 'border-blue-200',
  },
];

export const PODCAST_CATEGORY_MAP: Record<PodcastCategory, PodcastCategoryMeta> =
  PODCAST_CATEGORY_OPTIONS.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<PodcastCategory, PodcastCategoryMeta>);

/** Podcast topics next to "Our Sports Offer", which comes first (see podcastSportOptions). */
export const PODCAST_SPORT_OPTIONS: string[] = ['Tennis', 'Table Tennis', 'Badminton', 'Cycling', 'Golf', 'Martial Arts', 'Multi-Sport / General'];

export const podcastSportOptions = (ours: { name: string }[]): string[] =>
  [...ours.map((s) => s.name.trim()), ...PODCAST_SPORT_OPTIONS].filter((n, i, all) => n && all.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i);

export const PODCAST_TECH_TOPIC_OPTIONS: string[] = [
  'AI & Machine Learning',
  'Software & Web Engineering',
  'Sports Data & Telemetry',
  'Wearables & IoT Hardware',
  'Mobile & Cloud Systems',
  'Cybersecurity & Privacy',
  'EdTech & Digital Literacy',
  'Video Analysis & Computer Vision',
];

export const CUSTOM_SPORT_TOPIC_VALUE = '__custom__';

export function inferTalkLanguage(talk: { language?: PodcastLanguage }): PodcastLanguage {
  if (talk.language === 'Luganda' || talk.language === 'Swahili' || talk.language === 'English') {
    return talk.language;
  }
  return 'English';
}

export function inferTalkCategory(talk: {
  podcastCategory?: PodcastCategory;
  domain?: TalkTopicDomain;
}): PodcastCategory {
  if (
    talk.podcastCategory === 'tech' ||
    talk.podcastCategory === 'sports' ||
    talk.podcastCategory === 'sports_tech'
  ) {
    return talk.podcastCategory;
  }
  if (talk.domain === 'technology') return 'tech';
  if (talk.domain === 'sports' || talk.domain === 'officiating_ethics') return 'sports';
  return 'sports_tech';
}

export function getPodcastCategoryLabel(category: PodcastCategory, short = false): string {
  const meta = PODCAST_CATEGORY_MAP[category];
  if (!meta) return short ? 'Podcast' : 'Sportech Podcasts';
  return short ? meta.shortLabel : meta.label;
}

export function inferTalkSportTopic(talk: { sportTopic?: string }): string {
  return (talk.sportTopic || '').trim();
}

export function mapPodcastCategoryToDefaultDomain(category: PodcastCategory): TalkTopicDomain {
  return PODCAST_CATEGORY_MAP[category]?.defaultDomain || 'sports_tech';
}

export interface PodcastFormatMeta {
  id: PodcastFormatType;
  mediaKind: PodcastMediaKind;
  label: string;
  shortLabel: string;
  description: string;
  defaultDurationLabel?: string;
}

export const PODCAST_VIDEO_FORMAT_OPTIONS: PodcastFormatMeta[] = [
  {
    id: 'full_episode',
    mediaKind: 'video',
    label: 'Full Video Episode',
    shortLabel: 'Video Episode',
    description: 'Standard widescreen (16:9) full-length podcast interview or studio show.',
  },
  {
    id: 'short',
    mediaKind: 'video',
    label: 'Video Short (9:16 Vertical)',
    shortLabel: 'Video Short',
    description: 'Vertical 9:16 micro-highlight, YouTube Short, or fast key insight under 90s.',
  },
  {
    id: 'reel',
    mediaKind: 'video',
    label: 'Creator Reel (Fast Cut)',
    shortLabel: 'Reel',
    description: 'Dynamic visual recap reel edited for quick discovery and highlights.',
  },
  {
    id: 'live_stream',
    mediaKind: 'video',
    label: 'Live Studio Broadcast',
    shortLabel: 'Live Broadcast',
    description: 'Real-time live video broadcast synced with YouTube Studio & live Q&A.',
  },
  {
    id: 'interview',
    mediaKind: 'video',
    label: 'Pundit Roundtable / Interview',
    shortLabel: 'Interview',
    description: '1-on-1 interview or multi-guest tactical debate panel.',
  },
  {
    id: 'documentary',
    mediaKind: 'video',
    label: 'Mini-Doc / Behind the Scenes',
    shortLabel: 'Mini-Doc',
    description: 'Field story, academy visit, or behind-the-scenes sports tech feature.',
  },
];

export const PODCAST_AUDIO_FORMAT_OPTIONS: PodcastFormatMeta[] = [
  {
    id: 'audio_episode',
    mediaKind: 'audio',
    label: 'Full Audio Episode',
    shortLabel: 'Audio Episode',
    description: 'Long-form studio audio conversation ready for focused commute or training listening.',
  },
  {
    id: 'audio_bite',
    mediaKind: 'audio',
    label: 'Audio Soundbite / Micro-Cast',
    shortLabel: 'Audio Bite',
    description: 'Crisp 1–5 minute voice note, coaching tip, or tactical soundbite.',
  },
  {
    id: 'audio_interview',
    mediaKind: 'audio',
    label: 'Audio Roundtable / Q&A',
    shortLabel: 'Audio Q&A',
    description: 'Guest pundit interview or member Q&A recorded as pure audio.',
  },
  {
    id: 'audio_series',
    mediaKind: 'audio',
    label: 'Serialized Audio Briefing',
    shortLabel: 'Audio Series',
    description: 'Recurring weekly sports science, tech, or youth mentorship audio briefing.',
  },
];

export const ALL_PODCAST_FORMAT_OPTIONS: PodcastFormatMeta[] = [
  ...PODCAST_VIDEO_FORMAT_OPTIONS,
  ...PODCAST_AUDIO_FORMAT_OPTIONS,
];

export const SHOWCASE_HIGHLIGHT_FORMAT_OPTIONS: {
  id: ShowcaseContentFormat;
  mediaKind: PodcastMediaKind;
  label: string;
  shortLabel: string;
  defaultDuration: string;
  defaultOrientation: ShowcaseAspectOrientation;
}[] = [
  {
    id: 'short',
    mediaKind: 'video',
    label: 'Video Short (9:16 Vertical)',
    shortLabel: 'Short',
    defaultDuration: '00:55 Short',
    defaultOrientation: 'portrait',
  },
  {
    id: 'reel',
    mediaKind: 'video',
    label: 'Creator Reel (Fast Cut)',
    shortLabel: 'Reel',
    defaultDuration: '01:15 Reel',
    defaultOrientation: 'portrait',
  },
  {
    id: 'highlight',
    mediaKind: 'video',
    label: 'Video Highlight (16:9)',
    shortLabel: 'Highlight',
    defaultDuration: '02:30 Clip',
    defaultOrientation: 'landscape',
  },
  {
    id: 'trailer',
    mediaKind: 'video',
    label: 'Episode Trailer / Teaser',
    shortLabel: 'Trailer',
    defaultDuration: '01:00 Trailer',
    defaultOrientation: 'landscape',
  },
  {
    id: 'audio_clip',
    mediaKind: 'audio',
    label: 'Audio Soundbite Clip',
    shortLabel: 'Audio Clip',
    defaultDuration: '02:00 Audio',
    defaultOrientation: 'square',
  },
];

export function getPodcastFormatMeta(format?: PodcastFormatType): PodcastFormatMeta | undefined {
  if (!format) return undefined;
  return ALL_PODCAST_FORMAT_OPTIONS.find((item) => item.id === format);
}

export function getPodcastFormatLabel(format?: PodcastFormatType, short = false): string {
  const meta = getPodcastFormatMeta(format);
  if (!meta) return 'Full Episode';
  return short ? meta.shortLabel : meta.label;
}

export function inferTalkMediaKind(talk: Partial<SportechTalk>): PodcastMediaKind {
  if (talk.mediaKind === 'audio' || talk.mediaKind === 'video') {
    return talk.mediaKind;
  }
  if (talk.deliveryMode === 'audio_upload' || talk.deliveryMode === 'audio_recording') {
    return 'audio';
  }
  if (talk.podcastFormat && talk.podcastFormat.startsWith('audio_')) {
    return 'audio';
  }
  const hasAudio = Boolean((talk.audioUrl || '').trim());
  const hasVideo = Boolean((talk.streamUrl || talk.recordingUrl || '').trim());
  if (hasAudio && !hasVideo) {
    return 'audio';
  }
  return 'video';
}

export function inferTalkFormat(talk: Partial<SportechTalk>): PodcastFormatType {
  if (talk.podcastFormat) return talk.podcastFormat;
  const mediaKind = inferTalkMediaKind(talk);
  if (mediaKind === 'audio') {
    return 'audio_episode';
  }
  if (talk.status === 'live' || talk.deliveryMode === 'youtube_live') {
    return 'live_stream';
  }
  const playable = (talk.recordingUrl || talk.streamUrl || '').trim();
  if (/youtube\.com\/shorts\//i.test(playable)) {
    return 'short';
  }
  return 'full_episode';
}

export function inferShowcaseMediaKind(item: Partial<SportechTalkShowcaseItem>): PodcastMediaKind {
  if (item.mediaKind === 'audio' || item.mediaKind === 'video') {
    return item.mediaKind;
  }
  if (item.contentFormat === 'audio_clip' || (item.audioUrl && !item.videoUrl)) {
    return 'audio';
  }
  return 'video';
}

export function inferShowcaseContentFormat(item: Partial<SportechTalkShowcaseItem>): ShowcaseContentFormat {
  if (item.contentFormat) return item.contentFormat;
  if (item.kind === 'upcoming_poster') return 'poster';
  if (item.audioUrl && !item.videoUrl) return 'audio_clip';
  if (/youtube\.com\/shorts\//i.test(item.videoUrl || '')) return 'short';
  if (item.aspectOrientation === 'portrait') return 'reel';
  return 'highlight';
}

export function getShowcaseContentFormatLabel(format?: ShowcaseContentFormat): string {
  switch (format) {
    case 'short':
      return 'Video Short';
    case 'reel':
      return 'Creator Reel';
    case 'trailer':
      return 'Episode Trailer';
    case 'audio_clip':
      return 'Audio Soundbite';
    case 'poster':
      return 'Upcoming Poster';
    case 'highlight':
    default:
      return 'Video Highlight';
  }
}

export function isVerticalPodcastFormat(
  format?: PodcastFormatType | ShowcaseContentFormat,
  aspectOrientation?: ShowcaseAspectOrientation,
  url?: string
): boolean {
  if (format === 'short' || format === 'reel') return true;
  if (aspectOrientation === 'portrait') return true;
  if (url && /youtube\.com\/shorts\//i.test(url)) return true;
  return false;
}

export function formatEpisodeNumberTag(talk: Partial<SportechTalk>): string {
  const parts: string[] = [];
  if (talk.seriesName?.trim()) parts.push(talk.seriesName.trim());
  if (talk.seasonNumber && talk.episodeNumber) {
    parts.push(`S${String(talk.seasonNumber).padStart(2, '0')} · E${String(talk.episodeNumber).padStart(2, '0')}`);
  } else if (talk.episodeNumber) {
    parts.push(`EP ${String(talk.episodeNumber).padStart(2, '0')}`);
  } else if (talk.seasonNumber) {
    parts.push(`Season ${talk.seasonNumber}`);
  }
  return parts.join(' · ');
}

export function getTalkTargetAppLabel(appId: TalkTargetApp): string {
  const match = TALK_TARGET_APP_OPTIONS.find((opt) => opt.id === appId);
  return match ? match.shortLabel : appId;
}

export function getTalkDomainLabel(domain: TalkTopicDomain): string {
  return TALK_DOMAIN_MAP[domain]?.shortLabel || 'Podcast';
}

export function getTalkDomainFullLabel(domain: TalkTopicDomain): string {
  return TALK_DOMAIN_MAP[domain]?.label || 'Sportech Podcast';
}

export function getTalkStatusLabel(status: TalkStatus): string {
  switch (status) {
    case 'live':
      return 'Live Now';
    case 'scheduled':
      return 'Upcoming Live';
    case 'recorded':
      return 'Recorded Episode';
    case 'pending_upload':
      return 'Pending Upload';
    case 'ended':
      return 'Broadcast Ended';
    default:
      return status;
  }
}

export function getTalkDeliveryLabel(mode: TalkDeliveryMode): string {
  switch (mode) {
    case 'youtube_live':
      return 'YouTube Live Stream';
    case 'recorded_upload':
      return 'Uploaded Video';
    case 'in_app_recording':
      return 'Studio Video Recording';
    case 'audio_upload':
      return 'Uploaded Audio';
    case 'audio_recording':
      return 'Studio Mic Recording';
    default:
      return mode;
  }
}

export function doesTalkMatchApp(
  talk: SportechTalk,
  appId?: ServiceId | 'all' | 'teenager-education' | null
): boolean {
  if (!appId || appId === 'all') return true;
  const targets = Array.isArray(talk.targetApps) ? talk.targetApps : [];
  if (targets.length === 0 || targets.includes('all')) return true;
  return targets.includes(appId);
}

export function getTalkPlayableUrl(talk: SportechTalk): string {
  const mediaKind = inferTalkMediaKind(talk);
  if (mediaKind === 'audio') {
    return (talk.audioUrl || talk.recordingUrl || talk.streamUrl || '').trim();
  }
  if (talk.status === 'live') {
    return (talk.streamUrl || talk.recordingUrl || '').trim();
  }
  return (talk.recordingUrl || talk.streamUrl || talk.audioUrl || '').trim();
}

export function getTalkThumbnailFallbackGradient(domain: TalkTopicDomain): string {
  return TALK_DOMAIN_MAP[domain]?.gradientClass || 'from-slate-900 via-blue-950 to-slate-900';
}

export const TALK_STUDIO_FALLBACK_IMAGES: Record<TalkTopicDomain, string> = {
  sports: '',
  technology: '',
  teenager_education: '',
  sports_tech: '',
  career_leadership: '',
  officiating_ethics: '',
};

export function getTalkDomainFallbackImage(_domain?: TalkTopicDomain): string {
  return '';
}

export function resolveTalkVisualImage(
  primaryImage?: string,
  videoUrl?: string,
  domain?: TalkTopicDomain
): string {
  const cleanImg = (primaryImage || '').trim();
  if (cleanImg) return cleanImg;
  const ytThumb = getYouTubeThumbnailUrl(videoUrl);
  if (ytThumb) return ytThumb;
  return getTalkDomainFallbackImage(domain);
}

export function doesShowcaseMatchApp(
  item: SportechTalkShowcaseItem,
  appId?: ServiceId | 'all' | 'teenager-education' | null
): boolean {
  if (!appId || appId === 'all') return true;
  const targets = Array.isArray(item.targetApps) ? item.targetApps : [];
  if (targets.length === 0 || targets.includes('all')) return true;
  return targets.includes(appId);
}

/**
 * Compresses an uploaded poster/cover image iteratively until it fits safely under Firestore's 250KB string rule.
 */
export async function compressImageForFirestore(
  file: File,
  maxChars = 235000
): Promise<{ dataUrl: string; sizeFormatted: string }> {
  const attempts: Array<[number, number]> = [
    [1100, 0.82],
    [900, 0.74],
    [760, 0.66],
    [640, 0.56],
  ];
  let lastResult = await readAndCompressImage(file, attempts[0][0], attempts[0][1]);
  if (lastResult.dataUrl.length <= maxChars) {
    return { dataUrl: lastResult.dataUrl, sizeFormatted: lastResult.sizeFormatted };
  }

  for (let i = 1; i < attempts.length; i += 1) {
    const [dim, qual] = attempts[i];
    lastResult = await readAndCompressImage(file, dim, qual);
    if (lastResult.dataUrl.length <= maxChars) {
      return { dataUrl: lastResult.dataUrl, sizeFormatted: lastResult.sizeFormatted };
    }
  }

  throw new Error(
    `Compressed image is still too large (${formatFileSize(lastResult.dataUrl.length)}). Choose a smaller JPG/PNG poster under 240 KB.`
  );
}

/**
 * Reads a short local video highlight clip (< 390 KB binary) as a base64 Data URL for direct Firestore storage,
 * or rejects cleanly if larger so the studio guides the host to paste a YouTube/Drive/MP4 link.
 */
export async function readSmallVideoClipForFirestore(
  file: File,
  maxRawBytes = 390000
): Promise<{ dataUrl: string; sizeFormatted: string }> {
  if (file.size > maxRawBytes) {
    throw new Error(
      `Video file is ${formatFileSize(file.size)}. Direct file storage supports short clips up to ${formatFileSize(maxRawBytes)}. Upload longer reels to YouTube / Google Drive and paste the link.`
    );
  }
  const magicCheck = await validateBrowserFileMagicBytes(file, 'video', maxRawBytes);
  if (!magicCheck.valid || !magicCheck.detectedMime) {
    throw new Error(magicCheck.error || 'Video file failed binary header verification.');
  }
  const verifiedMime = magicCheck.detectedMime;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read video file from disk.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      const base64Idx = rawDataUrl.indexOf(';base64,');
      const dataUrl =
        base64Idx >= 0 ? `data:${verifiedMime};base64,${rawDataUrl.slice(base64Idx + 8)}` : rawDataUrl;
      if (dataUrl.length > 545000) {
        reject(new Error('Encoded clip exceeds cloud document limit. Trim clip slightly or link via YouTube / Drive.'));
        return;
      }
      resolve({
        dataUrl,
        sizeFormatted: formatFileSize(file.size),
      });
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Reads a short/compressed local audio file (MP3, WAV, OGG, M4A < 390 KB raw) as a Data URL for direct Firestore storage,
 * or guides the creator to host longer episodes on Spotify, SoundCloud, Apple Podcasts, Google Drive, or an MP3 CDN.
 */
export async function readSmallAudioClipForFirestore(
  file: File,
  maxRawBytes = 390000
): Promise<{ dataUrl: string; sizeFormatted: string }> {
  if (file.size > maxRawBytes) {
    throw new Error(
      `Audio file is ${formatFileSize(file.size)}. Direct cloud document storage supports audio bites up to ${formatFileSize(maxRawBytes)}. Upload full-length audio episodes to Spotify, SoundCloud, Google Drive, or MP3 hosting and paste the link.`
    );
  }
  const magicCheck = await validateBrowserFileMagicBytes(file, 'audio', maxRawBytes);
  if (!magicCheck.valid || !magicCheck.detectedMime) {
    throw new Error(magicCheck.error || 'Audio file failed binary header verification.');
  }
  const verifiedMime = magicCheck.detectedMime;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read audio file from disk.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      const base64Idx = rawDataUrl.indexOf(';base64,');
      const dataUrl =
        base64Idx >= 0 ? `data:${verifiedMime};base64,${rawDataUrl.slice(base64Idx + 8)}` : rawDataUrl;
      if (dataUrl.length > 545000) {
        reject(new Error('Encoded audio exceeds document limit. Compress audio bitrate or paste a Spotify/SoundCloud/Drive URL.'));
        return;
      }
      resolve({
        dataUrl,
        sizeFormatted: formatFileSize(file.size),
      });
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Captures a poster frame at ~1s from a local video File so video highlights immediately get a crisp thumbnail.
 */
export async function extractVideoFramePoster(file: File): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const magicCheck = await validateBrowserFileMagicBytes(file, 'video', 50 * 1024 * 1024);
  if (!magicCheck.valid) return null;
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    let settled = false;
    const finish = (val: string | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      resolve(val);
    };

    const timer = window.setTimeout(() => finish(null), 5000);
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    video.onloadedmetadata = () => {
      try {
        video.currentTime = Math.min(1.0, Math.max(0.1, (video.duration || 2) * 0.25));
      } catch {
        window.clearTimeout(timer);
        finish(null);
      }
    };

    video.onseeked = () => {
      try {
        const w = Math.min(960, video.videoWidth || 960);
        const ratio = (video.videoHeight || 540) / Math.max(1, video.videoWidth || 960);
        const h = Math.max(1, Math.round(w * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          window.clearTimeout(timer);
          finish(null);
          return;
        }
        ctx.drawImage(video, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        window.clearTimeout(timer);
        finish(dataUrl.length <= 240000 ? dataUrl : null);
      } catch {
        window.clearTimeout(timer);
        finish(null);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    video.src = objectUrl;
  });
}

// ==========================================
// Local Browser IndexedDB Draft Video Store
// Allows hosts to record video talks in-browser and preview them immediately
// before downloading & uploading to YouTube / Google Drive / MP4 hosting.
// ==========================================
const DB_NAME = 'sportech_talks_local_media';
const STORE_NAME = 'recorded_talk_blobs';

function openLocalTalkDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable in this browser'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local talk media store'));
  });
}

export async function saveLocalTalkRecordingBlob(talkId: string, blob: Blob): Promise<void> {
  try {
    const db = await openLocalTalkDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blob, talkId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save local recording'));
    });
    db.close();
  } catch (err) {
    console.warn('Could not save local talk recording draft:', err);
  }
}

export async function getLocalTalkRecordingBlob(talkId: string): Promise<Blob | null> {
  try {
    const db = await openLocalTalkDb();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(talkId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return blob;
  } catch {
    return null;
  }
}

export async function deleteLocalTalkRecordingBlob(talkId: string): Promise<void> {
  try {
    const db = await openLocalTalkDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(talkId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // Ignore local cleanup warnings
  }
}
