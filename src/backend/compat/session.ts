/**
 * Who is signed in right now (Supabase backend only).
 * Kept in its own module so the data layer can read it without importing
 * the whole auth layer.
 */
let authUserId: string | null = null;
let appUid: string | null = null;

/** Called by the auth layer whenever the effective signed-in user changes. */
export function setSessionIdentity(next: { authUserId: string; appUid: string } | null): void {
  authUserId = next?.authUserId ?? null;
  appUid = next?.appUid ?? null;
}

/** Supabase Auth user id (uuid). */
export function currentAuthUserId(): string | null {
  return authUserId;
}

/** The id the app uses as `uid`: the original Firebase uid for migrated users, else the uuid. */
export function currentAppUid(): string | null {
  return appUid;
}
