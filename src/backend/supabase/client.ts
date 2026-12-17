import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase client configuration.
 *
 * Values come from Vite environment variables (see .env.example):
 *   VITE_SUPABASE_URL              Project URL      (Dashboard > Project Settings > API / Data API)
 *   VITE_SUPABASE_PUBLISHABLE_KEY  Publishable key  (Dashboard > Project Settings > API Keys)
 *                                  The legacy "anon public" key also works here.
 * Both are safe to ship to the browser: every table is protected by Row Level Security.
 * NEVER put the secret / service_role key in a VITE_ variable.
 */

type EnvRecord = Record<string, string | boolean | undefined>;

function readEnv(): EnvRecord {
  const metaEnv = (import.meta as ImportMeta & { env?: EnvRecord }).env;
  if (metaEnv) return metaEnv;
  if (typeof process !== 'undefined' && process.env) return process.env as EnvRecord;
  return {};
}

const env = readEnv();

export type BackendProvider = 'firebase' | 'supabase';

/**
 * Which backend the app talks to. Defaults to Firebase so nothing changes
 * until each service has been switched over and verified.
 */
export const BACKEND_PROVIDER: BackendProvider =
  String(env.VITE_BACKEND_PROVIDER || '').trim().toLowerCase() === 'supabase' ? 'supabase' : 'firebase';

export const SUPABASE_URL = String(env.VITE_SUPABASE_URL || '').trim();
export const SUPABASE_PUBLISHABLE_KEY = String(
  env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY || ''
).trim();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!isSupabaseConfigured) {
    const err = new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.'
    );
    (err as Error & { code?: string }).code = 'unavailable';
    throw err;
  }
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
        storageKey: 'sportech-auth',
      },
      realtime: { params: { eventsPerSecond: 10 } },
    });
  }
  return client;
}

/**
 * A second client that never stores a session. Used when an administrator
 * creates another person's account (admins, educators) so the new account's
 * session does not replace the administrator's own session; this is the
 * Supabase equivalent of the "secondary Firebase app" used today.
 */
export function createIsolatedAuthClient(): SupabaseClient {
  if (!isSupabaseConfigured) return getSupabase();
  return createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: `sportech-provisioning-${Date.now()}`,
    },
  });
}

/** Test hook: inject a client (used by integration tests). */
export function __setSupabaseClientForTests(next: SupabaseClient | null): void {
  client = next;
}
