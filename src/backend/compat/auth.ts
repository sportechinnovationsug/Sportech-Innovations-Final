/**
 * Firebase-Auth-compatible API that runs on either backend.
 *
 * App code imports sign-in functions from here instead of 'firebase/auth'.
 * With VITE_BACKEND_PROVIDER=firebase (default) every export IS the Firebase
 * function. With VITE_BACKEND_PROVIDER=supabase the same calls go to Supabase
 * Auth and return objects shaped like Firebase's (`user.uid`, `user.email`,
 * `user.emailVerified`, `getIdToken()`, MFA resolver, ...).
 *
 * Differences that cannot be hidden (documented in docs/SUPABASE_MIGRATION.md):
 *  - Google sign-in leaves the page and comes back (redirect), so the result
 *    arrives through getRedirectResult() after the page reloads.
 *  - Password-reset links come back to the app, which shows its own
 *    "choose a new password" screen (PASSWORD_RECOVERY_EVENT).
 */
import { emailReturnPath } from '../../utils/emailReturn';
import type * as fa from 'firebase/auth';
import type { SupabaseClient, User as SbUser, Factor } from '@supabase/supabase-js';
import { BACKEND_PROVIDER, createIsolatedAuthClient, getSupabase, isSupabaseConfigured } from '../supabase/client';
import { toAppError } from '../supabase/errors';
import { setSessionIdentity } from './session';

const IS_SUPABASE = BACKEND_PROVIDER === 'supabase';

/** Google sign-in leaves the page and returns (Supabase) instead of a pop-up (Firebase). */
export const AUTH_USES_REDIRECT = IS_SUPABASE;

/** Window event fired when the user arrives from a password-reset link (Supabase only). */
export const PASSWORD_RECOVERY_EVENT = 'sportech:password-recovery';

const OAUTH_PENDING_KEY = 'sportech_oauth_redirect_pending';
const RECOVERY_PENDING_KEY = 'sportech_password_recovery_pending';

function authError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

function safeSession(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

function base64UrlDecode(part: string): string {
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '==='.slice((b64.length + 3) % 4);
  if (typeof atob === 'function') return decodeURIComponent(escape(atob(padded)));
  return Buffer.from(padded, 'base64').toString('utf8');
}

// ---------------------------------------------------------------------------
// Registration choices carried through e-mail confirmation
// ---------------------------------------------------------------------------
/**
 * With e-mail confirmation required there is no session at sign-up, so the
 * profile cannot be written yet. The choices made on the registration form
 * travel with the account instead and are applied when the profile is
 * created at the first sign-in, on whichever device that happens.
 */
export interface SignUpChoices {
  name?: string;
  service?: string;
  category?: string;
  targetPlatform?: string;
  /** 'yes' once the date of birth given in the form showed 18 or over (task 10.5a). Never the date itself. */
  adult?: string;
}

function sanitiseSignUpChoices(raw: unknown): SignUpChoices | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const out: SignUpChoices = {};
  for (const key of ['name', 'service', 'category', 'targetPlatform', 'adult'] as const) {
    const v = src[key];
    if (typeof v === 'string' && v.trim()) out[key] = v.trim().slice(0, 120);
  }
  return Object.keys(out).length ? out : null;
}

let nextSignUpChoices: SignUpChoices | null = null;

/** Called by the app right before creating an account (no effect on Firebase). */
export function setNextSignUpChoices(choices: SignUpChoices | null): void {
  nextSignUpChoices = IS_SUPABASE ? sanitiseSignUpChoices(choices) : null;
}

/** The registration choices stored with this account, if any (always null on Firebase). */
export function getSignUpChoices(user: unknown): SignUpChoices | null {
  return IS_SUPABASE && user instanceof CompatUser ? user.signUpChoices : null;
}

// ---------------------------------------------------------------------------
// User object shaped like firebase.User
// ---------------------------------------------------------------------------
interface ProviderInfo {
  providerId: string;
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  phoneNumber: null;
}

export class CompatUser {
  uid = '';
  email: string | null = null;
  emailVerified = false;
  displayName: string | null = null;
  photoURL: string | null = null;
  phoneNumber: string | null = null;
  isAnonymous = false;
  tenantId: string | null = null;
  providerId = 'firebase';
  providerData: ProviderInfo[] = [];
  metadata: { creationTime?: string; lastSignInTime?: string } = {};
  /** Supabase Auth user id (uuid). */
  authUserId = '';
  /** Verified authenticator-app factors. */
  verifiedFactors: Factor[] = [];
  /** Registration choices saved with the account at sign-up (see setNextSignUpChoices). */
  signUpChoices: SignUpChoices | null = null;

  constructor(private readonly owner: SbAuth, sbUser: SbUser) {
    this.apply(sbUser);
  }

  apply(u: SbUser): void {
    const meta = (u.user_metadata || {}) as Record<string, unknown>;
    const appMeta = (u.app_metadata || {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);
    this.authUserId = u.id;
    this.uid = str(appMeta.legacy_firebase_uid) || u.id;
    this.email = u.email || null;
    this.emailVerified = Boolean(u.email_confirmed_at);
    this.displayName = str(meta.display_name) || str(meta.full_name) || str(meta.name);
    this.photoURL = str(meta.avatar_url) || str(meta.picture);
    this.metadata = { creationTime: u.created_at, lastSignInTime: u.last_sign_in_at || undefined };
    this.providerData = (u.identities || []).map((identity) => {
      const data = (identity.identity_data || {}) as Record<string, unknown>;
      return {
        providerId:
          identity.provider === 'email' ? 'password' : identity.provider === 'google' ? 'google.com' : identity.provider,
        uid: identity.id,
        email: str(data.email) || this.email,
        displayName: str(data.full_name) || str(data.name) || this.displayName,
        photoURL: str(data.avatar_url) || str(data.picture),
        phoneNumber: null,
      };
    });
    this.verifiedFactors = (u.factors || []).filter((f) => f.status === 'verified');
    this.signUpChoices = sanitiseSignUpChoices(meta.sportech_signup);
  }

  async getIdToken(forceRefresh = false): Promise<string> {
    const client = this.owner.client;
    if (forceRefresh) {
      const { data, error } = await client.auth.refreshSession();
      if (error) throw toAppError(error);
      return data.session?.access_token || '';
    }
    const { data } = await client.auth.getSession();
    return data.session?.access_token || '';
  }

  async getIdTokenResult(forceRefresh = false): Promise<{ token: string; claims: Record<string, unknown> }> {
    const token = await this.getIdToken(forceRefresh);
    let claims: Record<string, unknown> = {};
    try {
      claims = JSON.parse(base64UrlDecode(token.split('.')[1] || ''));
    } catch {
      claims = {};
    }
    return { token, claims };
  }

  async reload(): Promise<void> {
    const { data, error } = await this.owner.client.auth.getUser();
    if (error) throw toAppError(error);
    if (data.user) this.apply(data.user);
  }

  async delete(): Promise<void> {
    await sbDeleteUser(this);
  }

  toJSON(): Record<string, unknown> {
    return { uid: this.uid, email: this.email, emailVerified: this.emailVerified, displayName: this.displayName };
  }
}

// ---------------------------------------------------------------------------
// Auth instance shaped like firebase Auth
// ---------------------------------------------------------------------------
type Listener = (user: CompatUser | null) => void;

interface PendingMfa {
  user: SbUser;
  factors: Factor[];
}

export class SbAuth {
  currentUser: CompatUser | null = null;
  readonly name: string;
  private ready = false;
  private readyWaiters: (() => void)[] = [];
  private listeners = new Set<Listener>();
  private lastEmittedUid: string | null | undefined = undefined;
  pendingMfa: PendingMfa | null = null;

  constructor(readonly client: SupabaseClient, readonly isolated: boolean, name = '[DEFAULT]') {
    this.name = name;
    if (isolated) {
      this.ready = true;
      return;
    }
    client.auth.onAuthStateChange((event, session) => {
      // Never call other auth methods synchronously inside this callback (supabase-js lock).
      setTimeout(() => void this.handleAuthEvent(event, session?.user || null), 0);
    });
    void this.consumeEmailLink();
  }

  /**
   * Password-reset and email-confirmation links come back as
   * ?token_hash=...&type=... (see supabase/templates). Verifying the token
   * here makes the links work on any device, as Firebase's did.
   */
  private async consumeEmailLink(): Promise<void> {
    if (typeof window === 'undefined' || !window.location) return;
    const url = new URL(window.location.href);
    const tokenHash = url.searchParams.get('token_hash');
    const type = url.searchParams.get('type');
    if (!tokenHash || !type) return;
    url.searchParams.delete('token_hash');
    url.searchParams.delete('type');
    window.history.replaceState(window.history.state, '', url.toString());
    const allowed = ['recovery', 'email', 'signup', 'invite', 'magiclink', 'email_change'] as const;
    if (!(allowed as readonly string[]).includes(type)) return;
    const { data, error } = await this.client.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as (typeof allowed)[number],
    });
    if (error) {
      if (type !== 'recovery') {
        // A confirmation link opened a second time (e.g. clicked again in the email) is
        // already spent. If this browser is signed in with a confirmed address, that is
        // not a problem: say so instead of warning about an expired link.
        const { data: current } = await this.client.auth.getSession();
        if (current?.session?.user?.email_confirmed_at) {
          noticeOnceAppIsReady({
            severity: 'info',
            title: 'Email Already Confirmed',
            message: 'Your email address is already confirmed and you are signed in. You can ignore this link.',
            userTaskPrompt: 'No action needed.',
            source: 'supabase.auth',
            dedupeKey: 'auth-email-already-confirmed',
          });
          return;
        }
      }
      noticeOnceAppIsReady({
        severity: 'warning',
        title: type === 'recovery' ? 'Reset Link Expired' : 'Confirmation Link Expired',
        message:
          type === 'recovery'
            ? 'This password-reset link has expired or was already used. Please request a new one from "Forgot password?".'
            : 'This confirmation link has expired or was already used. Sign in with your email and password: if the address is still unconfirmed, you can request a new link there.',
        userTaskPrompt: 'Request a new link and open it within one hour.',
        source: 'supabase.auth',
        dedupeKey: 'auth-email-link-expired',
      });
      return;
    }
    if (type === 'recovery') {
      safeSession()?.setItem(RECOVERY_PENDING_KEY, '1');
      window.dispatchEvent(new CustomEvent(PASSWORD_RECOVERY_EVENT));
      return;
    }
    if (!data?.session && (type === 'email' || type === 'signup')) {
      // Confirmed, but links opened on another device/browser do not sign in (PKCE): ask the person to sign in.
      noticeOnceAppIsReady({
        severity: 'info',
        title: 'Email Confirmed',
        message: 'Your email address is confirmed. Sign in with your email and password to enter your account.',
        userTaskPrompt: 'Sign in to continue.',
        actionType: 'signin',
        actionLabel: 'Sign in',
        source: 'supabase.auth',
        dedupeKey: 'auth-email-confirmed',
      });
    }
  }

  get app(): { name: string } {
    return { name: this.name };
  }

  private async handleAuthEvent(event: string, sbUser: SbUser | null): Promise<void> {
    if (event === 'PASSWORD_RECOVERY') {
      safeSession()?.setItem(RECOVERY_PENDING_KEY, '1');
      if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PASSWORD_RECOVERY_EVENT));
    }
    if (event === 'TOKEN_REFRESHED' && this.currentUser && sbUser && sbUser.id === this.currentUser.authUserId) {
      this.currentUser.apply(sbUser);
      return;
    }
    await this.adoptUser(sbUser, event === 'INITIAL_SESSION');
    if (!this.ready) {
      this.ready = true;
      this.readyWaiters.splice(0).forEach((w) => w());
    }
    this.emit();
  }

  /** Decide the effective user: a session still waiting for its 2-step code counts as signed out (as in Firebase). */
  async adoptUser(sbUser: SbUser | null, isInitialLoad = false): Promise<void> {
    if (!sbUser) {
      this.currentUser = null;
      this.pendingMfa = null;
      if (!this.isolated) setSessionIdentity(null);
      return;
    }
    const factors = (sbUser.factors || []).filter((f) => f.status === 'verified');
    if (factors.length > 0) {
      const { data } = await this.client.auth.mfa.getAuthenticatorAssuranceLevel();
      if (data && data.currentLevel !== 'aal2') {
        this.currentUser = null;
        this.pendingMfa = { user: sbUser, factors };
        if (!this.isolated) setSessionIdentity(null);
        const awaitingRedirectMfa = safeSession()?.getItem(OAUTH_PENDING_KEY) === '1';
        if (isInitialLoad && !awaitingRedirectMfa) {
          // An abandoned 2-step sign-in from an earlier visit: discard it.
          this.pendingMfa = null;
          await this.client.auth.signOut({ scope: 'local' }).catch(() => undefined);
        }
        return;
      }
    }
    this.pendingMfa = null;
    if (this.currentUser && this.currentUser.authUserId === sbUser.id) this.currentUser.apply(sbUser);
    else this.currentUser = new CompatUser(this, sbUser);
    if (!this.isolated) setSessionIdentity({ authUserId: sbUser.id, appUid: this.currentUser.uid });
  }

  emit(force = false): void {
    if (!this.ready) return;
    const uid = this.currentUser?.uid ?? null;
    if (!force && uid === this.lastEmittedUid) return;
    this.lastEmittedUid = uid;
    for (const listener of [...this.listeners]) {
      try {
        listener(this.currentUser);
      } catch (err) {
        console.error(err);
      }
    }
  }

  onAuthStateChanged(listener: Listener): () => void {
    this.listeners.add(listener);
    if (this.ready) {
      const user = this.currentUser;
      setTimeout(() => this.listeners.has(listener) && listener(user), 0);
    }
    return () => this.listeners.delete(listener);
  }

  whenReady(): Promise<void> {
    return this.ready ? Promise.resolve() : new Promise((resolve) => this.readyWaiters.push(resolve));
  }
}

let defaultAuth: SbAuth | null = null;
const namedAuths = new Map<string, SbAuth>();

/** The main Supabase-backed auth instance. */
export function getSupabaseAuth(): SbAuth {
  if (!defaultAuth) defaultAuth = new SbAuth(getSupabase(), false);
  return defaultAuth;
}

function asSbAuth(authArg: unknown): SbAuth {
  return authArg instanceof SbAuth ? authArg : getSupabaseAuth();
}

// ---------------------------------------------------------------------------
// Multi-factor (authenticator app / TOTP)
// ---------------------------------------------------------------------------
const TOTP_FACTOR_ID = 'totp';

interface MfaHint {
  uid: string;
  factorId: string;
  displayName: string | null;
  enrollmentTime: string;
}

function hintFor(f: Factor): MfaHint {
  return { uid: f.id, factorId: TOTP_FACTOR_ID, displayName: f.friendly_name || null, enrollmentTime: f.created_at };
}

class SbMfaRequiredError extends Error {
  code = 'auth/multi-factor-auth-required';
  constructor(readonly auth: SbAuth) {
    super('Two-step verification code required.');
  }
}

interface TotpAssertion {
  factorUid?: string;
  code: string;
  secret?: SbTotpSecret;
}

class SbTotpSecret {
  constructor(
    readonly factorId: string,
    readonly secretKey: string,
    private readonly uri: string
  ) {}
  readonly hashingAlgorithm = 'SHA1';
  readonly codeLength = 6;
  readonly codeIntervalSeconds = 30;
  generateQrCodeUrl(accountName?: string, issuer?: string): string {
    try {
      const url = new URL(this.uri);
      if (issuer) url.searchParams.set('issuer', issuer);
      if (accountName || issuer) {
        const label = `${issuer || url.searchParams.get('issuer') || 'Sportech'}:${accountName || ''}`;
        return `otpauth://totp/${encodeURIComponent(label)}?${url.searchParams.toString()}`;
      }
    } catch {
      /* fall through */
    }
    return this.uri;
  }
}

function makeResolver(sbAuth: SbAuth) {
  const pending = sbAuth.pendingMfa;
  const hints = (pending?.factors || []).filter((f) => f.factor_type === 'totp').map(hintFor);
  return {
    hints,
    session: {},
    async resolveSignIn(assertion: TotpAssertion) {
      const factorId = assertion.factorUid || hints[0]?.uid;
      if (!factorId) throw authError('auth/multi-factor-info-not-found', 'No authenticator app is set up.');
      const { error } = await sbAuth.client.auth.mfa.challengeAndVerify({ factorId, code: assertion.code });
      if (error) throw toAppError(error);
      const { data } = await sbAuth.client.auth.getUser();
      await sbAuth.adoptUser(data.user || null);
      sbAuth.emit();
      safeSession()?.removeItem(OAUTH_PENDING_KEY);
      if (!sbAuth.currentUser) throw authError('auth/internal-error', 'Two-step verification did not complete.');
      return { user: sbAuth.currentUser, providerId: null, operationType: 'signIn' };
    },
  };
}

const sbTotpGenerator = {
  FACTOR_ID: TOTP_FACTOR_ID,
  assertionForSignIn(enrollmentId: string, code: string): TotpAssertion {
    return { factorUid: enrollmentId, code };
  },
  assertionForEnrollment(secret: SbTotpSecret, code: string): TotpAssertion {
    return { secret, code };
  },
  async generateSecret(): Promise<SbTotpSecret> {
    const client = getSupabaseAuth().client;
    // Remove abandoned, never-verified enrolments first (Supabase limits how many can exist).
    const { data: listed } = await client.auth.mfa.listFactors();
    for (const f of listed?.all || []) {
      if (f.status !== 'verified') await client.auth.mfa.unenroll({ factorId: f.id }).catch(() => undefined);
    }
    const { data, error } = await client.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `Authenticator ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
    });
    if (error || !data) throw toAppError(error);
    return new SbTotpSecret(data.id, data.totp.secret, data.totp.uri);
  },
};

function sbMultiFactor(user: CompatUser) {
  const sbAuth = getSupabaseAuth();
  const refresh = async () => {
    await sbAuth.client.auth.refreshSession().catch(() => undefined);
    await user.reload();
  };
  return {
    get enrolledFactors(): MfaHint[] {
      return user.verifiedFactors.map(hintFor);
    },
    async getSession() {
      return {};
    },
    async enroll(assertion: TotpAssertion, _displayName?: string | null) {
      if (!assertion.secret) throw authError('auth/argument-error', 'Missing authenticator secret.');
      const { error } = await sbAuth.client.auth.mfa.challengeAndVerify({
        factorId: assertion.secret.factorId,
        code: assertion.code,
      });
      if (error) throw toAppError(error);
      await refresh();
    },
    async unenroll(option: string | { uid: string }) {
      const factorId = typeof option === 'string' ? option : option.uid;
      const { error } = await sbAuth.client.auth.mfa.unenroll({ factorId });
      if (error) throw toAppError(error);
      await refresh();
    },
  };
}

// ---------------------------------------------------------------------------
// Providers and credentials
// ---------------------------------------------------------------------------
class SbGoogleAuthProvider {
  static PROVIDER_ID = 'google.com';
  readonly providerId = 'google.com';
  customParameters: Record<string, string> = {};
  scopes: string[] = [];
  setCustomParameters(params: Record<string, string>) {
    this.customParameters = { ...params };
    return this;
  }
  addScope(scope: string) {
    this.scopes.push(scope);
    return this;
  }
}

const sbEmailAuthProvider = {
  PROVIDER_ID: 'password',
  credential(email: string, password: string) {
    return { providerId: 'password', signInMethod: 'password', email, password };
  },
};

// ---------------------------------------------------------------------------
// Supabase implementations of the Firebase functions
// ---------------------------------------------------------------------------
function redirectUrl(settings?: { url?: string } | null): string | undefined {
  if (settings?.url) return settings.url;
  return typeof window !== 'undefined' ? window.location.origin + window.location.pathname : undefined;
}

/** The confirmation email brings a person who joined inside Sportech Fitness back to that place. */
function confirmUrl(settings?: { url?: string } | null): string | undefined {
  if (typeof window !== 'undefined') {
    const path = emailReturnPath(window.location.search);
    if (path !== '/') return window.location.origin + path;
  }
  return redirectUrl(settings);
}

async function finishPasswordSignIn(sbAuth: SbAuth, sbUser: SbUser | null) {
  await sbAuth.adoptUser(sbUser);
  if (sbAuth.pendingMfa) throw new SbMfaRequiredError(sbAuth);
  if (!sbAuth.currentUser) throw authError('auth/internal-error', 'Sign-in did not complete.');
  sbAuth.emit();
  return { user: sbAuth.currentUser, providerId: null, operationType: 'signIn' };
}

async function sbSignInWithEmailAndPassword(authArg: unknown, email: string, password: string) {
  const sbAuth = asSbAuth(authArg);
  const { data, error } = await sbAuth.client.auth.signInWithPassword({ email, password });
  if (error) throw toAppError(error);
  const signedIn = await finishPasswordSignIn(sbAuth, data.user);
  // Leaked-password protection lets the person in, and says that the password is on a list of stolen ones.
  if (!sbAuth.isolated && data.weakPassword?.reasons?.includes('pwned')) {
    noticeOnceAppIsReady({
      severity: 'warning',
      title: 'Change Your Password',
      message: 'Your password is in a list of passwords that were stolen from other websites. Someone could use it to enter your account.',
      userTaskPrompt: 'Open Profile and settings, then Security & 2FA, and choose a new password.',
      source: 'supabase.auth',
      dedupeKey: 'auth-leaked-password-in-use',
    });
  }
  return signedIn;
}

async function sbCreateUserWithEmailAndPassword(authArg: unknown, email: string, password: string) {
  const sbAuth = asSbAuth(authArg);
  const choices = sbAuth.isolated ? null : nextSignUpChoices;
  nextSignUpChoices = null;
  const { data, error } = await sbAuth.client.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: confirmUrl(),
      ...(choices ? { data: { sportech_signup: choices, ...(choices.name ? { display_name: choices.name } : {}) } } : {}),
    },
  });
  if (error) throw toAppError(error);
  // Supabase hides existing accounts by returning a user without identities.
  if (data.user && (data.user.identities || []).length === 0) {
    throw authError('auth/email-already-in-use', 'An account already exists with this email address.');
  }
  if (!data.session && sbAuth.isolated && data.user) {
    // An administrator creating a staff account: the account exists; its owner
    // confirms the e-mail / sets a password from the link they receive.
    const created = new CompatUser(sbAuth, data.user);
    sbAuth.currentUser = created;
    return { user: created, providerId: null, operationType: 'signUp' };
  }
  if (!data.session) {
    // Project requires e-mail confirmation before sign-in: try anyway (works when
    // "allow unverified e-mail sign-ins" is on), otherwise report it clearly.
    const retry = await sbAuth.client.auth.signInWithPassword({ email, password });
    if (retry.error || !retry.data.session) {
      throw authError(
        'auth/email-not-verified',
        'Your account was created. Please open the confirmation link we sent to your email, then sign in.'
      );
    }
    return { ...(await finishPasswordSignIn(sbAuth, retry.data.user)), operationType: 'signUp' };
  }
  return { ...(await finishPasswordSignIn(sbAuth, data.user)), operationType: 'signUp' };
}

async function sbSignOut(authArg: unknown): Promise<void> {
  const sbAuth = asSbAuth(authArg);
  safeSession()?.removeItem(OAUTH_PENDING_KEY);
  const { error } = await sbAuth.client.auth.signOut({ scope: 'local' });
  if (error && !/session/i.test(error.message)) throw toAppError(error);
  await sbAuth.adoptUser(null);
  sbAuth.emit();
}

async function sbSendPasswordResetEmail(authArg: unknown, email: string, settings?: { url?: string } | null) {
  const sbAuth = asSbAuth(authArg);
  const { error } = await sbAuth.client.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl(settings) });
  if (error) throw toAppError(error);
}

async function sbSendEmailVerification(user: CompatUser, settings?: { url?: string } | null) {
  if (!user?.email || user.emailVerified) return;
  const { error } = await getSupabaseAuth().client.auth.resend({
    type: 'signup',
    email: user.email,
    options: { emailRedirectTo: confirmUrl(settings) },
  });
  if (error) throw toAppError(error);
}

async function sbUpdateProfile(user: CompatUser, profile: { displayName?: string | null; photoURL?: string | null }) {
  const data: Record<string, unknown> = {};
  if (profile.displayName !== undefined) data.display_name = profile.displayName;
  if (profile.photoURL !== undefined) data.avatar_url = profile.photoURL;
  const owner = getSupabaseAuth();
  const client = owner.currentUser?.authUserId === user.authUserId ? owner.client : null;
  if (!client) {
    // A just-created staff account on an isolated client: nothing to update in the admin's session.
    if (profile.displayName !== undefined) user.displayName = profile.displayName;
    return;
  }
  const { data: updated, error } = await client.auth.updateUser({ data });
  if (error) throw toAppError(error);
  if (updated.user) user.apply(updated.user);
}

/** Works with and without the setting "Require current password when changing password". */
export async function savePassword(client: Pick<SupabaseClient, 'auth'>, newPassword: string, currentPassword?: string): Promise<void> {
  let { error } = await client.auth.updateUser({ password: newPassword });
  if (error && currentPassword && /current[_ ]password/i.test(`${error.code || ''} ${error.message}`)) {
    ({ error } = await client.auth.updateUser({ password: newPassword, current_password: currentPassword }));
  }
  if (error) throw toAppError(error);
}

async function sbUpdatePassword(user: CompatUser, newPassword: string, currentPassword?: string) {
  await savePassword(getSupabaseAuth().client, newPassword, currentPassword);
  safeSession()?.removeItem(RECOVERY_PENDING_KEY);
  void user;
}

/** Checks the password with a throw-away client so the current session (and its 2-step level) is untouched. */
async function sbReauthenticateWithCredential(user: CompatUser, credential: { email: string; password: string }) {
  const probe = createIsolatedAuthClient();
  const { data, error } = await probe.auth.signInWithPassword({ email: credential.email, password: credential.password });
  await probe.auth.signOut({ scope: 'local' }).catch(() => undefined);
  if (error) throw toAppError(error);
  if (data.user?.id !== user.authUserId) throw authError('auth/user-mismatch', 'Those credentials belong to another account.');
  return { user, providerId: 'password', operationType: 'reauthenticate' };
}

/** Google accounts: accepted when the last sign-in was recent, otherwise the user signs in again. */
async function sbReauthenticateWithPopup(user: CompatUser) {
  const last = Date.parse(user.metadata.lastSignInTime || '');
  if (Number.isFinite(last) && Date.now() - last < 10 * 60 * 1000) {
    return { user, providerId: 'google.com', operationType: 'reauthenticate' };
  }
  throw authError(
    'auth/requires-recent-login',
    'For your security, please sign out and sign in with Google again, then repeat this action.'
  );
}

/** `why`: the answers of somebody who leaves. The database saves them, without a name, together with the deletion. */
async function sbDeleteUser(user: CompatUser, why?: Record<string, unknown>) {
  const sbAuth = getSupabaseAuth();
  if (sbAuth.currentUser?.authUserId !== user.authUserId) {
    throw authError('auth/requires-recent-login', 'Only the signed-in account can be deleted.');
  }
  const { error } = why ? await sbAuth.client.rpc('delete_own_account_why', { p_answers: why }) : await sbAuth.client.rpc('delete_own_account');
  if (error) throw toAppError(error);
  await sbSignOut(sbAuth);
}

async function sbSignInWithPopup(authArg: unknown, provider: SbGoogleAuthProvider): Promise<never> {
  const sbAuth = asSbAuth(authArg);
  safeSession()?.setItem(OAUTH_PENDING_KEY, '1');
  const { error } = await sbAuth.client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: typeof window !== 'undefined' ? window.location.href.split('#')[0] : undefined,
      queryParams: provider?.customParameters,
      scopes: provider?.scopes?.join(' ') || undefined,
    },
  });
  if (error) {
    safeSession()?.removeItem(OAUTH_PENDING_KEY);
    throw toAppError(error);
  }
  // The browser is now leaving for Google; the result arrives via getRedirectResult().
  return new Promise<never>(() => undefined);
}

/** Google and Supabase report a problem in the address: read it, and take it out of the address. */
function takeReturnError(): string | null {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const inHash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const problem = url.searchParams.get('error') || inHash.get('error');
  if (!problem) return null;
  for (const key of ['error', 'error_code', 'error_description']) url.searchParams.delete(key);
  if (inHash.has('error')) url.hash = '';
  window.history.replaceState(window.history.state, '', url.toString());
  return problem;
}

/**
 * After returning from Google: resolves with the signed-in user, rejects with
 * auth/multi-factor-auth-required when a 2-step code is still needed, or
 * resolves null when this page load is not the end of a Google sign-in.
 */
async function sbGetRedirectResult(authArg: unknown) {
  const sbAuth = asSbAuth(authArg);
  const storage = safeSession();
  if (storage?.getItem(OAUTH_PENDING_KEY) !== '1') return null;
  await sbAuth.whenReady();
  if (sbAuth.pendingMfa) throw new SbMfaRequiredError(sbAuth);
  storage.removeItem(OAUTH_PENDING_KEY);
  const problem = takeReturnError();
  if (!sbAuth.currentUser) {
    if (!problem) return null;
    throw problem === 'access_denied'
      ? authError('auth/popup-closed-by-user', 'The person went back from Google without signing in.')
      : authError('auth/google-sign-in-failed', 'Google sign-in did not work this time. Please try again, or use your email address and password.');
  }
  return { user: sbAuth.currentUser, providerId: 'google.com', operationType: 'signIn' };
}

function sbGetMultiFactorResolver(authArg: unknown, error: unknown) {
  const sbAuth = error instanceof SbMfaRequiredError ? error.auth : asSbAuth(authArg);
  if (!sbAuth.pendingMfa) throw authError('auth/argument-error', 'No two-step sign-in is in progress.');
  return makeResolver(sbAuth);
}

function sbOnAuthStateChanged(authArg: unknown, next: Listener) {
  return asSbAuth(authArg).onAuthStateChanged(next);
}

function sbGetAuth(app?: { name?: string }) {
  const name = app?.name;
  if (!name || name === '[DEFAULT]') return getSupabaseAuth();
  let instance = namedAuths.get(name);
  if (!instance) {
    instance = new SbAuth(createIsolatedAuthClient(), true, name);
    namedAuths.set(name, instance);
  }
  return instance;
}

/**
 * E-mail links are handled while the page is still starting, before the app's
 * notice banner is listening: show the notice once the page has loaded.
 */
function noticeOnceAppIsReady(detail: Parameters<typeof import('../../utils/safeHelpers').dispatchRuntimeNotice>[0]): void {
  if (typeof window === 'undefined') return;
  const show = () =>
    window.setTimeout(() => {
      void import('../../utils/safeHelpers').then(({ dispatchRuntimeNotice }) => dispatchRuntimeNotice(detail));
    }, 1500);
  if (document.readyState === 'complete') show();
  else window.addEventListener('load', show, { once: true });
}

/** True when sign-in runs on Supabase (accounts may need e-mail confirmation before first sign-in). */
export const AUTH_BACKEND_IS_SUPABASE = IS_SUPABASE;

/** Sends a new sign-up confirmation e-mail to an address that is not signed in yet (Supabase only). */
export async function resendSignUpConfirmation(email: string): Promise<void> {
  if (!IS_SUPABASE) return;
  const { error } = await getSupabaseAuth().client.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: confirmUrl() },
  });
  if (error) throw toAppError(error);
}

/**
 * Educator username sign-in (task 9.3, Supabase only). The server looks up the
 * email and signs in; the browser only receives the session, never the email.
 * `apiBase` is for tests outside a browser.
 */
export async function signInWithUsernameAndPassword(
  authArg: unknown,
  username: string,
  password: string,
  apiBase = ''
): Promise<{ user: unknown; displayName: string | null }> {
  if (!IS_SUPABASE) throw authError('auth/operation-not-allowed', 'Username sign-in needs the Supabase backend.');
  const sbAuth = asSbAuth(authArg);
  let res: Response;
  try {
    res = await fetch(`${apiBase}/api/auth/username-sign-in`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Sportech-Request': '1' },
      body: JSON.stringify({ username, password }),
      cache: 'no-store',
    });
  } catch {
    throw authError('auth/network-request-failed', 'Could not reach the sign-in service. Please check your connection.');
  }
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    displayName?: string | null;
    session?: { access_token?: string; refresh_token?: string };
  };
  if (res.status === 401) throw authError('auth/invalid-credential', data.error || 'Username or password is incorrect.');
  if (res.status === 429) throw authError('auth/too-many-requests', data.error || 'Too many sign-in attempts. Please wait briefly.');
  if (!res.ok || !data.ok || !data.session?.access_token || !data.session?.refresh_token) {
    throw authError('auth/internal-error', data.error || 'Sign-in is not available right now.');
  }
  const { data: set, error } = await sbAuth.client.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
  if (error) throw toAppError(error);
  const result = await finishPasswordSignIn(sbAuth, set.user);
  return { user: result.user, displayName: data.displayName || null };
}

/** Is a password-reset link waiting for a new password? (Supabase only.) */
export function isPasswordRecoveryPending(): boolean {
  return IS_SUPABASE && safeSession()?.getItem(RECOVERY_PENDING_KEY) === '1';
}

/** Sets the new password after a reset link (Supabase only). */
export async function completePasswordRecovery(newPassword: string): Promise<void> {
  const { error } = await getSupabaseAuth().client.auth.updateUser({ password: newPassword });
  if (error) throw toAppError(error);
  safeSession()?.removeItem(RECOVERY_PENDING_KEY);
}

export function cancelPasswordRecovery(): void {
  safeSession()?.removeItem(RECOVERY_PENDING_KEY);
}

// ---------------------------------------------------------------------------
// Public exports (Firebase types are kept so the app type-checks unchanged)
// ---------------------------------------------------------------------------
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export const signInWithEmailAndPassword = sbSignInWithEmailAndPassword as unknown as typeof fa.signInWithEmailAndPassword;
export const createUserWithEmailAndPassword = sbCreateUserWithEmailAndPassword as unknown as typeof fa.createUserWithEmailAndPassword;
export const signOut = sbSignOut as unknown as typeof fa.signOut;
export const sendPasswordResetEmail = sbSendPasswordResetEmail as unknown as typeof fa.sendPasswordResetEmail;
export const sendEmailVerification = sbSendEmailVerification as unknown as typeof fa.sendEmailVerification;
export const updateProfile = sbUpdateProfile as unknown as typeof fa.updateProfile;
/** The third value is the current password, for when the server asks for it. */
export const updatePassword = sbUpdatePassword as unknown as (user: Parameters<typeof fa.updatePassword>[0], newPassword: string, currentPassword?: string) => Promise<void>;
export const reauthenticateWithCredential = sbReauthenticateWithCredential as unknown as typeof fa.reauthenticateWithCredential;
export const reauthenticateWithPopup = sbReauthenticateWithPopup as unknown as typeof fa.reauthenticateWithPopup;
export const deleteUser = sbDeleteUser as unknown as (user: Parameters<typeof fa.deleteUser>[0], why?: Record<string, unknown>) => Promise<void>;
export const multiFactor = sbMultiFactor as unknown as typeof fa.multiFactor;
export const getMultiFactorResolver = sbGetMultiFactorResolver as unknown as typeof fa.getMultiFactorResolver;
export const onAuthStateChanged = sbOnAuthStateChanged as unknown as typeof fa.onAuthStateChanged;
export const signInWithPopup = sbSignInWithPopup as unknown as typeof fa.signInWithPopup;
export const getRedirectResult = sbGetRedirectResult as unknown as typeof fa.getRedirectResult;
export const getAuth = sbGetAuth as unknown as typeof fa.getAuth;
export const GoogleAuthProvider = SbGoogleAuthProvider as Any as unknown as typeof fa.GoogleAuthProvider;
export const EmailAuthProvider = sbEmailAuthProvider as Any as unknown as typeof fa.EmailAuthProvider;
export const TotpMultiFactorGenerator = sbTotpGenerator as Any as unknown as typeof fa.TotpMultiFactorGenerator;

export type {
  User,
  Auth,
  ActionCodeSettings,
  TotpSecret,
  MultiFactorResolver,
  UserCredential,
} from 'firebase/auth';

/** True when the Supabase backend is selected but its URL/key are missing. */
export const supabaseMisconfigured = IS_SUPABASE && !isSupabaseConfigured;
