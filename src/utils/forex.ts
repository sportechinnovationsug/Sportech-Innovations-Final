import { useCallback, useEffect, useState } from 'react';
import { Course } from '../types';

export interface ForexRateData {
  ugxPerUsd: number;
  source: 'live' | 'cached' | 'reference';
  provider: string;
  updatedAt: string;
  fetchedAtMs: number;
}

export interface ResolvedCoursePricing {
  isFree: boolean;
  priceUgx: number;
  priceUsd: number;
  ugxPerUsd: number;
  ugxFormatted: string;
  usdFormatted: string;
}

export const DEFAULT_UGX_PER_USD = 3680;
const FOREX_CACHE_KEY = 'sportech_forex_usd_ugx_cache_v1';
const FOREX_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const FOREX_EVENT_NAME = 'sportech:forex-rate-updated';

let inMemoryRate: ForexRateData | null = null;
let pendingFetchPromise: Promise<ForexRateData> | null = null;

const MIN_VALID_UGX_PER_USD = 500;
const MAX_VALID_UGX_PER_USD = 50_000;

function isSaneUgxRate(rate: number): boolean {
  return Number.isFinite(rate) && rate > MIN_VALID_UGX_PER_USD && rate < MAX_VALID_UGX_PER_USD;
}

function isJsonResponse(res: Response): boolean {
  const ct = (res.headers?.get('content-type') || '').toLowerCase();
  return !ct || ct.includes('application/json') || ct.includes('+json') || ct.includes('text/plain');
}

function readCachedRate(): ForexRateData | null {
  if (inMemoryRate && isSaneUgxRate(inMemoryRate.ugxPerUsd)) return inMemoryRate;
  try {
    const raw = localStorage.getItem(FOREX_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ForexRateData;
    if (
      parsed &&
      typeof parsed.ugxPerUsd === 'number' &&
      isSaneUgxRate(parsed.ugxPerUsd)
    ) {
      inMemoryRate = parsed;
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedRate(data: ForexRateData): void {
  inMemoryRate = data;
  try {
    localStorage.setItem(FOREX_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ForexRateData>(FOREX_EVENT_NAME, { detail: data }));
  }
}

export function getInitialForexRate(): ForexRateData {
  const cached = readCachedRate();
  if (cached) {
    return {
      ...cached,
      source: Date.now() - cached.fetchedAtMs < FOREX_CACHE_TTL_MS ? cached.source : 'cached',
    };
  }
  return {
    ugxPerUsd: DEFAULT_UGX_PER_USD,
    source: 'reference',
    provider: 'Reference Rate',
    updatedAt: new Date().toISOString(),
    fetchedAtMs: 0,
  };
}

async function fetchWithTimeout(url: string, timeoutMs = 6000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchLiveUsdToUgxRate(forceRefresh = false): Promise<ForexRateData> {
  const cached = readCachedRate();
  if (!forceRefresh && cached && Date.now() - cached.fetchedAtMs < FOREX_CACHE_TTL_MS) {
    return cached;
  }

  if (pendingFetchPromise && !forceRefresh) {
    return pendingFetchPromise;
  }

  pendingFetchPromise = (async () => {
    // 1. Primary: Open Exchange Rates (open.er-api.com) - CORS enabled, no API key required
    try {
      const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD');
      if (res.ok && isJsonResponse(res)) {
        const json = await res.json();
        const rate = Number(json?.rates?.UGX);
        if (json?.result === 'success' && isSaneUgxRate(rate)) {
          const data: ForexRateData = {
            ugxPerUsd: Number(rate.toFixed(2)),
            source: 'live',
            provider: 'Open Exchange Rates (FOREX)',
            updatedAt: json?.time_last_update_utc || new Date().toISOString(),
            fetchedAtMs: Date.now(),
          };
          writeCachedRate(data);
          return data;
        }
      }
    } catch {
      // Try secondary provider
    }

    // 2. Secondary: Fawaz Ahmed Currency API (CDN) - CORS enabled, supports UGX
    try {
      const res = await fetchWithTimeout(
        'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json'
      );
      if (res.ok && isJsonResponse(res)) {
        const json = await res.json();
        const rate = Number(json?.usd?.ugx);
        if (isSaneUgxRate(rate)) {
          const data: ForexRateData = {
            ugxPerUsd: Number(rate.toFixed(2)),
            source: 'live',
            provider: 'Global Currency API (FOREX)',
            updatedAt: json?.date ? new Date(json.date).toISOString() : new Date().toISOString(),
            fetchedAtMs: Date.now(),
          };
          writeCachedRate(data);
          return data;
        }
      }
    } catch {
      // Try tertiary mirror
    }

    // 3. Tertiary mirror
    try {
      const res = await fetchWithTimeout(
        'https://latest.currency-api.pages.dev/v1/currencies/usd.json'
      );
      if (res.ok && isJsonResponse(res)) {
        const json = await res.json();
        const rate = Number(json?.usd?.ugx);
        if (isSaneUgxRate(rate)) {
          const data: ForexRateData = {
            ugxPerUsd: Number(rate.toFixed(2)),
            source: 'live',
            provider: 'Currency Feed Mirror (FOREX)',
            updatedAt: json?.date ? new Date(json.date).toISOString() : new Date().toISOString(),
            fetchedAtMs: Date.now(),
          };
          writeCachedRate(data);
          return data;
        }
      }
    } catch {
      // Fall back cleanly
    }

    if (cached) {
      return { ...cached, source: 'cached' };
    }
    return getInitialForexRate();
  })();

  try {
    return await pendingFetchPromise;
  } finally {
    pendingFetchPromise = null;
  }
}

export function convertUgxToUsd(priceUgx: number, ugxPerUsd: number = DEFAULT_UGX_PER_USD): number {
  if (!Number.isFinite(priceUgx) || priceUgx <= 0) return 0;
  const rate = Number.isFinite(ugxPerUsd) && ugxPerUsd > 0 ? ugxPerUsd : DEFAULT_UGX_PER_USD;
  return Number((priceUgx / rate).toFixed(2));
}

export function convertUsdToUgx(priceUsd: number, ugxPerUsd: number = DEFAULT_UGX_PER_USD): number {
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return 0;
  const rate = Number.isFinite(ugxPerUsd) && ugxPerUsd > 0 ? ugxPerUsd : DEFAULT_UGX_PER_USD;
  return Math.round(priceUsd * rate);
}

export function formatUgx(amount: number): string {
  const safe = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 0;
  return `UGX ${safe.toLocaleString()}`;
}

export function formatUsd(amount: number): string {
  const safe = Number.isFinite(amount) && amount > 0 ? amount : 0;
  return `$${safe.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function resolveCoursePricing(
  course: Pick<Course, 'isFree' | 'priceUgx' | 'priceUsd'> | { isFree?: boolean; priceUgx?: number; priceUsd?: number },
  ugxPerUsd: number = DEFAULT_UGX_PER_USD
): ResolvedCoursePricing {
  const rate = Number.isFinite(ugxPerUsd) && ugxPerUsd > 0 ? ugxPerUsd : DEFAULT_UGX_PER_USD;
  const rawUgx = typeof course.priceUgx === 'number' && Number.isFinite(course.priceUgx) ? Math.max(0, Math.round(course.priceUgx)) : 0;
  const isFree = Boolean(course.isFree) || rawUgx === 0;

  if (isFree) {
    return {
      isFree: true,
      priceUgx: 0,
      priceUsd: 0,
      ugxPerUsd: rate,
      ugxFormatted: 'UGX 0',
      usdFormatted: '$0.00',
    };
  }

  const priceUsd = convertUgxToUsd(rawUgx, rate);
  return {
    isFree: false,
    priceUgx: rawUgx,
    priceUsd,
    ugxPerUsd: rate,
    ugxFormatted: formatUgx(rawUgx),
    usdFormatted: formatUsd(priceUsd),
  };
}

export function useForexRate(): {
  rateData: ForexRateData;
  loading: boolean;
  refreshRate: () => Promise<ForexRateData>;
} {
  const [rateData, setRateData] = useState<ForexRateData>(() => getInitialForexRate());
  const [loading, setLoading] = useState(false);

  const refreshRate = useCallback(async () => {
    setLoading(true);
    try {
      const fresh = await fetchLiveUsdToUgxRate(true);
      setRateData(fresh);
      return fresh;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchLiveUsdToUgxRate(false).then((data) => {
      if (active) setRateData(data);
    });

    const handleUpdate = (ev: Event) => {
      const custom = ev as CustomEvent<ForexRateData>;
      if (active && custom.detail) {
        setRateData(custom.detail);
      }
    };

    window.addEventListener(FOREX_EVENT_NAME, handleUpdate);
    return () => {
      active = false;
      window.removeEventListener(FOREX_EVENT_NAME, handleUpdate);
    };
  }, []);

  return { rateData, loading, refreshRate };
}
