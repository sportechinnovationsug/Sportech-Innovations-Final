/**
 * Health of the live site for the alerts (task 10.6a), used by GET /api/status.
 * Returns only yes/no answers and a capped number: never error texts, people or settings.
 */
export interface SiteStatus {
  ok: boolean;
  database: boolean;
  signIn: boolean;
  /** Page crashes and app errors in the last 2 hours (capped); null when it cannot be read. */
  recentErrors: number | null;
}

export const ERROR_WINDOW_MINUTES = 120;
const MAX_COUNT = 50;
const TIMEOUT_MS = 8000;

export async function readSiteStatus(
  env: { SUPABASE_URL?: string; SUPABASE_PUBLISHABLE_KEY?: string; SUPABASE_SECRET_KEY?: string },
  fetcher: typeof fetch = fetch,
  now = Date.now()
): Promise<SiteStatus> {
  const base = (env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const publicKey = (env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  const secretKey = (env.SUPABASE_SECRET_KEY || '').trim();
  const get = async (path: string, key: string): Promise<Response | null> => {
    if (!base || !key) return null;
    try {
      const res = await fetcher(`${base}${path}`, {
        headers: { apikey: key, Accept: 'application/json', ...(key === secretKey ? { Authorization: `Bearer ${key}` } : {}) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return res.ok ? res : null;
    } catch {
      return null;
    }
  };
  const readErrors = async (): Promise<number | null> => {
    const from = new Date(now - ERROR_WINDOW_MINUTES * 60_000).toISOString();
    // created_at comes from the visitor's device, so a clock set in the future is left out.
    const to = new Date(now + 5 * 60_000).toISOString();
    // "Internet Connection Issue" is the visitor's own connection, not a fault of the site.
    const res = await get(
      `/rest/v1/error_reports?select=id&severity=eq.error&title=neq.${encodeURIComponent('Internet Connection Issue')}` +
        `&created_at=gte.${encodeURIComponent(from)}&created_at=lte.${encodeURIComponent(to)}&limit=${MAX_COUNT}`,
      secretKey
    );
    if (!res) return null;
    const rows = (await res.json().catch(() => null)) as unknown;
    return Array.isArray(rows) ? rows.length : null;
  };
  // The database check is what a visitor does: read a public list with the public key.
  const [database, signIn, recentErrors] = await Promise.all([
    get('/rest/v1/courses?select=id&limit=1', publicKey).then(Boolean),
    get('/auth/v1/health', publicKey).then(Boolean),
    readErrors(),
  ]);
  return { ok: database && signIn, database, signIn, recentErrors };
}
