import { LearningMaterial, Lesson, LiveLectureSession, UnitTopic } from '../types';

export interface ResolvedStreamSource {
  kind: 'iframe' | 'video' | 'audio' | 'none';
  src: string;
  providerLabel: string;
  isYouTube?: boolean;
  isShort?: boolean;
  isAudioEmbed?: boolean;
  youtubeVideoId?: string;
  youtubeChannelId?: string;
  watchUrl?: string;
  isUnembeddableYouTube?: boolean;
  warning?: string;
}

export interface YouTubeUrlValidation {
  normalizedUrl: string;
  isYouTube: boolean;
  isEmbeddable: boolean;
  videoId?: string;
  channelId?: string;
  message?: string;
}

function parseHttpUrlStrict(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed;
  } catch {
    return null;
  }
}

function isExactOrSubdomain(hostname: string, allowedDomain: string): boolean {
  const host = hostname.toLowerCase();
  const domain = allowedDomain.toLowerCase();
  return host === domain || host.endsWith(`.${domain}`);
}

/**
 * Normalizes a pasted broadcast or video URL (trims whitespace/quotes, prepends https:// when omitted).
 */
export function normalizeExternalStreamUrl(rawUrl?: string): string {
  let url = (rawUrl || '').trim().replace(/^["'<]+|["'>]+$/g, '').trim();
  if (!url || /[\u0000-\u001f\u007f]/.test(url)) return '';

  // Reject dangerous active URL schemes (javascript:, vbscript:, non-media data: URIs)
  if (/^(?:javascript|vbscript):/i.test(url)) {
    return '';
  }

  // Preserve safe media data URIs (audio/video only) and blob URLs directly
  if (/^blob:/i.test(url) || /^data:(?:audio|video)\//i.test(url)) {
    return url;
  }
  if (/^data:/i.test(url)) {
    return '';
  }

  // Bare 11-char YouTube video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(url)) {
    return `https://www.youtube.com/watch?v=${url}`;
  }

  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(url)) {
    url = `https://${url}`;
  }
  const parsed = parseHttpUrlStrict(url);
  return parsed ? parsed.toString() : '';
}

export function getYouTubeThumbnailUrl(rawUrl?: string): string | undefined {
  const ytId = extractYouTubeVideoId(rawUrl);
  return ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : undefined;
}

/**
 * Extracts a YouTube 11-char video/broadcast ID from watch, live, youtu.be, embed, shorts, nocookie, or Studio video URLs.
 */
export function extractYouTubeVideoId(rawUrl?: string): string | null {
  const url = (rawUrl || '').trim();
  if (!url) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(url)) {
    return url;
  }

  const normalized = normalizeExternalStreamUrl(url);
  const parsed = parseHttpUrlStrict(normalized);
  if (!parsed) return null;
  const host = parsed.hostname.toLowerCase();
  const isYtHost =
    isExactOrSubdomain(host, 'youtube.com') ||
    isExactOrSubdomain(host, 'youtube-nocookie.com') ||
    host === 'youtu.be';
  if (!isYtHost) return null;

  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
    return /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : null;
  }

  const vParam = parsed.searchParams.get('v') || '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (
    segments.length >= 2 &&
    ['live', 'embed', 'shorts', 'v', 'video'].includes(segments[0].toLowerCase()) &&
    /^[a-zA-Z0-9_-]{11}$/.test(segments[1])
  ) {
    return segments[1];
  }
  return null;
}

export function extractYouTubeChannelId(rawUrl?: string): string | null {
  const normalized = normalizeExternalStreamUrl(rawUrl);
  const parsed = parseHttpUrlStrict(normalized);
  if (!parsed) return null;
  const host = parsed.hostname.toLowerCase();
  if (host === 'studio.youtube.com') return null;
  if (!isExactOrSubdomain(host, 'youtube.com') && !isExactOrSubdomain(host, 'youtube-nocookie.com')) {
    return null;
  }
  const channelQuery = parsed.searchParams.get('channel') || '';
  if (/^\/embed\/live_stream$/i.test(parsed.pathname) && /^UC[a-zA-Z0-9_-]{16,32}$/.test(channelQuery)) {
    return channelQuery;
  }
  const channelMatch = parsed.pathname.match(/^\/channel\/(UC[a-zA-Z0-9_-]{16,32})\/live\/?$/i);
  return channelMatch?.[1] || null;
}

export function validateYouTubeLiveUrl(rawUrl?: string): YouTubeUrlValidation {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { normalizedUrl: '', isYouTube: false, isEmbeddable: false };
  }

  const normalizedUrl = normalizeExternalStreamUrl(trimmed);
  const videoId = extractYouTubeVideoId(normalizedUrl);
  if (videoId) {
    return {
      normalizedUrl,
      isYouTube: true,
      isEmbeddable: true,
      videoId,
      message: `Valid YouTube Live/Video ID (${videoId}) — embeds directly inside Sportech.`,
    };
  }

  const channelId = extractYouTubeChannelId(normalizedUrl);
  if (channelId) {
    return {
      normalizedUrl,
      isYouTube: true,
      isEmbeddable: true,
      channelId,
      message: `YouTube Channel Live (${channelId}) detected. Note: ensure the live stream visibility is Public so channel embed connects.`,
    };
  }

  const parsed = parseHttpUrlStrict(normalizedUrl);
  const host = parsed?.hostname.toLowerCase() || '';
  const isYouTubeDomain =
    isExactOrSubdomain(host, 'youtube.com') ||
    isExactOrSubdomain(host, 'youtube-nocookie.com') ||
    host === 'youtu.be';

  if (isYouTubeDomain && parsed) {
    if (host === 'studio.youtube.com' && /^\/channel\//i.test(parsed.pathname)) {
      return {
        normalizedUrl,
        isYouTube: true,
        isEmbeddable: false,
        message:
          'YouTube Studio dashboard links cannot be framed directly. Open your Live stream in YouTube Studio and copy the Share link (e.g. youtube.com/live/VIDEO_ID or studio.youtube.com/video/VIDEO_ID/livestreaming).',
      };
    }
    if (/^\/(?:@|c\/|user\/)/i.test(parsed.pathname)) {
      return {
        normalizedUrl,
        isYouTube: true,
        isEmbeddable: false,
        message:
          'YouTube blocks @handle/live and custom channel links inside iframes. Please copy the specific broadcast Share link (youtube.com/live/VIDEO_ID or youtu.be/VIDEO_ID) or use your youtube.com/channel/UC.../live URL.',
      };
    }
    return {
      normalizedUrl,
      isYouTube: true,
      isEmbeddable: false,
      message:
        'No YouTube video/broadcast ID found in this link. Paste a link like https://youtube.com/live/VIDEO_ID or https://youtu.be/VIDEO_ID.',
    };
  }

  return {
    normalizedUrl,
    isYouTube: false,
    isEmbeddable: true,
    message: 'External video URL set (supports YouTube Live, Vimeo, Google Drive, or direct MP4).',
  };
}

export function isYouTubeStreamUrl(rawUrl?: string): boolean {
  const url = (rawUrl || '').trim();
  if (!url) return false;
  return Boolean(extractYouTubeVideoId(url) || extractYouTubeChannelId(url));
}

/**
 * Normalizes a YouTube channel URL (@handle, channel/UC..., studio.youtube.com/channel/UC...),
 * or direct live/watch link into a monitorable URL for background Go-Live detection.
 */
export function normalizeYouTubeMonitorUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim().replace(/^["'<]+|["'>]+$/g, '').trim();
  if (!trimmed) return '';

  // Bare @handle (e.g., "@SportechEducation")
  if (/^@[a-zA-Z0-9_.-]{2,80}$/.test(trimmed)) {
    return `https://www.youtube.com/${trimmed}/live`;
  }

  // Bare UC channel ID
  if (/^UC[a-zA-Z0-9_-]{18,30}$/.test(trimmed)) {
    return `https://www.youtube.com/channel/${trimmed}/live`;
  }

  const normalized = normalizeExternalStreamUrl(trimmed);

  // Direct video/broadcast ID takes priority
  const videoId = extractYouTubeVideoId(normalized);
  if (videoId) {
    return `https://www.youtube.com/live/${videoId}`;
  }

  const parsed = parseHttpUrlStrict(normalized);
  if (!parsed) return '';
  const host = parsed.hostname.toLowerCase();
  if (!isExactOrSubdomain(host, 'youtube.com')) {
    return normalized;
  }

  // studio.youtube.com/channel/UC... -> public channel /live endpoint
  const studioChannelMatch =
    host === 'studio.youtube.com' ? parsed.pathname.match(/^\/channel\/(UC[a-zA-Z0-9_-]{16,32})/i) : null;
  if (studioChannelMatch?.[1]) {
    return `https://www.youtube.com/channel/${studioChannelMatch[1]}/live`;
  }

  // youtube.com/channel/UC... -> /channel/UC.../live
  const channelMatch = parsed.pathname.match(/^\/channel\/(UC[a-zA-Z0-9_-]{16,32})/i);
  if (channelMatch?.[1]) {
    return `https://www.youtube.com/channel/${channelMatch[1]}/live`;
  }

  // youtube.com/@handle -> /@handle/live
  const handleMatch = parsed.pathname.match(/^\/(@[a-zA-Z0-9_.-]{2,80})/i);
  if (handleMatch?.[1]) {
    return `https://www.youtube.com/${handleMatch[1]}/live`;
  }

  // youtube.com/c/Name or youtube.com/user/Name -> append /live
  const customMatch = parsed.pathname.match(/^\/((?:c|user)\/[a-zA-Z0-9_.-]+)/i);
  if (customMatch?.[1]) {
    return `https://www.youtube.com/${customMatch[1]}/live`;
  }

  return normalized;
}

export function isMonitorableYouTubeSource(rawUrl?: string): boolean {
  const monitor = normalizeYouTubeMonitorUrl(rawUrl);
  if (!monitor) return false;
  const parsed = parseHttpUrlStrict(monitor);
  if (!parsed || !isExactOrSubdomain(parsed.hostname.toLowerCase(), 'youtube.com')) {
    return false;
  }
  return /^\/(?:@[^/]+\/live|channel\/UC[^/]+\/live|(?:c|user)\/[^/]+\/live|live\/[a-zA-Z0-9_-]{11})\/?$/i.test(
    parsed.pathname
  );
}

function getSafeOriginParam(): string {
  if (typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)) {
    return `&origin=${encodeURIComponent(window.location.origin)}`;
  }
  return '';
}

/**
 * Resolves external broadcast or recording URLs (YouTube Live, Vimeo, Google Drive, MP4)
 * into safe embeddable iframe or HTML5 video sources with proper origin/referrer compatibility.
 */
export function resolveExternalStreamSource(
  rawUrl?: string,
  options?: { autoplay?: boolean; muted?: boolean; preferAudio?: boolean }
): ResolvedStreamSource {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { kind: 'none', src: '', providerLabel: 'No URL provided' };
  }

  const url = normalizeExternalStreamUrl(trimmed);
  if (!url) {
    return {
      kind: 'none',
      src: '',
      providerLabel: 'Unsupported or Unsafe URL',
      warning: 'Only standard https:// or http:// media links can be embedded.',
    };
  }
  const parsed = parseHttpUrlStrict(url);
  const host = parsed?.hostname.toLowerCase() || '';
  const pathname = parsed?.pathname || '';
  const autoplayFlag = options?.autoplay === false ? 0 : 1;
  const muteParam = options?.muted ? '&mute=1' : '';
  const originParam = getSafeOriginParam();

  // 0. Direct HTML5 Audio files or uploaded audio Data/Blob URLs
  if (
    /^data:audio\//i.test(url) ||
    /\.(mp3|wav|m4a|aac|opus|flac)$/i.test(pathname) ||
    (options?.preferAudio && (/^blob:/i.test(url) || /\.(ogg|webm)$/i.test(pathname)))
  ) {
    return {
      kind: 'audio',
      src: url,
      providerLabel: /^data:audio\//i.test(url) ? 'Studio Audio Upload' : 'Direct Audio Stream',
      watchUrl: url,
    };
  }

  // 0b. Spotify episode / show / track / playlist (strict hostname check)
  const spotifyMatch =
    host === 'open.spotify.com' ? pathname.match(/^\/(episode|show|track|playlist)\/([a-zA-Z0-9]+)/i) : null;
  if (spotifyMatch && spotifyMatch[1] && spotifyMatch[2]) {
    return {
      kind: 'iframe',
      src: `https://open.spotify.com/embed/${spotifyMatch[1].toLowerCase()}/${spotifyMatch[2]}?utm_source=generator`,
      providerLabel: 'Spotify Podcast',
      isAudioEmbed: true,
      watchUrl: url,
    };
  }

  // 0c. SoundCloud audio link (strict hostname check)
  if (isExactOrSubdomain(host, 'soundcloud.com') && pathname.length > 1) {
    return {
      kind: 'iframe',
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&color=%23245BFF&auto_play=${
        autoplayFlag === 1 ? 'true' : 'false'
      }&hide_related=true&show_comments=true&show_user=true&show_reposts=false&show_teaser=true`,
      providerLabel: 'SoundCloud Audio',
      isAudioEmbed: true,
      watchUrl: url,
    };
  }

  // 0d. Apple Podcasts (strict hostname check + sanitized path)
  if (host === 'podcasts.apple.com' && /^\/[a-zA-Z0-9/_-]+$/.test(pathname)) {
    const applePath = pathname.replace(/^\/+/, '');
    return {
      kind: 'iframe',
      src: `https://embed.podcasts.apple.com/${applePath}`,
      providerLabel: 'Apple Podcasts',
      isAudioEmbed: true,
      watchUrl: url,
    };
  }

  // 1. YouTube Video / Live Broadcast / Shorts ID
  const ytId = extractYouTubeVideoId(url);
  if (ytId) {
    const isShort = isExactOrSubdomain(host, 'youtube.com') && /^\/shorts\//i.test(pathname);
    return {
      kind: 'iframe',
      src: `https://www.youtube.com/embed/${ytId}?autoplay=${autoplayFlag}${muteParam}&playsinline=1&rel=0&enablejsapi=1${originParam}`,
      providerLabel: isShort ? 'YouTube Short' : 'YouTube Live / Broadcast',
      isYouTube: true,
      isShort,
      youtubeVideoId: ytId,
      watchUrl: isShort ? `https://www.youtube.com/shorts/${ytId}` : `https://www.youtube.com/watch?v=${ytId}`,
    };
  }

  // 2. YouTube permanent channel live stream URL (youtube.com/channel/UC.../live or embed/live_stream?channel=...)
  const channelId = extractYouTubeChannelId(url);
  if (channelId) {
    return {
      kind: 'iframe',
      src: `https://www.youtube.com/embed/live_stream?channel=${channelId}&autoplay=${autoplayFlag}${muteParam}&playsinline=1&rel=0&enablejsapi=1${originParam}`,
      providerLabel: 'YouTube Channel Live',
      isYouTube: true,
      youtubeChannelId: channelId,
      watchUrl: `https://www.youtube.com/channel/${channelId}/live`,
    };
  }

  // 3. Guard against unembeddable YouTube URLs (@handle/live, Studio dashboard, root youtube.com)
  const ytValidation = validateYouTubeLiveUrl(url);
  if (ytValidation.isYouTube && !ytValidation.isEmbeddable) {
    return {
      kind: 'none',
      src: '',
      providerLabel: 'YouTube URL Needs Video ID',
      isYouTube: true,
      isUnembeddableYouTube: true,
      watchUrl: url,
      warning: ytValidation.message,
    };
  }

  // 4. Vimeo (strict hostname check)
  const vimeoMatch = isExactOrSubdomain(host, 'vimeo.com')
    ? pathname.match(/^\/(?:video\/|event\/)?(\d+)/i)
    : null;
  if (vimeoMatch && vimeoMatch[1]) {
    return {
      kind: 'iframe',
      src: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=${autoplayFlag}&playsinline=1`,
      providerLabel: 'Vimeo Stream',
      watchUrl: url,
    };
  }

  // 5. Google Drive preview (strict hostname check)
  const gdriveMatch =
    host === 'drive.google.com' ? pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/i) : null;
  if (gdriveMatch && gdriveMatch[1]) {
    return {
      kind: 'iframe',
      src: `https://drive.google.com/file/d/${gdriveMatch[1]}/preview`,
      providerLabel: options?.preferAudio ? 'Google Drive Audio' : 'Google Drive Video',
      isAudioEmbed: Boolean(options?.preferAudio),
      watchUrl: url,
    };
  }

  // 6. Direct HTML5 media files or uploaded video Data/Blob URLs
  if (
    /^data:video\//i.test(url) ||
    /^blob:/i.test(url) ||
    /\.(mp4|webm|ogg|m4v)$/i.test(pathname)
  ) {
    return {
      kind: 'video',
      src: url,
      providerLabel: /^data:video\//i.test(url) ? 'Uploaded Video Clip' : 'Direct Video Stream',
      watchUrl: url,
    };
  }

  // 7. Generic embeddable URL fallback (strictly https/http only, no embedded credentials)
  if (!parsed) {
    return {
      kind: 'none',
      src: '',
      providerLabel: 'Unsupported or Unsafe URL',
      warning: 'Only standard https:// or http:// media links can be embedded.',
    };
  }
  return {
    kind: 'iframe',
    src: url,
    providerLabel: options?.preferAudio ? 'External Audio Stream' : 'External Broadcast',
    isAudioEmbed: Boolean(options?.preferAudio),
    watchUrl: url,
  };
}

/**
 * Resolves topics belonging to a Course Unit consistently for schedulers & classroom modals.
 */
export function resolveUnitTopicsForLesson(
  lesson?: Lesson | null,
  existingMaterials: LearningMaterial[] = []
): UnitTopic[] {
  if (!lesson) return [];
  const topicMap = new Map<string, UnitTopic>();

  if (lesson.topics && Array.isArray(lesson.topics)) {
    lesson.topics.forEach((t: any, idx: number) => {
      if (!t) return;
      const title =
        typeof t === 'string' ? t.trim() : (t.title || t.name || t.topicTitle || t.topic || '').trim();
      if (!title) return;
      const id =
        typeof t === 'object' && t.id
          ? t.id
          : `topic_${idx + 1}_${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      topicMap.set(id, {
        id,
        title,
        description: typeof t === 'object' ? t.description : undefined,
        duration: typeof t === 'object' ? t.duration : '20 mins',
        content: typeof t === 'object' ? t.content : undefined,
        keyPoints: typeof t === 'object' ? t.keyPoints : undefined,
        subtopics: typeof t === 'object' && Array.isArray(t.subtopics) ? t.subtopics : undefined,
        resources: typeof t === 'object' && Array.isArray(t.resources) ? t.resources : undefined,
        learningOutcomes: typeof t === 'object' && Array.isArray(t.learningOutcomes) ? t.learningOutcomes : undefined,
        competences: typeof t === 'object' && Array.isArray(t.competences) ? t.competences : undefined,
        learningTools: typeof t === 'object' && Array.isArray(t.learningTools) ? t.learningTools : undefined,
        pedagogicalMethods:
          typeof t === 'object' && Array.isArray(t.pedagogicalMethods) ? t.pedagogicalMethods : undefined,
        assessmentCriteria:
          typeof t === 'object' && Array.isArray(t.assessmentCriteria) ? t.assessmentCriteria : undefined,
        prerequisites: typeof t === 'object' && Array.isArray(t.prerequisites) ? t.prerequisites : undefined,
        qualityWatchpoints:
          typeof t === 'object' && Array.isArray(t.qualityWatchpoints) ? t.qualityWatchpoints : undefined,
      });
    });
  }

  existingMaterials.forEach((m) => {
    if ((m.lessonId === lesson.id || m.lessonTitle === lesson.title) && m.topicTitle?.trim()) {
      const title = m.topicTitle.trim();
      const id = m.topicId || `top_${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
      if (
        !topicMap.has(id) &&
        !Array.from(topicMap.values()).some((ex) => ex.title.toLowerCase() === title.toLowerCase())
      ) {
        topicMap.set(id, {
          id,
          title,
          description: `Module topic inside ${lesson.title}`,
          duration: '20 mins',
        });
      }
    }
  });

  if (topicMap.size === 0 && lesson.keyTakeaways && lesson.keyTakeaways.length > 0) {
    lesson.keyTakeaways.forEach((takeaway, idx) => {
      const id = `top_takeaway_${idx + 1}`;
      const title = takeaway.startsWith('Topic') ? takeaway : `Topic ${idx + 1}: ${takeaway}`;
      topicMap.set(id, {
        id,
        title,
        description: takeaway,
        duration: '25 mins',
      });
    });
  }

  return Array.from(topicMap.values());
}

export function buildJitsiEmbedUrl(session: Pick<LiveLectureSession, 'id' | 'jitsiRoomName'>, displayName: string): string {
  const rawRoom = (session.jitsiRoomName || `SportechLive-${session.id}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const safeName = encodeURIComponent((displayName || 'Sportech Member').slice(0, 60));
  return `https://meet.jit.si/${rawRoom}#config.prejoinPageEnabled=false&config.startWithAudioMuted=true&userInfo.displayName=%22${safeName}%22`;
}

export function formatScheduledDateTime(isoString: string): string {
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return isoString;
    return dt.toLocaleString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

export function formatCountdownUntil(isoString: string, nowMs: number = Date.now()): string {
  const targetMs = new Date(isoString).getTime();
  if (Number.isNaN(targetMs)) return '';
  const diff = targetMs - nowMs;
  if (diff <= 0) return 'Starting anytime now';

  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  const secs = Math.floor((diff % 60000) / 1000);

  if (days > 0) return `Starts in ${days}d ${hours}h`;
  if (hours > 0) return `Starts in ${hours}h ${mins}m`;
  if (mins > 0) return `Starts in ${mins}m ${secs}s`;
  return `Starts in ${secs}s`;
}

export function toDatetimeLocalInput(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date(Date.now() + 30 * 60 * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
