import { validateSafeOutboundHttpsUrl } from './backendSecurity.ts';

export interface YouTubeLiveProbeResult {
  ok: boolean;
  checkedAt: string;
  inputUrl: string;
  normalizedMonitorUrl?: string;
  status: 'live' | 'upcoming' | 'offline' | 'error';
  isLiveNow: boolean;
  isUpcoming: boolean;
  videoId?: string;
  channelId?: string;
  liveWatchUrl?: string;
  title?: string;
  embeddable?: boolean;
  error?: string;
}

export function isAllowedYouTubeHost(hostname: string): boolean {
  const host = (hostname || '').toLowerCase();
  return (
    host === 'youtube.com' ||
    host === 'www.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'studio.youtube.com' ||
    host === 'youtube-nocookie.com' ||
    host === 'www.youtube-nocookie.com' ||
    host === 'youtu.be'
  );
}

/**
 * Normalizes a YouTube handle, channel link, studio channel link, or video/live link
 * into a public YouTube HTTPS URL safe for server-side live status probing.
 */
export function buildServerMonitorUrl(rawInput: string): string | null {
  let trimmed = (rawInput || '').trim().replace(/^["'<]+|["'>]+$/g, '').trim();
  if (!trimmed || trimmed.length > 512) return null;

  if (/^@[a-zA-Z0-9_.-]{2,80}$/.test(trimmed)) {
    return `https://www.youtube.com/${trimmed}/live`;
  }
  if (/^UC[a-zA-Z0-9_-]{18,30}$/.test(trimmed)) {
    return `https://www.youtube.com/channel/${trimmed}/live`;
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return `https://www.youtube.com/watch?v=${trimmed}`;
  }

  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    trimmed = `https://${trimmed}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (!validateSafeOutboundHttpsUrl(trimmed, isAllowedYouTubeHost)) {
    return null;
  }

  // Extract direct videoId if present
  const directVideoMatch = trimmed.match(
    /(?:(?:www\.|m\.|music\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/|shorts\/|v\/)|(?:www\.)?youtube-nocookie\.com\/embed\/|studio\.youtube\.com\/video\/|youtu\.be\/)([a-zA-Z0-9_-]{11})(?=[/?#&]|$)/i
  );
  if (directVideoMatch?.[1]) {
    return `https://www.youtube.com/watch?v=${directVideoMatch[1]}`;
  }

  // studio.youtube.com/channel/UC... or youtube.com/channel/UC...
  const channelMatch = trimmed.match(/(?:studio\.|www\.|m\.)?youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{16,32})/i);
  if (channelMatch?.[1]) {
    return `https://www.youtube.com/channel/${channelMatch[1]}/live`;
  }

  // youtube.com/@handle
  const handleMatch = trimmed.match(/youtube\.com\/(@[a-zA-Z0-9_.-]{2,80})/i);
  if (handleMatch?.[1]) {
    return `https://www.youtube.com/${handleMatch[1]}/live`;
  }

  // youtube.com/c/Name or /user/Name
  const customMatch = trimmed.match(/youtube\.com\/((?:c|user)\/[a-zA-Z0-9_.-]+)/i);
  if (customMatch?.[1]) {
    return `https://www.youtube.com/${customMatch[1]}/live`;
  }

  return null;
}

function extractBalancedJson(source: string, marker: string): any | null {
  const markerIdx = source.indexOf(marker);
  if (markerIdx === -1) return null;

  const startIdx = source.indexOf('{', markerIdx + marker.length);
  if (startIdx === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  const maxScan = Math.min(source.length, startIdx + 2_500_000);

  for (let i = startIdx; i < maxScan; i++) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        const jsonSlice = source.slice(startIdx, i + 1);
        try {
          return JSON.parse(jsonSlice);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function decodeBasicEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function extractPrimaryVideoInfo(initialData: any): any | null {
  const contents = initialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents;
  if (!Array.isArray(contents)) return null;
  for (const item of contents) {
    if (item && typeof item === 'object' && item.videoPrimaryInfoRenderer) {
      return item.videoPrimaryInfoRenderer;
    }
  }
  return null;
}

function extractOwnerChannelId(initialData: any): string | undefined {
  const contents = initialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents;
  if (!Array.isArray(contents)) return undefined;
  for (const item of contents) {
    const browseId =
      item?.videoSecondaryInfoRenderer?.owner?.videoOwnerRenderer?.navigationEndpoint?.browseEndpoint?.browseId;
    if (typeof browseId === 'string' && /^UC[a-zA-Z0-9_-]{16,32}$/.test(browseId)) {
      return browseId;
    }
  }
  return undefined;
}

export async function probeYouTubeLiveStatus(
  rawInput: string,
  options: { fetcher?: typeof fetch; maxRedirects?: number } = {}
): Promise<YouTubeLiveProbeResult> {
  const checkedAt = new Date().toISOString();
  const safeInputUrl = String(rawInput || '').slice(0, 512);
  const monitorUrl = buildServerMonitorUrl(safeInputUrl);

  if (!monitorUrl) {
    return {
      ok: false,
      checkedAt,
      inputUrl: safeInputUrl,
      status: 'error',
      isLiveNow: false,
      isUpcoming: false,
      error: 'Provide a valid HTTPS YouTube Channel URL (@handle, channel/UC...) or YouTube Live URL.',
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8500);
  const fetcher = options.fetcher || fetch;
  const maxRedirects = options.maxRedirects ?? 3;

  try {
    let currentUrl = monitorUrl;
    let response: Response | null = null;

    for (let hop = 0; hop <= maxRedirects; hop++) {
      const validatedTarget = validateSafeOutboundHttpsUrl(currentUrl, isAllowedYouTubeHost);
      if (!validatedTarget) {
        return {
          ok: false,
          checkedAt,
          inputUrl: safeInputUrl,
          normalizedMonitorUrl: monitorUrl,
          status: 'error',
          isLiveNow: false,
          isUpcoming: false,
          error: 'Blocked unsafe outbound target outside allowed public YouTube hosts.',
        };
      }

      response = await fetcher(validatedTarget.toString(), {
        method: 'GET',
        redirect: 'manual',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'en-US,en;q=0.9',
          Accept: 'text/html,application/xhtml+xml',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const locationHeader = response.headers.get('location') || '';
        if (!locationHeader) {
          return {
            ok: false,
            checkedAt,
            inputUrl: safeInputUrl,
            normalizedMonitorUrl: monitorUrl,
            status: 'error',
            isLiveNow: false,
            isUpcoming: false,
            error: 'Invalid redirect returned by upstream server.',
          };
        }
        let resolvedRedirect: URL;
        try {
          resolvedRedirect = new URL(locationHeader, validatedTarget);
        } catch {
          return {
            ok: false,
            checkedAt,
            inputUrl: safeInputUrl,
            normalizedMonitorUrl: monitorUrl,
            status: 'error',
            isLiveNow: false,
            isUpcoming: false,
            error: 'Invalid redirect target returned by upstream server.',
          };
        }
        if (!validateSafeOutboundHttpsUrl(resolvedRedirect.toString(), isAllowedYouTubeHost)) {
          return {
            ok: false,
            checkedAt,
            inputUrl: safeInputUrl,
            normalizedMonitorUrl: monitorUrl,
            status: 'error',
            isLiveNow: false,
            isUpcoming: false,
            error: 'Blocked unexpected redirect outside allowed public YouTube hosts.',
          };
        }
        if (hop === maxRedirects) {
          return {
            ok: false,
            checkedAt,
            inputUrl: safeInputUrl,
            normalizedMonitorUrl: monitorUrl,
            status: 'error',
            isLiveNow: false,
            isUpcoming: false,
            error: 'Too many redirects while checking YouTube live status.',
          };
        }
        currentUrl = resolvedRedirect.toString();
        continue;
      }

      break;
    }

    if (!response) {
      return {
        ok: false,
        checkedAt,
        inputUrl: safeInputUrl,
        normalizedMonitorUrl: monitorUrl,
        status: 'error',
        isLiveNow: false,
        isUpcoming: false,
        error: 'Unable to probe YouTube live status.',
      };
    }

    if (response.url) {
      if (!validateSafeOutboundHttpsUrl(response.url, isAllowedYouTubeHost)) {
        return {
          ok: false,
          checkedAt,
          inputUrl: safeInputUrl,
          normalizedMonitorUrl: monitorUrl,
          status: 'error',
          isLiveNow: false,
          isUpcoming: false,
          error: 'Blocked unexpected redirect outside allowed public YouTube hosts.',
        };
      }
    }

    if (!response.ok) {
      return {
        ok: false,
        checkedAt,
        inputUrl: safeInputUrl,
        normalizedMonitorUrl: monitorUrl,
        status: 'error',
        isLiveNow: false,
        isUpcoming: false,
        error: `YouTube returned HTTP ${response.status} while checking live status.`,
      };
    }

    const rawHtml = await response.text();
    const html = rawHtml.length > 3_000_000 ? rawHtml.slice(0, 3_000_000) : rawHtml;
    const playerResponse =
      extractBalancedJson(html, 'var ytInitialPlayerResponse =') ||
      extractBalancedJson(html, 'window["ytInitialPlayerResponse"] =') ||
      extractBalancedJson(html, '"ytInitialPlayerResponse":');

    const initialData =
      extractBalancedJson(html, 'var ytInitialData =') ||
      extractBalancedJson(html, 'window["ytInitialData"] =') ||
      extractBalancedJson(html, '"ytInitialData":');

    const canonicalMatch = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i);
    const canonicalUrl = canonicalMatch?.[1] && canonicalMatch[1] !== 'undefined' ? canonicalMatch[1] : response.url || '';
    const canonicalVideoMatch = canonicalUrl.match(/(?:v=|\/live\/)([a-zA-Z0-9_-]{11})/i);

    const currentVideoObj =
      initialData?.currentVideoEndpoint || extractBalancedJson(html, '"currentVideoEndpoint":');
    const currentVideoUrl: string =
      currentVideoObj?.commandMetadata?.webCommandMetadata?.url ||
      html.match(/"currentVideoEndpoint":\{[^}]*"url":"(\/watch\?v=[a-zA-Z0-9_-]{11})"/)?.[1] ||
      '';
    const currentVideoMatch = currentVideoUrl.match(/(?:v=|\/live\/)([a-zA-Z0-9_-]{11})/i);

    const primaryInfo = extractPrimaryVideoInfo(initialData) || extractBalancedJson(html, '"videoPrimaryInfoRenderer":');
    const viewCountRenderer = primaryInfo?.viewCount?.videoViewCountRenderer;
    const viewCountRunsText = Array.isArray(viewCountRenderer?.viewCount?.runs)
      ? viewCountRenderer.viewCount.runs.map((r: any) => r?.text || '').join('')
      : '';

    const videoDetails = playerResponse?.videoDetails || {};
    const playabilityStatus = playerResponse?.playabilityStatus || {};
    const liveBroadcastDetails =
      playerResponse?.microformat?.playerMicroformatRenderer?.liveBroadcastDetails || {};

    const resolvedVideoId: string | undefined =
      (typeof videoDetails.videoId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(videoDetails.videoId)
        ? videoDetails.videoId
        : undefined) ||
      currentVideoMatch?.[1] ||
      canonicalVideoMatch?.[1] ||
      undefined;

    const channelIdMatch =
      (typeof videoDetails.channelId === 'string' && /^UC[a-zA-Z0-9_-]{16,32}$/.test(videoDetails.channelId)
        ? videoDetails.channelId
        : undefined) ||
      extractOwnerChannelId(initialData) ||
      html.match(/<meta\s+itemprop=["']channelId["']\s+content=["'](UC[a-zA-Z0-9_-]{16,32})["']/i)?.[1] ||
      html.match(/"externalId":"(UC[a-zA-Z0-9_-]{16,32})"/)?.[1] ||
      html.match(/"channelId":"(UC[a-zA-Z0-9_-]{16,32})"/)?.[1] ||
      monitorUrl.match(/\/channel\/(UC[a-zA-Z0-9_-]{16,32})\//i)?.[1] ||
      undefined;

    const primaryTitleText = Array.isArray(primaryInfo?.title?.runs)
      ? primaryInfo.title.runs.map((r: any) => r?.text || '').join('').trim()
      : undefined;
    const ogTitleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
    const rawTitle =
      (typeof videoDetails.title === 'string' && videoDetails.title.trim()) ||
      primaryTitleText ||
      (ogTitleMatch?.[1] ? decodeBasicEntities(ogTitleMatch[1]) : undefined);

    const hasWaitingViewText = /\bwaiting\b/i.test(viewCountRunsText);
    const isUpcoming =
      Boolean(videoDetails.isUpcoming) ||
      playabilityStatus.status === 'LIVE_STREAM_OFFLINE' ||
      Boolean(primaryInfo?.dateText?.simpleText && /scheduled|premieres/i.test(primaryInfo.dateText.simpleText)) ||
      hasWaitingViewText ||
      (liveBroadcastDetails.isLiveNow === false &&
        Boolean(liveBroadcastDetails.startTimestamp) &&
        !liveBroadcastDetails.endTimestamp);

    const hasEndedTimestamp = Boolean(liveBroadcastDetails.endTimestamp);
    const hasInitialDataLiveSignal = Boolean(
      viewCountRenderer?.isLive === true &&
        resolvedVideoId &&
        !hasWaitingViewText &&
        !isUpcoming &&
        !hasEndedTimestamp
    );

    const playerLiveOk =
      Boolean(resolvedVideoId) &&
      playabilityStatus.status !== 'LIVE_STREAM_OFFLINE' &&
      !isUpcoming &&
      !hasEndedTimestamp &&
      (liveBroadcastDetails.isLiveNow === true ||
        videoDetails.isLive === true ||
        hasInitialDataLiveSignal ||
        (html.includes('"isLiveNow":true') && html.includes(`"videoId":"${resolvedVideoId}"`)));

    const embeddable =
      playabilityStatus.playableInEmbed === undefined ? true : Boolean(playabilityStatus.playableInEmbed);

    if (playerLiveOk && resolvedVideoId) {
      return {
        ok: true,
        checkedAt,
        inputUrl: safeInputUrl,
        normalizedMonitorUrl: monitorUrl,
        status: 'live',
        isLiveNow: true,
        isUpcoming: false,
        videoId: resolvedVideoId,
        channelId: channelIdMatch,
        liveWatchUrl: `https://youtube.com/live/${resolvedVideoId}`,
        title: rawTitle,
        embeddable,
      };
    }

    if (isUpcoming && resolvedVideoId) {
      return {
        ok: true,
        checkedAt,
        inputUrl: safeInputUrl,
        normalizedMonitorUrl: monitorUrl,
        status: 'upcoming',
        isLiveNow: false,
        isUpcoming: true,
        videoId: resolvedVideoId,
        channelId: channelIdMatch,
        liveWatchUrl: `https://youtube.com/live/${resolvedVideoId}`,
        title: rawTitle,
        embeddable,
      };
    }

    return {
      ok: true,
      checkedAt,
      inputUrl: safeInputUrl,
      normalizedMonitorUrl: monitorUrl,
      status: 'offline',
      isLiveNow: false,
      isUpcoming: false,
      videoId: resolvedVideoId,
      channelId: channelIdMatch,
      liveWatchUrl: resolvedVideoId ? `https://youtube.com/live/${resolvedVideoId}` : undefined,
      title: rawTitle,
      embeddable,
    };
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return {
      ok: false,
      checkedAt,
      inputUrl: safeInputUrl,
      normalizedMonitorUrl: monitorUrl,
      status: 'error',
      isLiveNow: false,
      isUpcoming: false,
      error: isAbort
        ? 'Timed out while checking YouTube live status.'
        : 'Unable to reach YouTube to check live status.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
