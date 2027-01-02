/** Tells the Monitoring Centre about wrong passwords, and about staff who sign in from a new country. Worker only. */
interface SecurityEnv { SUPABASE_URL?: string; SUPABASE_SECRET_KEY?: string }
interface SignInCheck { action: string; outcome: string; identifierHash: string; reason?: string; verifiedUid: string | null; country?: unknown }
export interface SecurityCall { p_kind: string; p_ident?: string; p_person?: string; p_country: string | null }

export function securityCalls(a: SignInCheck): SecurityCall[] {
  const p_country = typeof a.country === 'string' && /^[A-Z0-9]{2}$/.test(a.country) ? a.country : null;
  const calls: SecurityCall[] = [];
  if (a.outcome === 'failure' && a.action === 'signin') calls.push({ p_kind: 'wrong_password', p_ident: a.identifierHash, p_country });
  if (a.outcome === 'failure' && a.action === 'mfa') calls.push({ p_kind: 'wrong_code', p_ident: a.identifierHash, p_country });
  if (a.outcome === 'failure' && a.reason === 'credential_stuffing_rate_limit') calls.push({ p_kind: 'many_accounts', p_country });
  if (a.outcome === 'success' && a.verifiedUid && (a.action === 'signin' || a.action === 'mfa')) calls.push({ p_kind: 'staff_sign_in', p_person: a.verifiedUid, p_country });
  return calls;
}

export async function noteSecurity(env: SecurityEnv, check: SignInCheck, fetcher: typeof fetch = fetch): Promise<void> {
  const key = env.SUPABASE_SECRET_KEY?.trim();
  const url = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  if (!key || !url) return;
  await Promise.all(securityCalls(check).map(async (body) => {
    try {
      const res = await fetcher(`${url}/rest/v1/rpc/security_event_add`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(2500) });
      if (!res.ok) console.error(JSON.stringify({ event: 'SPORTECH_SECURITY_NOTE', status: res.status }));
    } catch {
      console.error(JSON.stringify({ event: 'SPORTECH_SECURITY_NOTE', status: 'no answer' }));
    }
  }));
}
