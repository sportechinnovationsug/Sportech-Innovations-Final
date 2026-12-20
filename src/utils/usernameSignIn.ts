/**
 * Educator username sign-in on the server (task 9.3).
 *
 * The educator types a username and password. The server looks up the
 * account's email privately (with the Supabase secret key), signs in with
 * Supabase, and returns only the session. The email never reaches the
 * browser, and a wrong username and a wrong password get the same answer.
 */

export interface UsernameSignInConfig {
  supabaseUrl: string;
  publishableKey: string;
  secretKey: string;
}

export interface UsernameSignInSession {
  access_token: string;
  refresh_token: string;
  expires_in?: number;
  token_type?: string;
}

export type UsernameSignInResult =
  | { ok: true; session: UsernameSignInSession; displayName: string | null }
  | { ok: false; status: number; error: string };

export const USERNAME_SIGN_IN_FAILED = 'Username or password is incorrect.';

const USERNAME_PATTERN = /^[a-z0-9_.-]{3,40}$/;

export function resolveUsernameSignInConfig(env: Record<string, string | undefined>): UsernameSignInConfig | null {
  const supabaseUrl = (env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const publishableKey = (env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  const secretKey = (env.SUPABASE_SECRET_KEY || '').trim();
  if (!supabaseUrl || !publishableKey || !secretKey) return null;
  return { supabaseUrl, publishableKey, secretKey };
}

export function normalizeSignInUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  return USERNAME_PATTERN.test(clean) ? clean : null;
}

export async function signInWithUsername(
  cfg: UsernameSignInConfig,
  input: { username: unknown; password: unknown },
  fetchImpl: typeof fetch = fetch
): Promise<UsernameSignInResult> {
  const failed: UsernameSignInResult = { ok: false, status: 401, error: USERNAME_SIGN_IN_FAILED };
  const username = normalizeSignInUsername(input.username);
  const password = typeof input.password === 'string' ? input.password : '';
  if (!username || !password || password.length > 200) return failed;

  const lookup = await fetchImpl(
    `${cfg.supabaseUrl}/rest/v1/educator_usernames?select=email,display_name,status&username=eq.${encodeURIComponent(username)}&limit=1`,
    { headers: { apikey: cfg.secretKey, Authorization: `Bearer ${cfg.secretKey}` } }
  );
  if (!lookup.ok) return { ok: false, status: 502, error: 'Sign-in is not available right now.' };
  const rows = (await lookup.json().catch(() => [])) as Array<{ email?: string; display_name?: string; status?: string }>;
  const row = Array.isArray(rows) ? rows[0] : undefined;
  if (!row?.email || row.status === 'deleted') return failed;

  const token = await fetchImpl(`${cfg.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: cfg.publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: row.email, password }),
  });
  if (token.status === 400 || token.status === 401) return failed;
  if (!token.ok) {
    return token.status === 429
      ? { ok: false, status: 429, error: 'Too many sign-in attempts. Please wait briefly.' }
      : { ok: false, status: 502, error: 'Sign-in is not available right now.' };
  }
  const data = (await token.json().catch(() => null)) as UsernameSignInSession | null;
  if (!data?.access_token || !data?.refresh_token) return { ok: false, status: 502, error: 'Sign-in is not available right now.' };
  return {
    ok: true,
    session: {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_in: data.expires_in,
      token_type: data.token_type,
    },
    displayName: row.display_name || null,
  };
}
