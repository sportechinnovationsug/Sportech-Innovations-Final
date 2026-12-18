import { auth } from '../backend/compat/instances';
import { safeStorageGet, safeStorageSet } from '../utils/safeHelpers';
import { extractYouTubeChannelId, normalizeYouTubeMonitorUrl } from '../utils/streamEmbed';
import type { YouTubeLiveProbeResult } from '../utils/youtubeLiveProbe';

export type { YouTubeLiveProbeResult };

const SAVED_YT_CHANNEL_STORAGE_KEY = 'sportech_yt_studio_channel_url';
const WORKER_FALLBACK_ORIGIN = 'https://sportech-innovations-final.sportechinnovationsug.workers.dev';

const sessionProbeState = new Map<string, YouTubeLiveProbeResult>();
const listeners = new Set<() => void>();

export function emitYouTubeProbeUpdate(sessionId: string, result: YouTubeLiveProbeResult): void {
  sessionProbeState.set(sessionId, result);
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {}
  });
}

export function getLatestSessionProbe(sessionId: string): YouTubeLiveProbeResult | undefined {
  return sessionProbeState.get(sessionId);
}

export function subscribeYouTubeProbeUpdates(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function triggerImmediateYouTubeLiveCheck(sessionId?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('sportech_yt_check_now', { detail: { sessionId } }));
}

export function getSavedYouTubeChannelUrl(): string {
  return safeStorageGet(SAVED_YT_CHANNEL_STORAGE_KEY) || '';
}

export function saveDefaultYouTubeChannelUrl(rawUrl: string): string {
  const normalized = normalizeYouTubeMonitorUrl(rawUrl);
  const toStore = normalized || rawUrl.trim();
  if (toStore) {
    safeStorageSet(SAVED_YT_CHANNEL_STORAGE_KEY, toStore);
  }
  return toStore;
}

/**
 * Returns the best YouTube Studio Control Room URL so Admin clicks out straight into live setup.
 */
export function resolveYouTubeStudioLiveUrl(channelOrUrl?: string): string {
  const raw = (channelOrUrl || '').trim();
  if (raw) {
    const channelMatch =
      raw.match(/\/channel\/(UC[a-zA-Z0-9_-]{16,32})/i)?.[1] ||
      extractYouTubeChannelId(raw) ||
      (/^UC[a-zA-Z0-9_-]{16,32}$/i.test(raw) ? raw : null);
    if (channelMatch) {
      return `https://studio.youtube.com/channel/${channelMatch}/livestreaming`;
    }
  }
  return 'https://studio.youtube.com';
}

export async function checkYouTubeLiveStatus(targetUrl: string): Promise<YouTubeLiveProbeResult> {
  const checkedAt = new Date().toISOString();
  const normalized = normalizeYouTubeMonitorUrl(targetUrl) || targetUrl.trim();
  if (!normalized) {
    return {
      ok: false,
      checkedAt,
      inputUrl: targetUrl,
      status: 'error',
      isLiveNow: false,
      isUpcoming: false,
      error: 'No YouTube Channel or Live URL configured for this session.',
    };
  }

  const idToken = await auth?.currentUser?.getIdToken().catch(() => null);
  const query = `?url=${encodeURIComponent(normalized)}`;
  const endpoints = [`/api/youtube-live-status${query}`];
  if (typeof window !== 'undefined' && window.location.origin !== WORKER_FALLBACK_ORIGIN) {
    endpoints.push(`${WORKER_FALLBACK_ORIGIN}/api/youtube-live-status${query}`);
  }

  let lastError = 'Unable to reach live status probe.';
  for (const endpoint of endpoints) {
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'X-Sportech-Request': '1',
      };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch(endpoint, {
        method: 'GET',
        headers,
        cache: 'no-store',
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        lastError = `Unexpected probe response (${res.status})`;
        continue;
      }
      const data = (await res.json()) as YouTubeLiveProbeResult;
      if (data && typeof data === 'object' && 'isLiveNow' in data) {
        return data;
      }
    } catch (err: any) {
      lastError = err?.message || lastError;
    }
  }

  return {
    ok: false,
    checkedAt,
    inputUrl: targetUrl,
    normalizedMonitorUrl: normalized,
    status: 'error',
    isLiveNow: false,
    isUpcoming: false,
    error: lastError,
  };
}
