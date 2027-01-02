/** The Worker passes the counters on. It adds nothing about the visitor. */
interface UseEnv { SUPABASE_URL?: string; SUPABASE_SECRET_KEY?: string }
const KINDS = ['visit', 'page', 'search', 'none', 'nothing', 'step', 'device'];

/** Only the three known fields, and at most 30 counters. The database checks each one again. */
export function readCounters(data: unknown): { k: string; n: string; c: number }[] {
  const items = (data as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return [];
  return items.slice(0, 30).flatMap((x: { k?: unknown; n?: unknown; c?: unknown } | null) =>
    x && typeof x.k === 'string' && KINDS.includes(x.k) && typeof x.n === 'string' && x.n.length <= 120 ? [{ k: x.k, n: x.n, c: Number.isInteger(x.c) ? Math.max(1, Math.min(20, x.c as number)) : 1 }] : []);
}

export async function saveCounters(env: UseEnv, data: unknown, fetcher: typeof fetch = fetch): Promise<void> {
  const key = env.SUPABASE_SECRET_KEY?.trim();
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const items = readCounters(data);
  if (!key || !url || !items.length) return;
  try {
    const res = await fetcher(`${url}/rest/v1/rpc/use_count_add`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p: items }), signal: AbortSignal.timeout(4000) });
    if (!res.ok) console.error(JSON.stringify({ event: 'SPORTECH_USE_COUNT', status: res.status }));
  } catch {
    console.error(JSON.stringify({ event: 'SPORTECH_USE_COUNT', status: 'no answer' }));
  }
}
