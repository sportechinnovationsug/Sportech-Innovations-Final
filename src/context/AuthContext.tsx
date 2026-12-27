import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  User,
  Auth,
  ActionCodeSettings,
  GoogleAuthProvider,
  EmailAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  updatePassword,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  deleteUser,
  multiFactor,
  TotpMultiFactorGenerator,
  TotpSecret,
  getMultiFactorResolver,
  MultiFactorResolver,
  onAuthStateChanged,
  getAuth,
  getRedirectResult,
  AUTH_USES_REDIRECT,
  setNextSignUpChoices,
  getSignUpChoices,
  AUTH_BACKEND_IS_SUPABASE,
  resendSignUpConfirmation,
  signInWithUsernameAndPassword,
} from '../backend/compat/auth';
import { initializeApp, getApps } from '../backend/compat/app';
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from '../backend/compat/firestore';
import QRCode from 'qrcode';
import { auth, db } from '../backend/compat/instances';
import {
  UserProfile,
  ServiceId,
  EducatorAccount,
  AdminAccount,
  AdminCredentialVaultRecord,
} from '../types';
import { educationService, cleanFirestorePayload } from '../services/educationService';
import { getReadableErrorMessage } from '../firebase/errors';
import {
  SIGNED_OUT_EVENT,
  safeParseJson,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from '../utils/safeHelpers';
import {
  GENERIC_LOGIN_ERROR,
  IDLE_TIMEOUT_LEARNER_MS,
  IDLE_TIMEOUT_PRIVILEGED_MS,
  IDLE_WARNING_LEAD_MS,
  TOKEN_REFRESH_INTERVAL_MS,
  checkAuthThrottleStatus,
  clearAuthThrottleOnSuccess,
  hashIdentifierForThrottle,
  isInvalidCredentialOrNotFoundCode,
  recordAuthAttemptFailure,
  sanitizeDisplayNameInput,
  scrubSensitiveAuthStorage,
  validateBotProtection,
  validateEmailAddress,
  validateStrongPassword,
  validateUsername,
} from '../utils/authSecurity';
import {
  canManageAdminAccounts,
  EDUCATION_ACADEMY_IDS,
  hasAcademyAdminAccess,
  isAccountSuspended,
  RbacContext,
  sanitizeProfileSelfUpdate,
} from '../utils/rbac';
import { isAdult } from '../utils/age';

const ADMIN_EMAIL = 'sportechinnovationsug@gmail.com';
const PROFILE_CACHE_PREFIX = 'sportech_user_profile_';
const AUTH_SYNC_CHANNEL = 'sportech_auth_sync';
const AUTH_SYNC_KEY = 'sportech_auth_sync_event';
/** Supabase Google sign-in leaves the page; what the sign-in was for is kept here meanwhile. */
const GOOGLE_REDIRECT_CONTEXT_KEY = 'sportech_google_redirect_context';

function readCachedUserProfile(uid: string): UserProfile | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(`${PROFILE_CACHE_PREFIX}${uid}`);
      if (raw) {
        const parsed = safeParseJson<UserProfile | null>(raw, null);
        return parsed && parsed.uid === uid ? parsed : null;
      }
    }
    // Scrub any legacy localStorage profile PII from earlier versions
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(`${PROFILE_CACHE_PREFIX}${uid}`);
    }
  } catch {
    // Ignore storage denial
  }
  return null;
}

function writeCachedUserProfile(profile: UserProfile): void {
  if (!profile?.uid) return;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      // Minimal non-sensitive session hydration snapshot only (no passwords, addresses, or phones)
      const minimalProfile: Partial<UserProfile> = {
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
        adminTier: profile.adminTier,
        targetService: profile.targetService,
        registeredServices: profile.registeredServices,
        registeredPlatforms: profile.registeredPlatforms,
        assignedServices: profile.assignedServices,
        assignedPlatforms: profile.assignedPlatforms,
        mfaEnrolled: profile.mfaEnrolled,
        emailVerified: profile.emailVerified,
      };
      window.sessionStorage.setItem(`${PROFILE_CACHE_PREFIX}${profile.uid}`, JSON.stringify(minimalProfile));
    }
  } catch {
    // Ignore storage quota or private-mode denial
  }
}

async function notifyServerSecurityCheck(
  action: 'signin' | 'signup' | 'reset' | 'mfa' | 'password_change',
  identifier: string,
  outcome: 'attempt' | 'failure' | 'success'
): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    const idToken = await auth?.currentUser?.getIdToken().catch(() => null);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Sportech-Request': '1',
    };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch('/api/auth/security-check', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action,
        outcome,
        identifierHash: hashIdentifierForThrottle(identifier || 'anonymous'),
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));

    if (resp.status === 429) {
      const payload = (await resp.json().catch(() => ({}))) as {
        retryAfterSeconds?: number;
        reason?: string;
      };
      const secs = Math.max(5, Number(payload.retryAfterSeconds || 60));
      const rateErr = new Error(
        `Too many authentication attempts detected. Please wait ${secs} seconds and try again.`
      );
      (rateErr as any).code = 'auth/rate-limited';
      (rateErr as any).retryAfterSeconds = secs;
      throw rateErr;
    }
  } catch (err: any) {
    if (err?.code === 'auth/rate-limited') {
      throw err;
    }
    // Fail gracefully if network/proxy temporarily unreachable; client throttle still enforces limits
  }
}

function emitAuthSecurityEvent(
  category: string,
  severity: 'low' | 'medium' | 'high',
  details: Record<string, unknown> = {}
): void {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  try {
    const tokenPromise = auth?.currentUser
      ? auth.currentUser.getIdToken().catch(() => null)
      : Promise.resolve(null);
    void tokenPromise
      .then((idToken) => {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Sportech-Request': '1',
        };
        if (idToken) {
          headers.Authorization = `Bearer ${idToken}`;
        }
        return fetch('/api/auth/security-event', {
          method: 'POST',
          headers,
          body: JSON.stringify({ category, severity, ...details }),
          keepalive: true,
        });
      })
      .catch(() => {});
  } catch {
    // Best-effort telemetry only
  }
}

function isOfflineOrUnavailableError(err: unknown): boolean {
  const code = ((err as { code?: string } | null)?.code || '').toLowerCase();
  const msg = (
    err instanceof Error ? err.message : typeof err === 'string' ? err : String(err || '')
  ).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'firestore/timeout' ||
    msg.includes('client is offline') ||
    msg.includes('failed to get document') ||
    msg.includes("backend didn't respond") ||
    msg.includes('timed out') ||
    msg.includes('offline')
  );
}

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  code = 'auth/network-timeout',
  message = 'The request took too long to respond. Please check your connection and retry.'
): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<T>((_, reject) => {
    timerId = setTimeout(() => {
      const err = new Error(message);
      (err as { code?: string }).code = code;
      reject(err);
    }, ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
  }
}

type AccountPrivilege = 'learner' | 'educator' | 'admin';

function normalizePrivilege(role?: string | null, email?: string | null): AccountPrivilege {
  const cleanEmail = (email || '').toLowerCase().trim();
  if (cleanEmail === ADMIN_EMAIL.toLowerCase()) return 'admin';
  const r = (role || '').toLowerCase().trim();
  if (r === 'admin') return 'admin';
  if (r === 'educator' || r === 'instructor') return 'educator';
  return 'learner';
}

function getPrivilegeLabel(priv: AccountPrivilege | 'revoked'): string {
  if (priv === 'admin') return 'Admin';
  if (priv === 'educator') return 'Educator';
  if (priv === 'revoked') return 'Revoked';
  return 'Learner';
}

function buildPrivilegeConflictError(
  actualPrivilege: AccountPrivilege,
  attemptedPrivilege: AccountPrivilege,
  email?: string | null
): Error {
  const actualLabel = getPrivilegeLabel(actualPrivilege);
  const attemptedLabel = getPrivilegeLabel(attemptedPrivilege);
  const subject = email ? `Email "${email}"` : 'This email';
  const msg = `${subject} is already registered with ${actualLabel} privileges and cannot be used for ${attemptedLabel} access. The same email cannot be used across different user privileges (Learner, Educator, Admin), though Learners can use one email to sign up across all academy apps.`;
  const err = new Error(msg);
  (err as any).code = 'auth/privilege-conflict';
  (err as any).actualPrivilege = actualPrivilege;
  (err as any).attemptedPrivilege = attemptedPrivilege;
  return err;
}

function getSafeActionCodeSettings(): ActionCodeSettings | undefined {
  if (typeof window === 'undefined' || !window.location?.origin) return undefined;
  const origin = window.location.origin;
  if (origin.startsWith('https://') || origin.startsWith('http://')) {
    return {
      url: `${origin}/`,
      handleCodeInApp: false,
    };
  }
  return undefined;
}

function isContinueUriDomainError(err: unknown): boolean {
  const code = ((err as { code?: string } | null)?.code || '').toLowerCase();
  const msg = (
    err instanceof Error ? err.message : typeof err === 'string' ? err : String(err || '')
  ).toLowerCase();
  return (
    code === 'auth/unauthorized-continue-uri' ||
    code === 'auth/invalid-continue-uri' ||
    code === 'auth/missing-continue-uri' ||
    msg.includes('unauthorized-continue-uri') ||
    msg.includes('domain not allowlisted')
  );
}

async function sendEmailVerificationSafe(targetUser: User): Promise<void> {
  const actionSettings = getSafeActionCodeSettings();
  if (actionSettings) {
    try {
      await sendEmailVerification(targetUser, actionSettings);
      return;
    } catch (err) {
      if (!isContinueUriDomainError(err)) throw err;
    }
  }
  await sendEmailVerification(targetUser);
}

async function sendPasswordResetEmailSafe(authInstance: Auth, email: string): Promise<void> {
  const actionSettings = getSafeActionCodeSettings();
  if (actionSettings) {
    try {
      await sendPasswordResetEmail(authInstance, email, actionSettings);
      return;
    } catch (err) {
      if (!isContinueUriDomainError(err)) throw err;
    }
  }
  await sendPasswordResetEmail(authInstance, email);
}

export interface MfaFactorSummary {
  uid: string;
  factorId: string;
  displayName?: string | null;
  enrollmentTime?: string;
}

export interface MfaChallengeSummary {
  emailHint?: string;
  factorLabels: string[];
}

interface PendingMfaAuthContext {
  service?: ServiceId;
  asAdmin?: boolean;
  asEducator?: boolean;
  adminPlatform?: string;
  targetPlatform?: string;
  allowRegisterForNewApp?: boolean;
  requestedPrivilege: AccountPrivilege;
  rawInput?: string;
  educatorDisplayName?: string;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isEducator: boolean;
  isStaffOrManager: boolean;
  emailVerified: boolean;
  requiresEmailVerification: boolean;
  staffNeedsEmailVerification: boolean;
  loading: boolean;
  activeService: ServiceId | null;
  setActiveService: (service: ServiceId | null) => void;
  activeAdminPlatform: string;
  setActiveAdminPlatform: (platform: string) => void;
  mfaChallenge: MfaChallengeSummary | null;
  cancelMfaChallenge: () => void;
  completeMfaSignIn: (verificationCode: string) => Promise<UserProfile | null>;
  getEnrolledMfaFactors: () => MfaFactorSummary[];
  startTotpEnrollment: () => Promise<{ secretKey: string; qrCodeUrl: string }>;
  completeTotpEnrollment: (verificationCode: string, displayName?: string) => Promise<void>;
  unenrollMfaFactor: (factorUid: string) => Promise<void>;
  reauthenticateUser: (currentPassword?: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  deleteOwnAccount: (currentPassword?: string) => Promise<void>;
  sessionWarningSecondsRemaining: number | null;
  extendSession: () => void;
  logoutReason: string | null;
  clearLogoutReason: () => void;
  signInWithGoogle: (
    service?: ServiceId,
    asAdmin?: boolean,
    allowRegisterForNewApp?: boolean,
    adminPlatform?: string,
    targetPlatform?: string
  ) => Promise<void>;
  signInWithEmail: (
    emailOrUsername: string,
    pass: string,
    service?: ServiceId,
    asAdmin?: boolean,
    asEducator?: boolean,
    adminPlatform?: string,
    targetPlatform?: string
  ) => Promise<UserProfile | null>;
  signUpWithEmail: (
    email: string,
    pass: string,
    name: string,
    service: ServiceId,
    role: 'learner' | 'admin',
    category?: string,
    targetPlatform?: string,
    botGuard?: { honeypotValue?: string; formOpenedAtMs?: number },
    birthDate?: string | null,
    parentApproved?: boolean
  ) => Promise<{ email: string; emailVerified: boolean; verificationSent: boolean }>;
  resendVerificationEmail: (emailHint?: string) => Promise<boolean>;
  checkEmailVerification: () => Promise<boolean>;
  registerForApp: (service: ServiceId, category?: string, targetPlatform?: string) => Promise<void>;
  isRegisteredForApp: (service: ServiceId, targetPlatform?: string) => boolean;
  createAdminAccount: (data: {
    email: string;
    password: string;
    displayName: string;
    title?: string;
    assignedServices?: (ServiceId | 'all')[];
    assignedPlatforms?: string[];
  }) => Promise<{ success: boolean; error?: string; admin?: AdminAccount; credential?: AdminCredentialVaultRecord; setupEmailSent?: boolean }>;
  rotateAdminPassword: (
    admin: AdminAccount,
    _newPassword?: string,
    _currentKnownPassword?: string
  ) => Promise<{ success: boolean; error?: string; requiresResetEmail?: boolean; message?: string; credential?: AdminCredentialVaultRecord }>;
  sendAdminCredentialsEmail: (
    admin: AdminAccount,
    recipientEmail?: string
  ) => Promise<{ success: boolean; sentTo: string; firebaseEmailSent: boolean; message: string; updatedAdmin?: AdminAccount }>;
  markAdminCredentialsSent: (
    admin: AdminAccount,
    recipientEmail: string,
    channel: 'firebase_email' | 'email_client' | 'gmail_web' | 'manual_share'
  ) => Promise<AdminAccount>;
  createEducatorAccount: (data: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    title?: string;
    assignedServices?: (ServiceId | 'all')[];
  }) => Promise<{ success: boolean; error?: string; educator?: EducatorAccount; setupEmailSent?: boolean }>;
  sendEducatorCredentialsEmail: (
    educator: EducatorAccount,
    recipientEmail?: string
  ) => Promise<{ success: boolean; sentTo: string; firebaseEmailSent: boolean; message: string; updatedEducator?: EducatorAccount }>;
  markEducatorCredentialsSent: (
    educator: EducatorAccount,
    recipientEmail: string,
    channel: 'firebase_email' | 'email_client' | 'gmail_web' | 'manual_share'
  ) => Promise<EducatorAccount>;
  getAppDisplayName: (service?: string | null) => string;
  getPlatformDisplayName: (platformId?: string | null) => string;
  resetPassword: (email: string) => Promise<void>;
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<void>;
  logout: (options?: { redirectToLanding?: boolean; reason?: string }) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean>(false);
  const [isEducator, setIsEducator] = useState<boolean>(false);
  const [emailVerified, setEmailVerified] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [mfaChallenge, setMfaChallenge] = useState<MfaChallengeSummary | null>(null);
  const [sessionWarningSecondsRemaining, setSessionWarningSecondsRemaining] = useState<number | null>(null);
  const [logoutReason, setLogoutReason] = useState<string | null>(null);
  const inFlightProfileFetches = useRef<Map<string, Promise<UserProfile>>>(new Map());
  const activeAuthFlowsRef = useRef<number>(0);
  const pendingMfaResolverRef = useRef<MultiFactorResolver | null>(null);
  const pendingMfaContextRef = useRef<PendingMfaAuthContext | null>(null);
  const pendingTotpSecretRef = useRef<TotpSecret | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const sessionPasswordChangedAtRef = useRef<string | null>(null);

  // Active Platform/Service state, initialized from localStorage if available
  const [activeService, setActiveServiceState] = useState<ServiceId | null>(() => {
    const saved = safeStorageGet('sportech_active_service');
    return (saved as ServiceId) || null;
  });

  const setActiveService = (service: ServiceId | null) => {
    setActiveServiceState(service);
    if (service) {
      safeStorageSet('sportech_active_service', service);
    } else {
      safeStorageRemove('sportech_active_service');
    }
  };

  const [activeAdminPlatform, setActiveAdminPlatformState] = useState<string>(() => {
    const saved = safeStorageGet('sportech_admin_platform');
    return saved || 'sportech-education';
  });

  const setActiveAdminPlatform = (platform: string) => {
    const clean = (platform || 'sportech-education').trim() || 'sportech-education';
    setActiveAdminPlatformState(clean);
    safeStorageSet('sportech_admin_platform', clean);
  };

  const getPlatformDisplayName = (platformId?: string | null): string => {
    if (!platformId || platformId === 'all') return 'All Sportech Platforms';
    if (platformId === 'sportech-innovations') return 'Sportech Innovations';
    if (platformId === 'sportech-education' || platformId === 'svc-sportech-education') {
      return 'Sportech Education';
    }
    if (platformId === 'sportech-podcast' || platformId === 'svc-sportech-podcast') {
      return 'Sportech Podcast';
    }
    if (platformId === 'sportech-shop' || platformId === 'svc-sportech-shop') {
      return 'Sportech Shop';
    }
    if (platformId === 'sportech-fitness') return 'Sportech Fitness';
    return platformId
      .replace(/^svc-/, '')
      .split('-')
      .filter(Boolean)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const fetchProfile = async (
    firebaseUser: User,
    fallbackName?: string,
    fallbackService?: ServiceId,
    fallbackRole?: 'learner' | 'admin' | 'educator',
    fallbackCategory?: string,
    fallbackPlatform?: string
  ): Promise<UserProfile> => {
    const existingFetch = inFlightProfileFetches.current.get(firebaseUser.uid);
    if (existingFetch) {
      return existingFetch;
    }

    const runFetch = async (): Promise<UserProfile> => {
      const isDefaultAdmin =
        Boolean(firebaseUser.emailVerified) &&
        firebaseUser.email?.toLowerCase().trim() === ADMIN_EMAIL.toLowerCase();
      const enrolledMfaCount = (() => {
        try {
          return multiFactor(firebaseUser)?.enrolledFactors?.length || 0;
        } catch {
          return 0;
        }
      })();
      const isMfaEnrolledNow = enrolledMfaCount > 0;

      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snapshot = await withTimeout(
          getDoc(userRef),
          9000,
          'firestore/timeout',
          'Timed out loading your user profile.'
        );

        if (snapshot.exists()) {
          const data = snapshot.data() as UserProfile;
          if ((data.status === 'deleted' || data.role === 'revoked') && !isDefaultAdmin) {
            setIsAdmin(false);
            setIsSuperAdmin(false);
            setIsEducator(false);
            setProfile(null);
            scrubSensitiveAuthStorage(firebaseUser.uid);
            const deletedUserErr = new Error(
              'This account has been deleted by an Administrator and can no longer be used to sign in.'
            );
            (deletedUserErr as any).code = 'auth/account-deleted';
            throw deletedUserErr;
          }

          if (data.status === 'suspended' && !isDefaultAdmin) {
            setIsAdmin(false);
            setIsSuperAdmin(false);
            setIsEducator(false);
            const suspendedUserErr = new Error(
              'Your account is currently suspended. Please contact Sportech administration for assistance.'
            );
            (suspendedUserErr as any).code = 'auth/admin-suspended';
            throw suspendedUserErr;
          }

          let adminRecordStatus: 'active' | 'suspended' | null = null;
          let isAdminDoc = isDefaultAdmin;
          let adminDocPlatforms: string[] | undefined = isDefaultAdmin ? ['all'] : undefined;
          let adminDocServices: (ServiceId | 'all')[] | undefined = isDefaultAdmin ? ['all'] : undefined;
          if (!isAdminDoc) {
            try {
              const adminSnap = await withTimeout(
                getDoc(doc(db, 'admins', firebaseUser.uid)),
                8500,
                'firestore/timeout'
              );
              if (adminSnap.exists()) {
                const adminData = adminSnap.data() as {
                  status?: string;
                  assignedPlatforms?: string[];
                  assignedServices?: (ServiceId | 'all')[];
                };
                if (adminData?.status === 'suspended') {
                  adminRecordStatus = 'suspended';
                  isAdminDoc = false;
                } else {
                  adminRecordStatus = 'active';
                  isAdminDoc = true;
                  adminDocPlatforms =
                    adminData?.assignedPlatforms && adminData.assignedPlatforms.length > 0
                      ? adminData.assignedPlatforms
                      : ['sportech-education'];
                  adminDocServices =
                    adminData?.assignedServices && adminData.assignedServices.length > 0
                      ? adminData.assignedServices
                      : undefined;
                }
              }
            } catch {}
          }

          if (adminRecordStatus === 'suspended' && !isDefaultAdmin) {
            setIsAdmin(false);
            setIsSuperAdmin(false);
            setIsEducator(false);
            const suspendedErr = new Error(
              'Your Administrator access has been suspended by the Overall Super Admin. Please contact the Super Admin for assistance.'
            );
            (suspendedErr as any).code = 'auth/admin-suspended';
            throw suspendedErr;
          }

          let isEduDoc = false;
          let educatorSuspended = false;
          let educatorDeleted = false;
          let eduLookupFailed = false;
          let eduDocServices: (ServiceId | 'all')[] | undefined;
          if (!isAdminDoc) {
            try {
              const eduSnap = await withTimeout(
                getDoc(doc(db, 'educators', firebaseUser.uid)),
                6000,
                'firestore/timeout'
              );
              if (eduSnap.exists()) {
                const eduData = eduSnap.data() as Partial<EducatorAccount> & { status?: string };
                if ((eduData?.status as string) === 'deleted') {
                  educatorDeleted = true;
                } else if (eduData?.status === 'suspended') {
                  educatorSuspended = true;
                } else {
                  isEduDoc = true;
                  if (Array.isArray(eduData?.assignedServices) && eduData.assignedServices.length > 0) {
                    eduDocServices = eduData.assignedServices;
                  }
                }
              }
            } catch {
              eduLookupFailed = true;
            }

            if (
              !educatorDeleted &&
              !educatorSuspended &&
              !isEduDoc &&
              firebaseUser.email &&
              (data.role === 'educator' || (data.role as string) === 'instructor')
            ) {
              try {
                const matchedEdu = await withTimeout(
                  educationService.findEducatorByEmail(firebaseUser.email, {
                    skipRemoteListIfUnauthorized: true,
                  }),
                  6000,
                  'firestore/timeout'
                );
                if (matchedEdu && (!matchedEdu.uid || matchedEdu.uid === firebaseUser.uid)) {
                  if ((matchedEdu.status as string) === 'deleted') {
                    educatorDeleted = true;
                  } else if (matchedEdu.status === 'suspended') {
                    educatorSuspended = true;
                  } else {
                    isEduDoc = true;
                    if (
                      Array.isArray(matchedEdu.assignedServices) &&
                      matchedEdu.assignedServices.length > 0
                    ) {
                      eduDocServices = matchedEdu.assignedServices;
                    }
                  }
                }
              } catch {
                eduLookupFailed = true;
              }
            }
          }

          if (
            educatorDeleted ||
            (!isAdminDoc &&
              !educatorSuspended &&
              !isEduDoc &&
              !eduLookupFailed &&
              (data.role === 'educator' || (data.role as string) === 'instructor'))
          ) {
            setIsAdmin(false);
            setIsSuperAdmin(false);
            setIsEducator(false);
            setProfile(null);
            scrubSensitiveAuthStorage(firebaseUser.uid);
            const deletedEduErr = new Error(
              'This educator account has been removed by an Administrator and can no longer be accessed.'
            );
            (deletedEduErr as any).code = 'auth/account-deleted';
            throw deletedEduErr;
          }

          if (educatorSuspended) {
            setIsAdmin(false);
            setIsSuperAdmin(false);
            setIsEducator(false);
            const suspendedEduErr = new Error(
              'Your Educator account has been suspended by an Administrator. Please contact administration for review.'
            );
            (suspendedEduErr as any).code = 'auth/account-suspended';
            throw suspendedEduErr;
          }

          const userIsAdmin = isAdminDoc;
          const userIsEducator = !userIsAdmin && isEduDoc;
          const resolvedRole: 'learner' | 'admin' | 'educator' = userIsAdmin
            ? 'admin'
            : userIsEducator
            ? 'educator'
            : 'learner';
          setIsAdmin(userIsAdmin);
          setIsSuperAdmin(isDefaultAdmin);
          setIsEducator(userIsEducator);

          const existingPlatforms: string[] = Array.isArray(data.registeredPlatforms)
            ? data.registeredPlatforms
            : [];
          const hasStandalonePlatform =
            existingPlatforms.includes('sportech-podcast') ||
            existingPlatforms.includes('sportech-shop');
          let userRegs: ServiceId[] = data.registeredServices || [];
          if (userRegs.length === 0) {
            if (userIsAdmin || userIsEducator) {
              userRegs = ['code-academy', 'athlete-education', 'coach-education', 'referees-academy'];
            } else if (data.targetService && data.targetService !== 'all') {
              userRegs = [data.targetService as ServiceId];
            } else if (
              hasStandalonePlatform ||
              fallbackPlatform === 'sportech-podcast' ||
              fallbackPlatform === 'sportech-shop'
            ) {
              userRegs = [];
            } else if (fallbackService) {
              userRegs = [fallbackService];
            } else {
              userRegs = ['code-academy'];
            }
          }

          const syncedPlatforms = Array.from(
            new Set([
              ...existingPlatforms,
              ...(userRegs.length > 0 ? ['sportech-education'] : []),
              ...(fallbackPlatform ? [fallbackPlatform] : []),
            ])
          );

          const syncedPhotoURL = firebaseUser.photoURL || data.photoURL || undefined;
          const syncedDisplayName = firebaseUser.displayName || data.displayName || fallbackName || firebaseUser.email?.split('@')[0] || 'Member';

          if (data.passwordChangedAt) {
            sessionPasswordChangedAtRef.current = data.passwordChangedAt;
          }

          const completeProfile: UserProfile = {
            ...data,
            role: resolvedRole,
            adminTier: isDefaultAdmin ? 'super_admin' : userIsAdmin ? (data.adminTier || 'admin') : undefined,
            photoURL: syncedPhotoURL,
            displayName: syncedDisplayName,
            mfaEnrolled: isMfaEnrolledNow,
            emailVerified: Boolean(firebaseUser.emailVerified),
            registeredServices: userRegs,
            registeredPlatforms: syncedPlatforms,
            assignedServices:
              adminDocServices ||
              eduDocServices ||
              data.assignedServices ||
              (userRegs.length > 0 ? userRegs : ['all']),
            assignedPlatforms: isDefaultAdmin
              ? ['all']
              : userIsAdmin
              ? (adminDocPlatforms || data.assignedPlatforms || ['sportech-education'])
              : data.assignedPlatforms,
          };
          setProfile(completeProfile);
          writeCachedUserProfile(completeProfile);

          if (isDefaultAdmin) {
            const nowIso = new Date().toISOString();
            void setDoc(
              doc(db, 'admins', firebaseUser.uid),
              cleanFirestorePayload({
                id: firebaseUser.uid,
                uid: firebaseUser.uid,
                email: (firebaseUser.email || ADMIN_EMAIL).toLowerCase().trim(),
                displayName: syncedDisplayName,
                title: 'Overall Super Administrator',
                adminTier: 'super_admin',
                status: 'active',
                assignedServices: ['all'],
                assignedPlatforms: ['all'],
                createdBy: 'system_root',
                grantedAt: data.createdAt || nowIso,
                createdAt: data.createdAt || nowIso,
                updatedAt: nowIso,
              }),
              { merge: true }
            ).catch(() => {});
          }

          // Sync Google photo/name back to Firestore in background without blocking sign-in
          if (
            (firebaseUser.photoURL && data.photoURL !== firebaseUser.photoURL) ||
            (firebaseUser.displayName && data.displayName !== firebaseUser.displayName)
          ) {
            void setDoc(
              userRef,
              cleanFirestorePayload({
                uid: firebaseUser.uid,
                photoURL: syncedPhotoURL,
                displayName: syncedDisplayName,
                updatedAt: new Date().toISOString(),
              }),
              { merge: true }
            ).catch((e: any) => {
              console.warn('Could not sync Google photo/name:', e?.code || 'sync-warning');
            });
          }

          // Enforce: User signs into the app they registered for
          if (!userIsAdmin && !userIsEducator) {
            if (fallbackService && userRegs.includes(fallbackService)) {
              setActiveService(fallbackService);
            } else if (userRegs.length > 0) {
              setActiveService(userRegs[0]);
            }
          } else if (fallbackService) {
            setActiveService(fallbackService);
          } else if (data.targetService && data.targetService !== 'all' && !activeService) {
            setActiveService(data.targetService as ServiceId);
          }

          return completeProfile;
        } else {
          // Also check admins and educators collections before determining initial role
          let adminRecordStatus: 'active' | 'suspended' | null = null;
          let isAdminDoc = isDefaultAdmin;
          let adminDocPlatforms: string[] | undefined = isDefaultAdmin ? ['all'] : undefined;
          let adminDocServices: (ServiceId | 'all')[] | undefined = isDefaultAdmin ? ['all'] : undefined;
          if (!isAdminDoc) {
            try {
              const adminSnap = await withTimeout(
                getDoc(doc(db, 'admins', firebaseUser.uid)),
                8500,
                'firestore/timeout'
              );
              if (adminSnap.exists()) {
                const adminData = adminSnap.data() as {
                  status?: string;
                  assignedPlatforms?: string[];
                  assignedServices?: (ServiceId | 'all')[];
                };
                if (adminData?.status === 'suspended') {
                  adminRecordStatus = 'suspended';
                  isAdminDoc = false;
                } else {
                  adminRecordStatus = 'active';
                  isAdminDoc = true;
                  adminDocPlatforms =
                    adminData?.assignedPlatforms && adminData.assignedPlatforms.length > 0
                      ? adminData.assignedPlatforms
                      : ['sportech-education'];
                  adminDocServices =
                    adminData?.assignedServices && adminData.assignedServices.length > 0
                      ? adminData.assignedServices
                      : undefined;
                }
              }
            } catch {}
          }

          if (adminRecordStatus === 'suspended' && !isDefaultAdmin) {
            setIsAdmin(false);
            setIsSuperAdmin(false);
            setIsEducator(false);
            const suspendedErr = new Error(
              'Your Administrator access has been suspended by the Overall Super Admin. Please contact the Super Admin for assistance.'
            );
            (suspendedErr as any).code = 'auth/admin-suspended';
            throw suspendedErr;
          }

          let isEduDoc = false;
          let educatorSuspended = false;
          let educatorDeleted = false;
          let eduLookupFailed = false;
          let eduDocServices: (ServiceId | 'all')[] | undefined;
          if (!isAdminDoc) {
            try {
              const eduRef = doc(db, 'educators', firebaseUser.uid);
              const eduSnap = await withTimeout(getDoc(eduRef), 8500, 'firestore/timeout');
              if (eduSnap.exists()) {
                const eduData = eduSnap.data() as Partial<EducatorAccount> & { status?: string };
                if ((eduData?.status as string) === 'deleted') {
                  educatorDeleted = true;
                } else if (eduData?.status === 'suspended') {
                  educatorSuspended = true;
                } else {
                  isEduDoc = true;
                  if (Array.isArray(eduData?.assignedServices) && eduData.assignedServices.length > 0) {
                    eduDocServices = eduData.assignedServices;
                  }
                }
              }
            } catch {
              eduLookupFailed = true;
            }
            if (
              !educatorDeleted &&
              !educatorSuspended &&
              !isEduDoc &&
              firebaseUser.email &&
              fallbackRole === 'educator'
            ) {
              try {
                const matchedEdu = await withTimeout(
                  educationService.findEducatorByEmail(firebaseUser.email, {
                    skipRemoteListIfUnauthorized: true,
                  }),
                  6000,
                  'firestore/timeout'
                );
                if (matchedEdu && (!matchedEdu.uid || matchedEdu.uid === firebaseUser.uid)) {
                  if ((matchedEdu.status as string) === 'deleted') {
                    educatorDeleted = true;
                  } else if (matchedEdu.status === 'suspended') {
                    educatorSuspended = true;
                  } else {
                    isEduDoc = true;
                    if (
                      Array.isArray(matchedEdu.assignedServices) &&
                      matchedEdu.assignedServices.length > 0
                    ) {
                      eduDocServices = matchedEdu.assignedServices;
                    }
                  }
                }
              } catch {
                eduLookupFailed = true;
              }
            }
          }
          if (educatorDeleted || (fallbackRole === 'educator' && !isAdminDoc && !isEduDoc && !educatorSuspended && !eduLookupFailed)) {
            setIsAdmin(false);
            setIsSuperAdmin(false);
            setIsEducator(false);
            setProfile(null);
            scrubSensitiveAuthStorage(firebaseUser.uid);
            const deletedEduErr = new Error(
              'No active Educator account exists for these credentials. This educator account may have been deleted by an Administrator.'
            );
            (deletedEduErr as any).code = 'auth/account-deleted';
            throw deletedEduErr;
          }
          if (educatorSuspended) {
            setIsAdmin(false);
            setIsSuperAdmin(false);
            setIsEducator(false);
            const suspendedEduErr = new Error(
              'Your Educator account has been suspended by an Administrator. Please contact administration for review.'
            );
            (suspendedEduErr as any).code = 'auth/account-suspended';
            throw suspendedEduErr;
          }

          // Create initial profile document — never grant admin purely from client fallbackRole
          const chosenRole: 'learner' | 'admin' | 'educator' = isAdminDoc
            ? 'admin'
            : isEduDoc
            ? 'educator'
            : 'learner';

          // Supabase with e-mail confirmation: the registration form's choices were saved with
          // the account at sign-up and are applied now, when the profile is first created.
          const registrationChoices = getSignUpChoices(firebaseUser);
          if (registrationChoices) {
            fallbackName = fallbackName || registrationChoices.name;
            fallbackService = fallbackService || (registrationChoices.service as ServiceId | undefined);
            fallbackCategory = fallbackCategory || registrationChoices.category;
            fallbackPlatform = fallbackPlatform || registrationChoices.targetPlatform;
          }

          const isStandalonePlatformSignup =
            fallbackPlatform === 'sportech-podcast' || fallbackPlatform === 'sportech-shop';
          const chosenService = fallbackService || 'code-academy';
          const initialRegs: ServiceId[] =
            chosenRole === 'admin' || chosenRole === 'educator'
              ? ['code-academy', 'athlete-education', 'coach-education', 'referees-academy']
              : isStandalonePlatformSignup
              ? []
              : [chosenService];
          const initialPlatforms: string[] =
            chosenRole === 'admin' || chosenRole === 'educator'
              ? ['sportech-education', 'sportech-podcast', 'sportech-shop']
              : [isStandalonePlatformSignup && fallbackPlatform ? fallbackPlatform : 'sportech-education'];

          const now = new Date();
          const profileData: Record<string, any> = {
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || fallbackName || firebaseUser.email?.split('@')[0] || 'Member',
            email: firebaseUser.email || '',
            photoURL: firebaseUser.photoURL || undefined,
            role: chosenRole,
            adminTier: isDefaultAdmin ? 'super_admin' : chosenRole === 'admin' ? 'admin' : undefined,
            targetService: chosenRole === 'educator' ? 'all' : isStandalonePlatformSignup ? undefined : chosenService,
            registeredServices: initialRegs,
            registeredPlatforms: initialPlatforms,
            learnerCategories: fallbackCategory || (chosenRole === 'educator' ? 'Overall Course Educator' : 'General Learner'),
            emailVerified: firebaseUser.emailVerified,
            createdAt: now.toISOString(),
            updatedAt: now.toISOString(),
          };

          if (isDefaultAdmin || chosenRole === 'admin') {
            profileData.adminService = chosenService;
            profileData.assignedPlatforms = isDefaultAdmin ? ['all'] : adminDocPlatforms || ['sportech-education'];
            if (adminDocServices) {
              profileData.assignedServices = adminDocServices;
            }
          } else if (chosenRole === 'educator') {
            profileData.adminService = 'all';
            if (eduDocServices) {
              profileData.assignedServices = eduDocServices;
            }
          }

          const newProfile = Object.fromEntries(
            Object.entries(profileData).filter(([_, v]) => v !== undefined)
          ) as UserProfile;

          // An admin account's profile is created by the super admin who grants it (the database
          // refuses a self-created admin profile), so only learners, educators and the super admin
          // save their first profile here (task 9.7).
          if (chosenRole !== 'admin' || isDefaultAdmin) {
            await withTimeout(setDoc(userRef, newProfile, { merge: true }), 9000, 'firestore/timeout').catch((writeErr: any) => {
              console.warn('Could not save the initial user profile:', writeErr?.code || 'write-warning');
            });
          }
          setProfile(newProfile);
          writeCachedUserProfile(newProfile);
          setIsAdmin(isDefaultAdmin || chosenRole === 'admin');
          setIsSuperAdmin(isDefaultAdmin);
          setIsEducator(chosenRole === 'educator');

          if (isDefaultAdmin || chosenRole === 'educator') {
            setActiveService(chosenService);
          } else {
            setActiveService(initialRegs[0]);
          }

          if (isDefaultAdmin) {
            const nowIso = now.toISOString();
            void setDoc(
              doc(db, 'admins', firebaseUser.uid),
              cleanFirestorePayload({
                id: firebaseUser.uid,
                uid: firebaseUser.uid,
                email: (firebaseUser.email || ADMIN_EMAIL).toLowerCase().trim(),
                displayName: newProfile.displayName,
                title: 'Overall Super Administrator',
                adminTier: 'super_admin',
                status: 'active',
                assignedServices: ['all'],
                assignedPlatforms: ['all'],
                createdBy: 'system_root',
                grantedAt: nowIso,
                createdAt: nowIso,
                updatedAt: nowIso,
              }),
              { merge: true }
            ).catch((e: any) => {
              console.warn('Could not record admin doc:', e?.code || 'write-warning');
            });
          }

          return newProfile;
        }
      } catch (err: any) {
        if (
          err?.code === 'auth/admin-suspended' ||
          err?.code === 'auth/account-suspended' ||
          err?.code === 'auth/account-deleted'
        ) {
          throw err;
        }
        if (isOfflineOrUnavailableError(err)) {
          console.warn('Server temporarily slow or offline while fetching profile; using cached/fallback profile.');
        } else {
          console.warn('Could not fetch/create user profile; using cached/fallback profile:', err?.code || 'profile-fallback');
        }

        const cachedProfile = readCachedUserProfile(firebaseUser.uid);
        if (cachedProfile) {
          if (cachedProfile.status === 'deleted' || cachedProfile.role === 'revoked') {
            scrubSensitiveAuthStorage(firebaseUser.uid);
            const deletedCachedErr = new Error(
              'This account has been deleted by an Administrator and can no longer be accessed.'
            );
            (deletedCachedErr as any).code = 'auth/account-deleted';
            throw deletedCachedErr;
          }
          const cachedIsAdmin = isDefaultAdmin || cachedProfile.role === 'admin';
          const cachedIsEducator = !cachedIsAdmin && cachedProfile.role === 'educator';
          const isStandaloneFallback =
            fallbackPlatform === 'sportech-podcast' || fallbackPlatform === 'sportech-shop';
          const cachedRegs =
            cachedProfile.registeredServices && cachedProfile.registeredServices.length > 0
              ? cachedProfile.registeredServices
              : cachedIsAdmin || cachedIsEducator
              ? (['code-academy', 'athlete-education', 'coach-education', 'referees-academy'] as ServiceId[])
              : isStandaloneFallback
              ? ([] as ServiceId[])
              : ([fallbackService || 'code-academy'] as ServiceId[]);
          const cachedPlatforms = Array.from(
            new Set([
              ...(cachedProfile.registeredPlatforms || []),
              ...(cachedIsAdmin || cachedIsEducator
                ? ['sportech-education', 'sportech-podcast', 'sportech-shop']
                : [isStandaloneFallback && fallbackPlatform ? fallbackPlatform : 'sportech-education']),
            ])
          );

          const hydratedCached: UserProfile = {
            ...cachedProfile,
            photoURL: firebaseUser.photoURL || cachedProfile.photoURL,
            displayName: firebaseUser.displayName || cachedProfile.displayName || fallbackName || 'Member',
            registeredServices: cachedRegs,
            registeredPlatforms: cachedPlatforms,
          };
          setProfile(hydratedCached);
          setIsAdmin(cachedIsAdmin);
          setIsSuperAdmin(isDefaultAdmin);
          setIsEducator(cachedIsEducator);
          if (fallbackService && (cachedIsAdmin || cachedIsEducator || cachedRegs.includes(fallbackService))) {
            setActiveService(fallbackService);
          } else if (cachedRegs.length > 0) {
            setActiveService(cachedRegs[0]);
          }
          return hydratedCached;
        }

        if (fallbackRole === 'educator' && !isDefaultAdmin) {
          scrubSensitiveAuthStorage(firebaseUser.uid);
          const unverifiedEduErr = new Error(
            'Unable to verify an active Educator account. If your educator account was deleted, contact an Administrator.'
          );
          (unverifiedEduErr as any).code = 'auth/account-deleted';
          throw unverifiedEduErr;
        }

        const chosenRole = isDefaultAdmin ? 'admin' : 'learner';
        const isStandaloneFallback =
          fallbackPlatform === 'sportech-podcast' || fallbackPlatform === 'sportech-shop';
        const fallbackTarget = isStandaloneFallback ? undefined : (fallbackService || 'code-academy');
        const fallbackRegs: ServiceId[] = isDefaultAdmin
          ? ['code-academy', 'athlete-education', 'coach-education', 'referees-academy']
          : isStandaloneFallback
          ? []
          : [fallbackService || 'code-academy'];
        const fallbackPlatforms: string[] = isDefaultAdmin
          ? ['sportech-education', 'sportech-podcast', 'sportech-shop']
          : [isStandaloneFallback && fallbackPlatform ? fallbackPlatform : 'sportech-education'];

        const fallbackProf: UserProfile = {
          uid: firebaseUser.uid,
          displayName: firebaseUser.displayName || fallbackName || firebaseUser.email?.split('@')[0] || 'Member',
          email: firebaseUser.email || '',
          photoURL: firebaseUser.photoURL || undefined,
          role: chosenRole,
          adminTier: isDefaultAdmin ? 'super_admin' : undefined,
          targetService: fallbackTarget,
          registeredServices: fallbackRegs,
          registeredPlatforms: fallbackPlatforms,
          learnerCategories: fallbackCategory || 'General Member',
        };
        setProfile(fallbackProf);
        setIsAdmin(isDefaultAdmin);
        setIsSuperAdmin(isDefaultAdmin);
        setIsEducator(false);
        if (fallbackRegs.length > 0) {
          setActiveService(fallbackRegs[0]);
        }
        return fallbackProf;
      }
    };

    const fetchPromise = runFetch().finally(() => {
      if (inFlightProfileFetches.current.get(firebaseUser.uid) === fetchPromise) {
        inFlightProfileFetches.current.delete(firebaseUser.uid);
      }
    });
    inFlightProfileFetches.current.set(firebaseUser.uid, fetchPromise);
    return fetchPromise;
  };

  useEffect(() => {
    const authBootWatchdog = setTimeout(() => {
      setLoading(false);
    }, 5000);

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      clearTimeout(authBootWatchdog);
      if (activeAuthFlowsRef.current > 0) {
        setLoading(false);
        return;
      }
      setUser(currentUser);
      setEmailVerified(Boolean(currentUser?.emailVerified));
      if (currentUser) {
        try {
          await fetchProfile(currentUser);
        } catch (err: any) {
          if (
            err?.code === 'auth/admin-suspended' ||
            err?.code === 'auth/account-suspended' ||
            err?.code === 'auth/account-deleted'
          ) {
            await signOut(auth).catch(() => {});
            scrubSensitiveAuthStorage(currentUser.uid);
            setUser(null);
            setProfile(null);
            setIsAdmin(false);
            setIsSuperAdmin(false);
            setIsEducator(false);
            setEmailVerified(false);
            setLogoutReason(
              err?.code === 'auth/account-deleted'
                ? 'Your account has been removed by an Administrator and can no longer be accessed.'
                : 'Your account is currently suspended.'
            );
          }
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
        setIsSuperAdmin(false);
        setIsEducator(false);
        setEmailVerified(false);
        sessionPasswordChangedAtRef.current = null;
      }
      setLoading(false);
    });

    const handleOnline = () => {
      if (auth.currentUser) {
        fetchProfile(auth.currentUser).catch((err: any) => {
          console.warn('Could not refresh profile after reconnecting:', err?.code || 'reconnect-warning');
        });
      }
    };
    window.addEventListener('online', handleOnline);

    return () => {
      clearTimeout(authBootWatchdog);
      unsubscribe();
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Session security: activity inactivity timeout, periodic token revocation check & cross-tab signout sync
  useEffect(() => {
    if (!user || typeof window === 'undefined') {
      setSessionWarningSecondsRemaining(null);
      return;
    }

    lastActivityAtRef.current = Date.now();
    let lastTouchAt = 0;
    const markActive = () => {
      const now = Date.now();
      if (now - lastTouchAt > 2000) {
        lastTouchAt = now;
        lastActivityAtRef.current = now;
        setSessionWarningSecondsRemaining(null);
      }
    };

    const activityEvents = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'focus'] as const;
    activityEvents.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));

    const idleThresholdMs = isAdmin || isEducator ? IDLE_TIMEOUT_PRIVILEGED_MS : IDLE_TIMEOUT_LEARNER_MS;

    const idleTimer = setInterval(() => {
      const idleMs = Date.now() - lastActivityAtRef.current;
      if (idleMs >= idleThresholdMs) {
        setSessionWarningSecondsRemaining(null);
        emitAuthSecurityEvent('session_inactivity_timeout', 'low', { uid: user.uid, role: isAdmin ? 'admin' : isEducator ? 'educator' : 'learner' });
        void logout({
          redirectToLanding: true,
          reason: 'Signed out automatically after a period of inactivity to protect your account.',
        });
      } else if (idleMs >= idleThresholdMs - IDLE_WARNING_LEAD_MS) {
        setSessionWarningSecondsRemaining(Math.max(1, Math.ceil((idleThresholdMs - idleMs) / 1000)));
      } else {
        setSessionWarningSecondsRemaining(null);
      }
    }, 15_000);

    // Periodic server token & revocation validation (detects deleted/disabled/suspended users or password change across sessions)
    const tokenRefreshTimer = setInterval(async () => {
      const current = auth.currentUser;
      if (!current) return;
      try {
        await current.getIdTokenResult(true);
        const snap = await getDoc(doc(db, 'users', current.uid)).catch(() => null);
        if (snap && snap.exists()) {
          const uData = snap.data() as UserProfile;
          if (uData.status === 'deleted' || uData.role === 'revoked') {
            await logout({
              redirectToLanding: true,
              reason: 'Your account has been removed by an Administrator. Session ended.',
            });
            return;
          }
          if (uData.status === 'suspended') {
            await logout({
              redirectToLanding: true,
              reason: 'Your account has been suspended. Session ended.',
            });
            return;
          }
          if (
            uData.passwordChangedAt &&
            sessionPasswordChangedAtRef.current &&
            uData.passwordChangedAt !== sessionPasswordChangedAtRef.current
          ) {
            await logout({
              redirectToLanding: true,
              reason: 'Your password was updated from another session. Please sign in again.',
            });
            return;
          }
        }
        if (isEducator && !isAdmin) {
          const eduSnap = await getDoc(doc(db, 'educators', current.uid)).catch(() => null);
          if (eduSnap) {
            const eduStatus = eduSnap.exists() ? (eduSnap.data() as { status?: string })?.status : undefined;
            let activeViaEmail = false;
            if (!eduSnap.exists() && current.email) {
              const matched = await educationService
                .findEducatorByEmail(current.email, { skipRemoteListIfUnauthorized: true })
                .catch(() => null);
              activeViaEmail = Boolean(matched && matched.status !== 'suspended' && (matched.status as string) !== 'deleted');
            }
            if (
              (!eduSnap.exists() && !activeViaEmail) ||
              eduStatus === 'suspended' ||
              eduStatus === 'deleted'
            ) {
              await logout({
                redirectToLanding: true,
                reason:
                  eduStatus === 'suspended'
                    ? 'Your Educator account has been suspended. Session ended.'
                    : 'Your Educator account has been removed by an Administrator. Session ended.',
              });
              return;
            }
          }
        }
      } catch (err: any) {
        const code = String(err?.code || '').toLowerCase();
        if (
          code.includes('user-token-expired') ||
          code.includes('user-disabled') ||
          code.includes('user-not-found') ||
          code.includes('invalid-user-token')
        ) {
          await logout({
            redirectToLanding: true,
            reason: 'Your session expired or was revoked. Please sign in again.',
          });
        }
      }
    }, TOKEN_REFRESH_INTERVAL_MS);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(AUTH_SYNC_CHANNEL);
        channel.onmessage = (event) => {
          if (event?.data?.type === 'SIGNED_OUT') {
            void logout({
              redirectToLanding: true,
              reason: event.data.reason || 'Signed out in another browser tab.',
            });
          }
        };
      }
    } catch {
      // Ignore BroadcastChannel unavailability
    }

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === AUTH_SYNC_KEY && e.newValue) {
        try {
          const payload = JSON.parse(e.newValue) as { type?: string; reason?: string };
          if (payload.type === 'SIGNED_OUT') {
            void logout({
              redirectToLanding: true,
              reason: payload.reason || 'Signed out in another browser tab.',
            });
          }
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorageSync);

    return () => {
      activityEvents.forEach((ev) => window.removeEventListener(ev, markActive));
      clearInterval(idleTimer);
      clearInterval(tokenRefreshTimer);
      window.removeEventListener('storage', handleStorageSync);
      channel?.close();
    };
  }, [user?.uid, isAdmin, isEducator]);

  const extendSession = () => {
    lastActivityAtRef.current = Date.now();
    setSessionWarningSecondsRemaining(null);
  };

  const clearLogoutReason = () => {
    setLogoutReason(null);
  };

  const getAppDisplayName = (s?: string | null) => {
    if (s === 'code-academy') return 'Sportech Code Academy';
    if (s === 'athlete-education') return 'Sportech Athlete Academy';
    if (s === 'coach-education') return 'Sportech Coaches Academy';
    if (s === 'referees-academy') return 'Sportech Referees Academy';
    if (s === 'sportech-podcast' || s === 'svc-sportech-podcast') return 'Sportech Podcast';
    if (s === 'sportech-shop' || s === 'svc-sportech-shop') return 'Sportech Shop';
    if (s === 'sportech-education' || s === 'svc-sportech-education') return 'Sportech Education';
    return s || 'Sportech Education';
  };

  const finalizeAuthenticatedSession = async (
    authUser: User,
    ctx: PendingMfaAuthContext,
    educatorNameHint?: string
  ): Promise<UserProfile> => {
    const requestedPrivilege = ctx.requestedPrivilege;
    const service = ctx.service;
    const targetPlatform = ctx.targetPlatform;
    const adminPlatform = ctx.adminPlatform;
    const allowRegisterForNewApp = Boolean(ctx.allowRegisterForNewApp);

    // Pre-verify Admin authorization when Google Sign-In or Admin session targets Admin
    if (requestedPrivilege === 'admin') {
      const isRoot =
        Boolean(authUser.emailVerified) &&
        authUser.email?.toLowerCase().trim() === ADMIN_EMAIL.toLowerCase();
      if (!isRoot) {
        let adminDocActive = false;
        let adminSuspended = false;
        let adminLookupError: unknown = null;
        try {
          const adminSnap = await withTimeout(
            getDoc(doc(db, 'admins', authUser.uid)),
            8500,
            'firestore/timeout'
          );
          if (adminSnap.exists()) {
            const status = (adminSnap.data() as { status?: string })?.status;
            if (status === 'suspended') {
              adminSuspended = true;
            } else {
              adminDocActive = true;
            }
          }
        } catch (lookupErr) {
          adminLookupError = lookupErr;
          const cachedAdmin = readCachedUserProfile(authUser.uid);
          if (cachedAdmin && cachedAdmin.role === 'admin') {
            adminDocActive = true;
          }
        }

        if (adminSuspended) {
          await signOut(auth).catch(() => {});
          setUser(null);
          setProfile(null);
          setIsAdmin(false);
          setIsSuperAdmin(false);
          setIsEducator(false);
          setEmailVerified(false);
          const suspendedErr = new Error(
            'Your Administrator account has been suspended by the Overall Super Admin. Please contact the Super Admin.'
          );
          (suspendedErr as any).code = 'auth/admin-suspended';
          throw suspendedErr;
        }

        if (!adminDocActive) {
          await signOut(auth).catch(() => {});
          setUser(null);
          setProfile(null);
          setIsAdmin(false);
          setIsSuperAdmin(false);
          setIsEducator(false);
          setEmailVerified(false);
          if (adminLookupError) {
            throw adminLookupError;
          }
          const unauthErr = new Error(
            'This account is not authorized as an Administrator. Only accounts provisioned by the Overall Super Admin can access the Admin Console.'
          );
          (unauthErr as any).code = 'auth/admin-unauthorized';
          throw unauthErr;
        }
      }
    }

    let prof: UserProfile;
    try {
      prof = await fetchProfile(
        authUser,
        educatorNameHint,
        service,
        requestedPrivilege,
        undefined,
        targetPlatform
      );
    } catch (fetchErr: any) {
      await signOut(auth).catch(() => {});
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
      setIsSuperAdmin(false);
      setIsEducator(false);
      setEmailVerified(false);
      throw fetchErr;
    }

    const actualPrivilege = normalizePrivilege(prof.role, authUser.email);

    if (actualPrivilege !== requestedPrivilege) {
      await signOut(auth).catch(() => {});
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
      setIsSuperAdmin(false);
      setIsEducator(false);
      setEmailVerified(false);
      if (requestedPrivilege === 'admin') {
        const unauthErr = new Error(
          'This account does not have Administrator privileges. Admin accounts are issued exclusively by the Overall Super Admin.'
        );
        (unauthErr as any).code = 'auth/admin-unauthorized';
        throw unauthErr;
      }
      throw buildPrivilegeConflictError(actualPrivilege, requestedPrivilege, authUser.email);
    }

    if (
      actualPrivilege === 'learner' &&
      (targetPlatform === 'sportech-podcast' || targetPlatform === 'sportech-shop')
    ) {
      const platformLabel = targetPlatform === 'sportech-shop' ? 'Sportech Shop' : 'Sportech Podcast';
      const userPlatforms = prof.registeredPlatforms || [];
      if (!userPlatforms.includes(targetPlatform)) {
        if (allowRegisterForNewApp) {
          const updatedPlatforms = Array.from(new Set([...userPlatforms, targetPlatform]));
          await withTimeout(
            setDoc(
              doc(db, 'users', authUser.uid),
              cleanFirestorePayload({
                uid: authUser.uid,
                email: authUser.email || prof.email || '',
                role: 'learner',
                registeredPlatforms: updatedPlatforms,
                updatedAt: new Date().toISOString(),
              }),
              { merge: true }
            ),
            8000,
            'firestore/timeout'
          ).catch(() => {});
          const updatedProf = { ...prof, registeredPlatforms: updatedPlatforms };
          prof = updatedProf;
          setProfile(updatedProf);
          writeCachedUserProfile(updatedProf);
        } else {
          await signOut(auth).catch(() => {});
          setUser(null);
          setProfile(null);
          setEmailVerified(false);

          const registeredNames =
            (prof.registeredServices || []).map(getAppDisplayName).join(', ') ||
            (userPlatforms.includes('sportech-podcast')
              ? 'Sportech Podcast'
              : userPlatforms.includes('sportech-shop')
              ? 'Sportech Shop'
              : 'Sportech Education');
          const notRegErr = new Error(
            `Your account is registered for ${registeredNames}, but has not been activated for ${platformLabel} yet. Click Register below to unlock ${platformLabel}.`
          );
          (notRegErr as any).code = 'auth/app-not-registered';
          (notRegErr as any).targetService = service || 'code-academy';
          (notRegErr as any).targetPlatform = targetPlatform;
          (notRegErr as any).targetName = platformLabel;
          (notRegErr as any).registeredServices = prof.registeredServices || [];
          (notRegErr as any).registeredNames = registeredNames;
          (notRegErr as any).email = authUser.email;
          throw notRegErr;
        }
      }
    } else if (actualPrivilege === 'learner' && service) {
      const userServices = prof.registeredServices || [];
      const isRegisteredForThisApp =
        userServices.includes(service) || prof.targetService === 'all' || prof.targetService === service;

      if (!isRegisteredForThisApp) {
        if (allowRegisterForNewApp) {
          const updatedServices: ServiceId[] = Array.from(new Set([...userServices, service]));
          const updatedPlatforms = Array.from(
            new Set([...(prof.registeredPlatforms || []), 'sportech-education'])
          );
          await withTimeout(
            setDoc(
              doc(db, 'users', authUser.uid),
              cleanFirestorePayload({
                uid: authUser.uid,
                email: authUser.email || prof.email || '',
                role: 'learner',
                registeredServices: updatedServices,
                registeredPlatforms: updatedPlatforms,
                targetService: service,
                updatedAt: new Date().toISOString(),
              }),
              { merge: true }
            ),
            8000,
            'firestore/timeout'
          ).catch(() => {});
          const updatedProf = {
            ...prof,
            registeredServices: updatedServices,
            registeredPlatforms: updatedPlatforms,
            targetService: service,
          };
          prof = updatedProf;
          setProfile(updatedProf);
          writeCachedUserProfile(updatedProf);
        } else {
          await signOut(auth).catch(() => {});
          setUser(null);
          setProfile(null);
          setEmailVerified(false);

          const registeredNames =
            userServices.map(getAppDisplayName).join(', ') ||
            (prof.registeredPlatforms?.includes('sportech-podcast')
              ? 'Sportech Podcast'
              : prof.registeredPlatforms?.includes('sportech-shop')
              ? 'Sportech Shop'
              : 'another application');
          const targetName = getAppDisplayName(service);

          const notRegErr = new Error(
            `Your login details exist, but your account is registered for ${registeredNames}. You have not yet registered for ${targetName}. Please register for ${targetName} first before signing into it.`
          );
          (notRegErr as any).code = 'auth/app-not-registered';
          (notRegErr as any).targetService = service;
          (notRegErr as any).targetName = targetName;
          (notRegErr as any).registeredServices = userServices;
          (notRegErr as any).registeredNames = registeredNames;
          (notRegErr as any).email = authUser.email;
          throw notRegErr;
        }
      }
    }

    if (actualPrivilege === 'admin') {
      const isRootAdmin =
        Boolean(authUser.emailVerified) &&
        (authUser.email || '').toLowerCase().trim() === ADMIN_EMAIL.toLowerCase();
      const allowedPlatforms =
        prof.assignedPlatforms && prof.assignedPlatforms.length > 0
          ? prof.assignedPlatforms
          : isRootAdmin
          ? ['all']
          : ['sportech-education'];
      const chosenPlatform =
        adminPlatform || (allowedPlatforms.includes('all') ? 'sportech-education' : allowedPlatforms[0]);

      if (!isRootAdmin && !allowedPlatforms.includes('all') && !allowedPlatforms.includes(chosenPlatform)) {
        await signOut(auth).catch(() => {});
        setUser(null);
        setProfile(null);
        setIsAdmin(false);
        setIsSuperAdmin(false);
        setIsEducator(false);
        setEmailVerified(false);
        const allowedNames = allowedPlatforms.map(getPlatformDisplayName).join(', ');
        const targetPlatformName = getPlatformDisplayName(chosenPlatform);
        const platErr = new Error(
          `Your Administrator credentials are scoped to ${allowedNames} and do not grant admin access to ${targetPlatformName}. Please select your authorized platform or contact the Overall Super Admin.`
        );
        (platErr as any).code = 'auth/admin-platform-unauthorized';
        throw platErr;
      }
      setActiveAdminPlatform(chosenPlatform);
    }

    const nowIso = new Date().toISOString();
    lastActivityAtRef.current = Date.now();
    sessionPasswordChangedAtRef.current = prof.passwordChangedAt || null;
    setLogoutReason(null);
    setUser(authUser);
    setEmailVerified(Boolean(authUser.emailVerified));
    if (service && targetPlatform !== 'sportech-podcast' && targetPlatform !== 'sportech-shop') {
      setActiveService(service);
    }

    if (authUser.emailVerified) {
      await authUser.getIdToken(true).catch(() => {});
    }

    // Update only: never creates a profile row (task 9.7).
    void updateDoc(
      doc(db, 'users', authUser.uid),
      cleanFirestorePayload({
        lastSecuritySignInAt: nowIso,
        mfaEnrolled: Boolean(prof.mfaEnrolled),
        emailVerified: Boolean(authUser.emailVerified),
      })
    ).catch(() => {});

    emitAuthSecurityEvent('signin_success', 'low', {
      uid: authUser.uid,
      role: actualPrivilege,
      mfaEnrolled: Boolean(prof.mfaEnrolled),
    });

    return prof;
  };

  const cancelMfaChallenge = () => {
    pendingMfaResolverRef.current = null;
    pendingMfaContextRef.current = null;
    setMfaChallenge(null);
  };

  const completeMfaSignIn = async (verificationCode: string): Promise<UserProfile | null> => {
    const resolver = pendingMfaResolverRef.current;
    const ctx = pendingMfaContextRef.current;
    if (!resolver || !ctx) {
      const expiredErr = new Error('Your multi-factor authentication challenge expired. Please sign in again.');
      (expiredErr as any).code = 'auth/code-expired';
      throw expiredErr;
    }

    const cleanCode = verificationCode.replace(/\s+/g, '').trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      const formatErr = new Error('Please enter the 6-digit verification code from your authenticator app.');
      (formatErr as any).code = 'auth/invalid-verification-code';
      throw formatErr;
    }

    const throttleId = ctx.rawInput || mfaChallenge?.emailHint || 'mfa-user';
    const localThrottle = checkAuthThrottleStatus('mfa', throttleId);
    if (!localThrottle.allowed) {
      const rateErr = new Error(
        `Too many verification code attempts. Please wait ${localThrottle.retryAfterSeconds} seconds and try again.`
      );
      (rateErr as any).code = 'auth/rate-limited';
      (rateErr as any).retryAfterSeconds = localThrottle.retryAfterSeconds;
      throw rateErr;
    }
    await notifyServerSecurityCheck('mfa', throttleId, 'attempt');

    activeAuthFlowsRef.current += 1;
    try {
      const totpHint = resolver.hints.find((h) => h.factorId === TotpMultiFactorGenerator.FACTOR_ID);
      if (!totpHint) {
        const unsupportedErr = new Error('No supported TOTP authenticator factor is enrolled for this account.');
        (unsupportedErr as any).code = 'auth/operation-not-allowed';
        throw unsupportedErr;
      }

      const assertion = TotpMultiFactorGenerator.assertionForSignIn(totpHint.uid, cleanCode);
      const cred = await withTimeout(
        resolver.resolveSignIn(assertion),
        15000,
        'auth/network-timeout',
        'Timed out verifying your 2FA code. Please try again.'
      );

      clearAuthThrottleOnSuccess('mfa', throttleId);
      clearAuthThrottleOnSuccess('signin', throttleId);
      await notifyServerSecurityCheck('mfa', throttleId, 'success').catch(() => {});

      pendingMfaResolverRef.current = null;
      pendingMfaContextRef.current = null;
      setMfaChallenge(null);

      return await finalizeAuthenticatedSession(cred.user, ctx, ctx.educatorDisplayName);
    } catch (err: any) {
      recordAuthAttemptFailure('mfa', throttleId);
      await notifyServerSecurityCheck('mfa', throttleId, 'failure').catch(() => {});
      emitAuthSecurityEvent('mfa_signin_failure', 'medium', {
        code: String(err?.code || 'unknown'),
      });
      throw err;
    } finally {
      activeAuthFlowsRef.current = Math.max(0, activeAuthFlowsRef.current - 1);
    }
  };

  const getEnrolledMfaFactors = (): MfaFactorSummary[] => {
    const current = auth.currentUser;
    if (!current) return [];
    try {
      return multiFactor(current).enrolledFactors.map((f) => ({
        uid: f.uid,
        factorId: f.factorId,
        displayName: f.displayName,
        enrollmentTime: f.enrollmentTime,
      }));
    } catch {
      return [];
    }
  };

  const startTotpEnrollment = async (): Promise<{ secretKey: string; qrCodeUrl: string }> => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('You must be signed in to enable Two-Factor Authentication.');
    }
    const mfaUser = multiFactor(current);
    const mfaSession = await mfaUser.getSession();
    const secret = await TotpMultiFactorGenerator.generateSecret(mfaSession);
    pendingTotpSecretRef.current = secret;
    const otpAuthUri = secret.generateQrCodeUrl(
      current.email || current.uid,
      'Sportech Innovations'
    );
    const qrCodeUrl = await QRCode.toDataURL(otpAuthUri, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'M',
    });
    return {
      secretKey: secret.secretKey,
      qrCodeUrl,
    };
  };

  const completeTotpEnrollment = async (
    verificationCode: string,
    displayName = 'Authenticator App'
  ): Promise<void> => {
    const current = auth.currentUser;
    const secret = pendingTotpSecretRef.current;
    if (!current || !secret) {
      throw new Error('2FA setup session expired. Click "Enable 2FA" again to generate a fresh QR code.');
    }
    const cleanCode = verificationCode.replace(/\s+/g, '').trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      const err = new Error('Please enter the 6-digit code shown in your authenticator app.');
      (err as any).code = 'auth/invalid-verification-code';
      throw err;
    }
    const cleanFactorName = sanitizeDisplayNameInput(displayName).cleaned || 'Authenticator App';
    const assertion = TotpMultiFactorGenerator.assertionForEnrollment(secret, cleanCode);
    await multiFactor(current).enroll(assertion, cleanFactorName);
    pendingTotpSecretRef.current = null;

    const nowIso = new Date().toISOString();
    await setDoc(
      doc(db, 'users', current.uid),
      cleanFirestorePayload({ mfaEnrolled: true, updatedAt: nowIso }),
      { merge: true }
    ).catch(() => {});
    if (isAdmin) {
      await setDoc(
        doc(db, 'admins', current.uid),
        cleanFirestorePayload({ mfaEnrolled: true, updatedAt: nowIso }),
        { merge: true }
      ).catch(() => {});
    }
    setProfile((prev) => (prev ? { ...prev, mfaEnrolled: true } : prev));
    emitAuthSecurityEvent('mfa_enrolled', 'low', { uid: current.uid });
  };

  const unenrollMfaFactor = async (factorUid: string): Promise<void> => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('You must be signed in to manage Two-Factor Authentication.');
    }
    await multiFactor(current).unenroll(factorUid);
    const remaining = getEnrolledMfaFactors().length;
    const nowIso = new Date().toISOString();
    const stillEnrolled = remaining > 0;
    await setDoc(
      doc(db, 'users', current.uid),
      cleanFirestorePayload({ mfaEnrolled: stillEnrolled, updatedAt: nowIso }),
      { merge: true }
    ).catch(() => {});
    if (isAdmin) {
      await setDoc(
        doc(db, 'admins', current.uid),
        cleanFirestorePayload({ mfaEnrolled: stillEnrolled, updatedAt: nowIso }),
        { merge: true }
      ).catch(() => {});
    }
    setProfile((prev) => (prev ? { ...prev, mfaEnrolled: stillEnrolled } : prev));
    emitAuthSecurityEvent('mfa_unenrolled', 'medium', { uid: current.uid });
  };

  const reauthenticateUser = async (currentPassword?: string): Promise<void> => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('No active user session found.');
    }
    const hasPasswordProvider = current.providerData.some((p) => p.providerId === 'password');
    const hasGoogleProvider = current.providerData.some((p) => p.providerId === 'google.com');

    if (hasPasswordProvider && current.email) {
      if (!currentPassword) {
        const err = new Error('Please enter your current password to verify this sensitive action.');
        (err as any).code = 'auth/requires-recent-login';
        throw err;
      }
      const cred = EmailAuthProvider.credential(current.email, currentPassword);
      await reauthenticateWithCredential(current, cred);
      return;
    }

    if (hasGoogleProvider) {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await reauthenticateWithPopup(current, provider);
      return;
    }

    const err = new Error('Please sign out and sign back in to verify your identity.');
    (err as any).code = 'auth/requires-recent-login';
    throw err;
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<void> => {
    const current = auth.currentUser;
    if (!current || !current.email) {
      throw new Error('Password changes are only available for email/password accounts signed in right now.');
    }
    const strength = validateStrongPassword(newPassword, [
      current.email,
      profile?.username || '',
      profile?.displayName || '',
    ]);
    if (!strength.valid) {
      const weakErr = new Error(strength.errors[0] || 'Please choose a stronger password.');
      (weakErr as any).code = 'auth/weak-password';
      throw weakErr;
    }

    // Preserve browser transient user activation if reauthentication launches a Google popup
    void notifyServerSecurityCheck('password_change', current.email, 'attempt').catch(() => {});
    await reauthenticateUser(currentPassword);
    await updatePassword(current, newPassword);

    const nowIso = new Date().toISOString();
    sessionPasswordChangedAtRef.current = nowIso;
    await setDoc(
      doc(db, 'users', current.uid),
      cleanFirestorePayload({
        uid: current.uid,
        passwordChangedAt: nowIso,
        updatedAt: nowIso,
      }),
      { merge: true }
    ).catch(() => {});

    await notifyServerSecurityCheck('password_change', current.email, 'success').catch(() => {});
    emitAuthSecurityEvent('password_changed', 'low', { uid: current.uid });
  };

  const deleteOwnAccount = async (currentPassword?: string): Promise<void> => {
    const current = auth.currentUser;
    if (!current) {
      throw new Error('You must be signed in to delete your account.');
    }
    const cleanEmail = (current.email || '').toLowerCase().trim();
    if (cleanEmail === ADMIN_EMAIL.toLowerCase()) {
      const rootErr = new Error(
        'The Overall Super Admin root account cannot be self-deleted from this portal.'
      );
      (rootErr as any).code = 'auth/protected-root-account';
      throw rootErr;
    }

    await reauthenticateUser(currentPassword);

    const targetUid = current.uid;
    if (isEducator && !isSuperAdmin) {
      const cleanEduUsername = (profile?.username || '').toLowerCase().trim();
      if (cleanEduUsername) {
        await deleteDoc(doc(db, 'educator_usernames', cleanEduUsername)).catch(() => {});
      }
      await deleteDoc(doc(db, 'educators', targetUid)).catch(() => {});
    }
    if (!isSuperAdmin) {
      await deleteDoc(doc(db, 'users', targetUid)).catch(() => {});
    }
    await deleteUser(current);

    emitAuthSecurityEvent('account_deleted_by_user', 'medium', { uid: targetUid });
    scrubSensitiveAuthStorage(targetUid);
    if (typeof window !== 'undefined') {
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
          ch.postMessage({ type: 'SIGNED_OUT', reason: 'Your account has been permanently deleted.' });
          ch.close();
        }
      } catch {}
    }
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setIsEducator(false);
    setEmailVerified(false);
    setActiveService(null);
    setLogoutReason('Your account has been permanently deleted.');
  };

  const signInWithGoogle = async (
    service?: ServiceId,
    asAdmin?: boolean,
    allowRegisterForNewApp: boolean = false,
    adminPlatform?: string,
    targetPlatform?: string
  ) => {
    const requestedPrivilege: AccountPrivilege = asAdmin ? 'admin' : 'learner';
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const previousUid = auth.currentUser?.uid || null;

    // Preserve transient user activation: fire security check non-blocking so signInWithPopup
    // runs synchronously inside the user's click gesture without browser popup blocking.
    void notifyServerSecurityCheck('signin', 'google-oauth', 'attempt').catch(() => {});

    if (AUTH_USES_REDIRECT) {
      // Supabase: the page goes to Google and comes back; remember what this sign-in was for.
      const redirectCtx: PendingMfaAuthContext = {
        service,
        asAdmin,
        adminPlatform,
        targetPlatform,
        allowRegisterForNewApp,
        requestedPrivilege,
        rawInput: 'google-oauth',
      };
      safeStorageSet(GOOGLE_REDIRECT_CONTEXT_KEY, JSON.stringify(redirectCtx));
    }

    activeAuthFlowsRef.current += 1;
    try {
      let signedInUser: User | null = null;
      try {
        const result = await withTimeout(
          signInWithPopup(auth, provider),
          90000,
          'auth/popup-timeout',
          'Google Sign-In popup timed out waiting for browser response. Ensure popups are allowed and this domain is allowed in Supabase Authentication settings.'
        );
        signedInUser = result.user;
      } catch (popupErr: any) {
        if (popupErr?.code === 'auth/multi-factor-auth-required') {
          const resolver = getMultiFactorResolver(auth, popupErr);
          pendingMfaResolverRef.current = resolver;
          pendingMfaContextRef.current = {
            service,
            asAdmin,
            adminPlatform,
            targetPlatform,
            allowRegisterForNewApp,
            requestedPrivilege,
            rawInput: 'google-oauth',
          };
          setMfaChallenge({
            emailHint: undefined,
            factorLabels: resolver.hints.map((h) => h.displayName || 'Authenticator App'),
          });
          throw popupErr;
        }
        if (
          popupErr?.code === 'auth/popup-timeout' &&
          auth.currentUser &&
          auth.currentUser.uid !== previousUid
        ) {
          signedInUser = auth.currentUser;
        } else {
          throw popupErr;
        }
      }

      if (signedInUser) {
        await finalizeAuthenticatedSession(signedInUser, {
          service,
          asAdmin,
          adminPlatform,
          targetPlatform,
          allowRegisterForNewApp,
          requestedPrivilege,
          rawInput: signedInUser.email || 'google-oauth',
        });
        await notifyServerSecurityCheck('signin', signedInUser.email || 'google-oauth', 'success').catch(() => {});
      }
    } finally {
      activeAuthFlowsRef.current = Math.max(0, activeAuthFlowsRef.current - 1);
    }
  };

  // Supabase only: finish a Google sign-in when the browser returns from Google.
  useEffect(() => {
    if (!AUTH_USES_REDIRECT) return;
    const rawCtx = safeStorageGet(GOOGLE_REDIRECT_CONTEXT_KEY);
    if (!rawCtx) return;
    const ctx = safeParseJson<PendingMfaAuthContext>(rawCtx, {
      requestedPrivilege: 'learner',
      rawInput: 'google-oauth',
    });
    activeAuthFlowsRef.current += 1;
    getRedirectResult(auth)
      .then(async (result) => {
        safeStorageRemove(GOOGLE_REDIRECT_CONTEXT_KEY);
        if (!result?.user) return;
        await finalizeAuthenticatedSession(result.user, ctx);
        await notifyServerSecurityCheck('signin', result.user.email || 'google-oauth', 'success').catch(() => {});
      })
      .catch((err: any) => {
        safeStorageRemove(GOOGLE_REDIRECT_CONTEXT_KEY);
        if (err?.code === 'auth/multi-factor-auth-required') {
          const resolver = getMultiFactorResolver(auth, err);
          pendingMfaResolverRef.current = resolver;
          pendingMfaContextRef.current = ctx;
          setMfaChallenge({
            emailHint: undefined,
            factorLabels: resolver.hints.map((h) => h.displayName || 'Authenticator App'),
          });
          return;
        }
        console.warn('Google sign-in could not be completed:', err?.code || 'redirect-error');
        setLogoutReason(getReadableErrorMessage(err));
      })
      .finally(() => {
        activeAuthFlowsRef.current = Math.max(0, activeAuthFlowsRef.current - 1);
        setLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInWithEmail = async (
    emailOrUsername: string,
    pass: string,
    service?: ServiceId,
    asAdmin?: boolean,
    asEducator?: boolean,
    adminPlatform?: string,
    targetPlatform?: string
  ) => {
    const requestedPrivilege: AccountPrivilege = asAdmin
      ? 'admin'
      : asEducator
      ? 'educator'
      : 'learner';

    const rawInput = emailOrUsername.trim();
    if (!rawInput || !pass) {
      const emptyErr = new Error(GENERIC_LOGIN_ERROR);
      (emptyErr as any).code = 'auth/invalid-credential';
      throw emptyErr;
    }

    const throttleCheck = checkAuthThrottleStatus('signin', rawInput);
    if (!throttleCheck.allowed) {
      const rateErr = new Error(
        `Too many failed sign-in attempts. Please wait ${throttleCheck.retryAfterSeconds} seconds before trying again.`
      );
      (rateErr as any).code = 'auth/rate-limited';
      (rateErr as any).retryAfterSeconds = throttleCheck.retryAfterSeconds;
      throw rateErr;
    }
    await notifyServerSecurityCheck('signin', rawInput, 'attempt');

    let cleanEmail = rawInput;
    let educatorDisplayName: string | undefined;

    activeAuthFlowsRef.current += 1;
    try {
      // Educator username sign-in. On Supabase the server resolves the username,
      // so the email never reaches the browser (task 9.3).
      const usernameOnServer =
        AUTH_BACKEND_IS_SUPABASE && requestedPrivilege === 'educator' && !cleanEmail.includes('@');
      if (!usernameOnServer && requestedPrivilege === 'educator' && !cleanEmail.includes('@')) {
        const found = await withTimeout(
          educationService.findEducatorByUsername(cleanEmail),
          6000,
          'firestore/timeout'
        ).catch(() => null);
        if (found) {
          cleanEmail = found.email;
          educatorDisplayName = found.displayName;
        } else {
          cleanEmail = `${cleanEmail.toLowerCase()}@sportech.internal`;
        }
      }

      let authUser: User | null = null;
      try {
        const result = await withTimeout(
          usernameOnServer
            ? signInWithUsernameAndPassword(auth, cleanEmail, pass).then((r) => {
                educatorDisplayName = r.displayName || undefined;
                return { user: r.user as User };
              })
            : signInWithEmailAndPassword(auth, cleanEmail, pass),
          15000,
          'auth/network-timeout',
          'Sign-in timed out while contacting the sign-in service. Please check your connection and try again.'
        );
        authUser = result.user;
      } catch (authErr: any) {
        if (authErr?.code === 'auth/multi-factor-auth-required') {
          const resolver = getMultiFactorResolver(auth, authErr);
          pendingMfaResolverRef.current = resolver;
          pendingMfaContextRef.current = {
            service,
            asAdmin,
            asEducator,
            adminPlatform,
            targetPlatform,
            requestedPrivilege,
            rawInput,
            educatorDisplayName,
          };
          setMfaChallenge({
            emailHint: rawInput,
            factorLabels: resolver.hints.map((h) => h.displayName || 'Authenticator App'),
          });
          throw authErr;
        }

        const errCode = String(authErr?.code || '');
        if (isInvalidCredentialOrNotFoundCode(errCode)) {
          const throttleRes = recordAuthAttemptFailure('signin', rawInput);
          await notifyServerSecurityCheck('signin', rawInput, 'failure').catch(() => {});
          emitAuthSecurityEvent('signin_failed', throttleRes.allowed ? 'low' : 'high', {
            identifierHash: hashIdentifierForThrottle(rawInput),
            attemptsInWindow: throttleRes.attemptsInWindow,
          });
          if (!throttleRes.allowed) {
            const rateErr = new Error(
              `Too many failed sign-in attempts. Please wait ${throttleRes.retryAfterSeconds} seconds before trying again.`
            );
            (rateErr as any).code = 'auth/rate-limited';
            (rateErr as any).retryAfterSeconds = throttleRes.retryAfterSeconds;
            throw rateErr;
          }
          const normalizedErr = new Error(GENERIC_LOGIN_ERROR);
          (normalizedErr as any).code = 'auth/invalid-credential';
          throw normalizedErr;
        }
        throw authErr;
      }

      if (authUser) {
        const prof = await finalizeAuthenticatedSession(
          authUser,
          {
            service,
            asAdmin,
            asEducator,
            adminPlatform,
            targetPlatform,
            requestedPrivilege,
            rawInput,
            educatorDisplayName,
          },
          educatorDisplayName
        );
        clearAuthThrottleOnSuccess('signin', rawInput);
        await notifyServerSecurityCheck('signin', rawInput, 'success').catch(() => {});
        return prof;
      }
      return null;
    } finally {
      activeAuthFlowsRef.current = Math.max(0, activeAuthFlowsRef.current - 1);
    }
  };

  const signUpWithEmail = async (
    email: string,
    pass: string,
    name: string,
    service: ServiceId,
    role: 'learner' | 'admin',
    category: string = 'General Learner',
    targetPlatform?: string,
    botGuard?: { honeypotValue?: string; formOpenedAtMs?: number },
    birthDate?: string | null,
    parentApproved?: boolean
  ): Promise<{ email: string; emailVerified: boolean; verificationSent: boolean }> => {
    // Age rule (task 10.5a): checked before anything is sent. The date itself is never sent or saved.
    // A child continues only after the parent's consent was approved (task 10.5b); the database checks it again.
    const adult = Boolean(birthDate) && isAdult(birthDate!);
    if (!adult && !parentApproved) {
      const ageErr = new Error('You need to be 18 or over, or have the permission of a parent, to create an account.');
      (ageErr as any).code = 'auth/under-age';
      throw ageErr;
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = sanitizeDisplayNameInput(name).cleaned || 'Sportech Learner';
    const requestedPrivilege: AccountPrivilege = role === 'admin' ? 'admin' : 'learner';

    // Never allow public admin self-registration
    if (requestedPrivilege === 'admin') {
      const restrictedErr = new Error(
        'Administrator accounts cannot be publicly registered. Admin accounts are issued exclusively by the Overall Super Admin.'
      );
      (restrictedErr as any).code = 'auth/admin-registration-restricted';
      throw restrictedErr;
    }

    const botCheck = validateBotProtection({
      honeypotValue: botGuard?.honeypotValue,
      formOpenedAtMs: botGuard?.formOpenedAtMs,
    });
    if (!botCheck.allowed) {
      emitAuthSecurityEvent('signup_bot_blocked', 'medium', {
        reason: botCheck.reason || 'bot_guard',
      });
      const botErr = new Error(botCheck.reason || 'Unable to verify human submission. Please retry.');
      (botErr as any).code = 'auth/bot-detected';
      throw botErr;
    }

    const emailCheck = validateEmailAddress(cleanEmail);
    if (!emailCheck.valid) {
      const invalidEmailErr = new Error(emailCheck.error || 'Please enter a valid email address.');
      (invalidEmailErr as any).code = 'auth/invalid-email';
      throw invalidEmailErr;
    }

    const strength = validateStrongPassword(pass, [cleanEmail, cleanName]);
    if (!strength.valid) {
      const weakErr = new Error(strength.errors[0] || 'Password does not meet security requirements.');
      (weakErr as any).code = 'auth/weak-password';
      throw weakErr;
    }

    const signupThrottle = checkAuthThrottleStatus('signup', cleanEmail);
    if (!signupThrottle.allowed) {
      const rateErr = new Error(
        `Too many registration attempts. Please wait ${signupThrottle.retryAfterSeconds} seconds before trying again.`
      );
      (rateErr as any).code = 'auth/rate-limited';
      (rateErr as any).retryAfterSeconds = signupThrottle.retryAfterSeconds;
      throw rateErr;
    }
    await notifyServerSecurityCheck('signup', cleanEmail, 'attempt');

    activeAuthFlowsRef.current += 1;
    try {
      try {
        setNextSignUpChoices({ name: cleanName, service, category, targetPlatform, ...(adult ? { adult: 'yes' } : {}) });
        const result = await withTimeout(
          createUserWithEmailAndPassword(auth, cleanEmail, pass),
          15000,
          'auth/network-timeout',
          'Account creation timed out while contacting the sign-in service. Please try again.'
        );

        if (result.user) {
          if (cleanName) {
            try {
              await updateProfile(result.user, { displayName: cleanName });
            } catch (e: any) {
              console.warn('Could not update sign-in display name:', e?.code || 'profile-warning');
            }
          }

          let verificationSent = false;
          if (!result.user.emailVerified) {
            try {
              await sendEmailVerificationSafe(result.user);
              verificationSent = true;
            } catch (verErr: any) {
              console.warn('Could not dispatch verification email:', verErr?.code || 'verification-warning');
            }
          }

          await fetchProfile(result.user, cleanName, service, 'learner', category, targetPlatform);

          if (verificationSent) {
            try {
              await setDoc(
                doc(db, 'users', result.user.uid),
                cleanFirestorePayload({
                  uid: result.user.uid,
                  email: result.user.email || cleanEmail,
                  role: 'learner',
                  status: 'active',
                  emailVerified: result.user.emailVerified,
                  emailVerificationSentAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                }),
                { merge: true }
              );
            } catch {}
          }

          clearAuthThrottleOnSuccess('signup', cleanEmail);
          await notifyServerSecurityCheck('signup', cleanEmail, 'success').catch(() => {});
          emitAuthSecurityEvent('signup_success', 'low', { uid: result.user.uid });

          setUser(result.user);
          setEmailVerified(Boolean(result.user.emailVerified));
          if (targetPlatform !== 'sportech-podcast' && targetPlatform !== 'sportech-shop') {
            setActiveService(service);
          }

          return {
            email: result.user.email || cleanEmail,
            emailVerified: Boolean(result.user.emailVerified),
            verificationSent,
          };
        }
        return { email: cleanEmail, emailVerified: false, verificationSent: false };
      } catch (authErr: any) {
        if (authErr.code === 'auth/email-already-in-use') {
          let signResult;
          try {
            signResult = await signInWithEmailAndPassword(auth, cleanEmail, pass);
          } catch (reSignErr: any) {
            if (reSignErr?.code === 'auth/multi-factor-auth-required') {
              const resolver = getMultiFactorResolver(auth, reSignErr);
              pendingMfaResolverRef.current = resolver;
              pendingMfaContextRef.current = {
                service,
                targetPlatform,
                allowRegisterForNewApp: true,
                requestedPrivilege: 'learner',
                rawInput: cleanEmail,
              };
              setMfaChallenge({
                emailHint: cleanEmail,
                factorLabels: resolver.hints.map((h) => h.displayName || 'Authenticator App'),
              });
              throw reSignErr;
            }
            recordAuthAttemptFailure('signup', cleanEmail);
            await notifyServerSecurityCheck('signup', cleanEmail, 'failure').catch(() => {});
            const targetDestinationName =
              targetPlatform === 'sportech-podcast'
                ? 'Sportech Podcast'
                : targetPlatform === 'sportech-shop'
                ? 'Sportech Shop'
                : getAppDisplayName(service);
            throw new Error(
              `Unable to complete registration for ${targetDestinationName}. If you already own an account with this email, sign in with your existing password or reset it via "Forgot password?".`
            );
          }

          if (signResult.user) {
            const existingUid = signResult.user.uid;
            let existingPrivilege: AccountPrivilege =
              Boolean(signResult.user.emailVerified) && cleanEmail === ADMIN_EMAIL.toLowerCase()
                ? 'admin'
                : 'learner';

            if (existingPrivilege !== 'admin') {
              try {
                const adminSnap = await withTimeout(
                  getDoc(doc(db, 'admins', existingUid)),
                  8500,
                  'firestore/timeout'
                );
                if (adminSnap.exists()) existingPrivilege = 'admin';
              } catch {}
            }
            if (existingPrivilege === 'learner') {
              try {
                const eduSnap = await withTimeout(
                  getDoc(doc(db, 'educators', existingUid)),
                  8500,
                  'firestore/timeout'
                );
                if (eduSnap.exists()) existingPrivilege = 'educator';
              } catch {}
            }

            const userRef = doc(db, 'users', existingUid);
            const userSnap = await withTimeout(getDoc(userRef), 8500, 'firestore/timeout').catch(() => null);
            const userData = userSnap && userSnap.exists() ? (userSnap.data() as UserProfile) : null;
            if (existingPrivilege === 'learner' && userData?.role) {
              existingPrivilege = normalizePrivilege(userData.role, cleanEmail);
            }

            if (userData?.status === 'deleted' || userData?.role === 'revoked') {
              await signOut(auth).catch(() => {});
              scrubSensitiveAuthStorage(existingUid);
              const deletedErr = new Error(
                'This account has been deleted by an Administrator and can no longer be used.'
              );
              (deletedErr as any).code = 'auth/account-deleted';
              throw deletedErr;
            }

            if (userData?.status === 'suspended') {
              await signOut(auth).catch(() => {});
              throw new Error('Your account is currently suspended. Please contact Sportech administration.');
            }

            if (existingPrivilege !== 'learner') {
              await signOut(auth).catch(() => {});
              setUser(null);
              setProfile(null);
              setIsAdmin(false);
              setIsSuperAdmin(false);
              setIsEducator(false);
              setEmailVerified(false);
              throw buildPrivilegeConflictError(existingPrivilege, 'learner', cleanEmail);
            }

            let verificationSent = false;
            if (!signResult.user.emailVerified) {
              try {
                await sendEmailVerificationSafe(signResult.user);
                verificationSent = true;
              } catch (verErr: any) {
                console.warn('Could not dispatch verification email for existing unverified user:', verErr?.code || 'verification-warning');
              }
            }

            const existingServices: ServiceId[] = userData?.registeredServices || [];
            const isStandalonePlatReg =
              targetPlatform === 'sportech-podcast' || targetPlatform === 'sportech-shop';
            const updatedServices = isStandalonePlatReg
              ? existingServices
              : Array.from(new Set([...existingServices, service]));
            const existingPlats: string[] = Array.isArray(userData?.registeredPlatforms)
              ? userData.registeredPlatforms
              : [];
            const updatedPlatforms = Array.from(
              new Set([
                ...existingPlats,
                isStandalonePlatReg && targetPlatform ? targetPlatform : 'sportech-education',
              ])
            );
            const existingCats = userData?.learnerCategories
              ? userData.learnerCategories.split(',').map((c) => c.trim()).filter(Boolean)
              : [];
            if (category && !existingCats.includes(category)) {
              existingCats.push(category);
            }

            await setDoc(
              userRef,
              cleanFirestorePayload({
                uid: existingUid,
                email: signResult.user.email || cleanEmail,
                displayName:
                  userData?.displayName || signResult.user.displayName || cleanName || cleanEmail.split('@')[0],
                role: 'learner',
                registeredServices: updatedServices,
                registeredPlatforms: updatedPlatforms,
                ...(isStandalonePlatReg ? {} : { targetService: service }),
                learnerCategories: existingCats.join(', ') || category,
                emailVerified: Boolean(signResult.user.emailVerified),
                ...(verificationSent ? { emailVerificationSentAt: new Date().toISOString() } : {}),
                updatedAt: new Date().toISOString(),
              }),
              { merge: true }
            );
            await fetchProfile(signResult.user, cleanName, service, 'learner', category, targetPlatform);
            clearAuthThrottleOnSuccess('signup', cleanEmail);
            setUser(signResult.user);
            setEmailVerified(Boolean(signResult.user.emailVerified));
            if (!isStandalonePlatReg) {
              setActiveService(service);
            }
            return {
              email: signResult.user.email || cleanEmail,
              emailVerified: Boolean(signResult.user.emailVerified),
              verificationSent,
            };
          }
        }
        if (authErr?.code === 'auth/email-not-verified' && AUTH_BACKEND_IS_SUPABASE) {
          // Supabase with e-mail confirmation: the account exists and a confirmation e-mail was sent.
          // The profile is created at the first sign-in, from the choices saved with the account.
          clearAuthThrottleOnSuccess('signup', cleanEmail);
          await notifyServerSecurityCheck('signup', cleanEmail, 'success').catch(() => {});
          return { email: cleanEmail, emailVerified: false, verificationSent: true };
        }
        throw authErr;
      }
    } finally {
      activeAuthFlowsRef.current = Math.max(0, activeAuthFlowsRef.current - 1);
    }
  };

  // Resend verification email to currently signed-in user (returns true if already verified)
  const resendVerificationEmail = async (emailHint?: string): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current && AUTH_BACKEND_IS_SUPABASE && emailHint && validateEmailAddress(emailHint.trim()).valid) {
      // Supabase: the new account cannot sign in until its e-mail is confirmed.
      await resendSignUpConfirmation(emailHint.trim().toLowerCase());
      return false;
    }
    if (!current) {
      throw new Error('Please sign in with your registered email and password first to resend the verification email.');
    }
    await current.reload();
    if (current.emailVerified) {
      await current.getIdToken(true).catch(() => {});
      setEmailVerified(true);
      setUser(current);
      try {
        await setDoc(
          doc(db, 'users', current.uid),
          { uid: current.uid, emailVerified: true, updatedAt: new Date().toISOString() },
          { merge: true }
        );
      } catch {}
      await fetchProfile(current);
      return true;
    }
    await sendEmailVerificationSafe(current);
    try {
      await setDoc(
        doc(db, 'users', current.uid),
        { uid: current.uid, emailVerificationSentAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
        { merge: true }
      );
    } catch {}
    return false;
  };

  // Check if user has clicked their email verification link
  const checkEmailVerification = async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    const verified = Boolean(current.emailVerified);
    setEmailVerified(verified);
    setUser(current);
    if (verified) {
      await current.getIdToken(true).catch(() => {});
      try {
        await setDoc(
          doc(db, 'users', current.uid),
          { uid: current.uid, emailVerified: true, updatedAt: new Date().toISOString() },
          { merge: true }
        );
      } catch {}
      await fetchProfile(current);
    }
    return verified;
  };

  const getCallerRbacContext = (): RbacContext => ({
    uid: user?.uid,
    email: user?.email,
    emailVerified: user?.emailVerified,
    role: profile?.role,
    adminTier: profile?.adminTier,
    status: profile?.status,
    assignedPlatforms: profile?.assignedPlatforms,
    assignedServices: profile?.assignedServices,
    isAdminFlag: isAdmin,
    isSuperAdminFlag: isSuperAdmin,
    isEducatorFlag: isEducator,
  });

  // Register an authenticated learner user for an additional application or platform
  const registerForApp = async (service: ServiceId, category?: string, targetPlatform?: string) => {
    if (!user) {
      throw new Error('You must be signed in to register for an application.');
    }
    if (isAccountSuspended(getCallerRbacContext())) {
      throw new Error('This account has been suspended and cannot register for additional platforms.');
    }
    const actualPrivilege = normalizePrivilege(profile?.role, user.email);
    if (actualPrivilege !== 'learner') {
      throw new Error(
        `This account has ${getPrivilegeLabel(actualPrivilege)} privileges and cannot be registered as a Learner app account.`
      );
    }
    const isStandalonePlatReg =
      targetPlatform === 'sportech-podcast' || targetPlatform === 'sportech-shop';
    if (!isStandalonePlatReg && !EDUCATION_ACADEMY_IDS.includes(service)) {
      throw new Error('Invalid Sportech Education academy requested.');
    }
    const userRef = doc(db, 'users', user.uid);
    const existingServices: ServiceId[] =
      profile?.registeredServices && profile.registeredServices.length > 0
        ? profile.registeredServices
        : profile?.targetService && profile.targetService !== 'all'
        ? [profile.targetService as ServiceId]
        : [];
    const updatedServices: ServiceId[] = isStandalonePlatReg
      ? existingServices
      : Array.from(new Set([...existingServices, service]));
    const updatedPlatforms: string[] = Array.from(
      new Set([
        ...(profile?.registeredPlatforms || []),
        isStandalonePlatReg && targetPlatform ? targetPlatform : 'sportech-education',
      ])
    );

    const updates: Partial<UserProfile> = {
      registeredServices: updatedServices,
      registeredPlatforms: updatedPlatforms,
      ...(isStandalonePlatReg ? {} : { targetService: service }),
      updatedAt: new Date().toISOString(),
    };
    if (category) {
      const existingCats = profile?.learnerCategories ? profile.learnerCategories.split(',').map((c) => c.trim()) : [];
      if (!existingCats.includes(category)) {
        updates.learnerCategories = profile?.learnerCategories ? `${profile.learnerCategories}, ${category}` : category;
      }
    }

    await setDoc(userRef, cleanFirestorePayload(updates), { merge: true });
    setProfile((prev) => (prev ? { ...prev, ...updates } : null));
    if (!isStandalonePlatReg) {
      setActiveService(service);
    }
  };

  const isRegisteredForApp = (service: ServiceId, targetPlatform?: string): boolean => {
    if (isAdmin) return true;
    if (!profile) return false;
    if (profile.role === 'admin') return true;
    if (isEducator || profile.role === 'educator') {
      if (targetPlatform === 'sportech-podcast' || targetPlatform === 'sportech-shop') return true;
      const assigned = profile.assignedServices || (profile.targetService ? [profile.targetService] : ['all']);
      return assigned.includes('all') || (assigned as string[]).includes(service);
    }
    if (targetPlatform === 'sportech-podcast') {
      return Boolean(profile.registeredPlatforms?.includes('sportech-podcast'));
    }
    if (targetPlatform === 'sportech-shop') {
      return Boolean(profile.registeredPlatforms?.includes('sportech-shop'));
    }
    if (profile.registeredServices && profile.registeredServices.includes(service)) return true;
    if (profile.targetService === service) return true;
    return false;
  };

  // Administrator provisions an Educator account without storing any plaintext password
  const createEducatorAccount = async (data: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    title?: string;
    assignedServices?: (ServiceId | 'all')[];
  }): Promise<{ success: boolean; error?: string; educator?: EducatorAccount; setupEmailSent?: boolean }> => {
    const callerCtx = getCallerRbacContext();
    if (!user || !isAdmin || isAccountSuspended(callerCtx)) {
      return {
        success: false,
        error: 'Active Administrator privileges are required to provision Educator accounts.',
      };
    }

    const cleanUser = data.username.toLowerCase().trim().replace(/\s+/g, '_');
    const cleanEmail = (data.email || `${cleanUser}@sportech.internal`).trim().toLowerCase();
    const cleanName = sanitizeDisplayNameInput(data.displayName).cleaned || cleanUser;
    const cleanPass = data.password.trim();
    const cleanTitle = data.title?.trim() || 'Curriculum & Course Educator';
    const assignedServices = data.assignedServices && data.assignedServices.length > 0 ? data.assignedServices : ['all' as const];

    for (const svc of assignedServices) {
      if (!hasAcademyAdminAccess(callerCtx, svc)) {
        return {
          success: false,
          error: 'Access denied: you can only create Educators within your assigned Sportech Education academies.',
        };
      }
    }

    const usernameCheck = validateUsername(cleanUser);
    if (!usernameCheck.valid) {
      return { success: false, error: usernameCheck.error || 'Invalid educator username.' };
    }
    const emailCheck = validateEmailAddress(cleanEmail, { allowInternal: true });
    if (!emailCheck.valid) {
      return { success: false, error: emailCheck.error || 'Please enter a valid educator email.' };
    }
    const strength = validateStrongPassword(cleanPass, [cleanEmail, cleanUser, cleanName]);
    if (!strength.valid) {
      return {
        success: false,
        error: strength.errors[0] || 'Educator password does not meet strength requirements.',
      };
    }

    try {
      if (cleanEmail === ADMIN_EMAIL.toLowerCase()) {
        return {
          success: false,
          error: 'This email belongs to the Overall Super Admin. Each role requires its own email address.',
        };
      }

      const existingEducator = await educationService.findEducatorByUsername(cleanUser);
      if (
        existingEducator &&
        (existingEducator.email || '').toLowerCase().trim() !== cleanEmail
      ) {
        return {
          success: false,
          error: `An educator with username "${cleanUser}" already exists. Please choose a different username.`,
        };
      }

      const existingPriv = await educationService.findExistingAccountPrivilegeByEmail(cleanEmail);
      if (existingPriv?.privilege === 'admin') {
        return {
          success: false,
          error: `Email "${cleanEmail}" is already registered with Admin privileges and cannot be assigned to an Educator.`,
        };
      }

      const SECONDARY_NAME = 'AdminWorkerApp';
      const secondaryApp =
        getApps().find((a) => a.name === SECONDARY_NAME) ||
        initializeApp({}, SECONDARY_NAME);
      const secondaryAuth = getAuth(secondaryApp);

      let educatorUid: string;
      let setupEmailSent = false;
      try {
        const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, cleanPass);
        educatorUid = cred.user.uid;
        if (cleanName) {
          try {
            await updateProfile(cred.user, { displayName: cleanName });
          } catch {}
        }
        if (!cleanEmail.endsWith('@sportech.internal')) {
          try {
            await sendPasswordResetEmailSafe(secondaryAuth, cleanEmail);
            setupEmailSent = true;
          } catch {}
        }
        await signOut(secondaryAuth);
      } catch (authErr: any) {
        console.warn('Secondary auth provision result:', authErr?.code || 'auth-error');
        if (authErr?.code === 'auth/email-already-in-use') {
          if (existingPriv?.privilege === 'educator') {
            return {
              success: false,
              error: `An Educator account already uses email "${cleanEmail}". Please choose a different email or remove the existing account first.`,
            };
          }
          if (existingPriv?.privilege === 'revoked') {
            return {
              success: false,
              error: `Email "${cleanEmail}" belongs to a previously deleted account whose login still exists. Delete that user in the Supabase dashboard → Authentication → Users to reuse this email, or choose a different email.`,
            };
          }
          if (existingPriv?.privilege === 'learner') {
            return {
              success: false,
              error: `Email "${cleanEmail}" is already registered with Learner privileges. Please use a unique email dedicated to this Educator.`,
            };
          }
          return {
            success: false,
            error: `Email "${cleanEmail}" already exists. Delete it in the Supabase dashboard → Authentication → Users if it was previously removed, or use a unique email dedicated to this Educator.`,
          };
        }
        return {
          success: false,
          error: getReadableErrorMessage(authErr, 'Could not create a login for this Educator.'),
        };
      }

      // Firebase Auth confirmed no active Auth user existed for cleanEmail -> purge any orphaned Firestore docs from prior deleted accounts
      await educationService
        .cleanupOrphanedRecordsForRecreatedAccount(cleanEmail, educatorUid, {
          cleanUsername: cleanUser,
        })
        .catch(() => {});

      const nowIso = new Date().toISOString();
      const newEducator: EducatorAccount = {
        id: educatorUid,
        uid: educatorUid,
        username: cleanUser,
        email: cleanEmail,
        displayName: cleanName,
        title: cleanTitle,
        assignedServices,
        status: 'active',
        createdBy: user?.email || ADMIN_EMAIL,
        createdAt: nowIso,
        updatedAt: nowIso,
        ...(setupEmailSent
          ? {
              credentialsSentAt: nowIso,
              credentialsSentTo: cleanEmail,
              credentialsSentBy: user?.email || ADMIN_EMAIL,
              credentialsSentChannel: 'firebase_email' as const,
            }
          : {}),
      };

      await setDoc(doc(db, 'educators', educatorUid), cleanFirestorePayload(newEducator), { merge: true }).catch((dbErr: any) => {
        console.warn('Save notice:', dbErr?.code || 'write-warning');
      });
      await setDoc(
        doc(db, 'users', educatorUid),
        cleanFirestorePayload({
          uid: educatorUid,
          displayName: cleanName,
          email: cleanEmail,
          username: cleanUser,
          role: 'educator',
          status: 'active',
          targetService: assignedServices.includes('all') || assignedServices.length > 1 ? 'all' : assignedServices[0],
          adminService: assignedServices.includes('all') || assignedServices.length > 1 ? 'all' : assignedServices[0],
          assignedServices,
          registeredServices: assignedServices.includes('all')
            ? ['code-academy', 'athlete-education', 'coach-education', 'referees-academy']
            : (assignedServices as ServiceId[]),
          title: cleanTitle,
          createdByAdmin: user?.email || ADMIN_EMAIL,
          createdAt: nowIso,
          updatedAt: nowIso,
        }),
        { merge: true }
      ).catch(() => {});

      await educationService.saveEducator(newEducator);
      emitAuthSecurityEvent('educator_provisioned', 'low', { uid: educatorUid, setupEmailSent });

      return { success: true, educator: newEducator, setupEmailSent };
    } catch (err: any) {
      console.info('Failed to create educator account:', err?.code || 'provision-error');
      return { success: false, error: getReadableErrorMessage(err, 'Failed to create educator account.') };
    }
  };

  const validateEducatorTargetEmail = async (
    educator: EducatorAccount,
    targetEmail: string
  ): Promise<string | null> => {
    const cleanTarget = targetEmail.trim().toLowerCase();
    if (!cleanTarget) return 'Please provide a valid email address.';
    if (cleanTarget === ADMIN_EMAIL.toLowerCase()) {
      return `Email "${cleanTarget}" belongs to the Administrator account and cannot be assigned to an Educator.`;
    }
    const existingPriv = await educationService.findExistingAccountPrivilegeByEmail(
      cleanTarget,
      educator.uid || educator.id
    );
    if (existingPriv && existingPriv.privilege !== 'revoked') {
      const label = getPrivilegeLabel(existingPriv.privilege);
      return existingPriv.privilege === 'educator'
        ? `Email "${cleanTarget}" is already assigned to another Educator account.`
        : `Email "${cleanTarget}" already belongs to a ${label} account. The same email cannot be used across different privileges.`;
    }
    return null;
  };

  const markEducatorCredentialsSent = async (
    educator: EducatorAccount,
    recipientEmail: string,
    channel: 'firebase_email' | 'email_client' | 'gmail_web' | 'manual_share'
  ): Promise<EducatorAccount> => {
    const cleanRecipient = recipientEmail.trim().toLowerCase();
    if (cleanRecipient) {
      const conflictMsg = await validateEducatorTargetEmail(educator, cleanRecipient);
      if (conflictMsg) {
        throw new Error(conflictMsg);
      }
    }
    const nowIso = new Date().toISOString();
    const updatedEducator: EducatorAccount = {
      ...educator,
      email: cleanRecipient || educator.email,
      credentialsSentAt: nowIso,
      credentialsSentTo: cleanRecipient || educator.email,
      credentialsSentBy: user?.email || ADMIN_EMAIL,
      credentialsSentChannel: channel,
      updatedAt: nowIso,
    };

    await educationService.saveEducator(updatedEducator);
    if (educator.uid || educator.id) {
      try {
        await setDoc(
          doc(db, 'users', educator.uid || educator.id),
          {
            email: cleanRecipient || educator.email,
            updatedAt: nowIso,
          },
          { merge: true }
        );
      } catch {}
    }
    return updatedEducator;
  };

  // Administrator sends official Firebase password setup link to Educator (zero plaintext passwords)
  const sendEducatorCredentialsEmail = async (
    educator: EducatorAccount,
    recipientEmail?: string
  ): Promise<{ success: boolean; sentTo: string; firebaseEmailSent: boolean; message: string; updatedEducator?: EducatorAccount }> => {
    const callerCtx = getCallerRbacContext();
    if (!user || !isAdmin || isAccountSuspended(callerCtx)) {
      return {
        success: false,
        sentTo: recipientEmail || educator.email || '',
        firebaseEmailSent: false,
        message: 'Administrator privileges are required to send Educator onboarding emails.',
      };
    }
    const targetEmail = (recipientEmail || educator.email || '').trim().toLowerCase();
    const emailCheck = validateEmailAddress(targetEmail);
    if (!emailCheck.valid) {
      return {
        success: false,
        sentTo: targetEmail,
        firebaseEmailSent: false,
        message: 'Please provide a valid non-internal email address for this educator.',
      };
    }

    const conflictMsg = await validateEducatorTargetEmail(educator, targetEmail);
    if (conflictMsg) {
      return {
        success: false,
        sentTo: targetEmail,
        firebaseEmailSent: false,
        message: conflictMsg,
      };
    }

    const SECONDARY_NAME = 'AdminWorkerApp';
    const secondaryApp =
      getApps().find((a) => a.name === SECONDARY_NAME) ||
      initializeApp({}, SECONDARY_NAME);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      await sendPasswordResetEmailSafe(secondaryAuth, targetEmail);
      const updatedEducator = await markEducatorCredentialsSent(educator, targetEmail, 'firebase_email');
      return {
        success: true,
        sentTo: targetEmail,
        firebaseEmailSent: true,
        updatedEducator,
        message: `Official password setup & onboarding email sent to ${targetEmail}. Never share passwords in plain text.`,
      };
    } catch (err: any) {
      console.info('Failed to send educator login email:', err?.code || 'email-error');
      return {
        success: false,
        sentTo: targetEmail,
        firebaseEmailSent: false,
        message: getReadableErrorMessage(
          err,
          'Could not send the setup email automatically. Please confirm this email matches their Auth account or send onboarding instructions below.'
        ),
      };
    }
  };

  // Overall Super Admin provisions an Admin account with zero plaintext vaulting
  const createAdminAccount = async (data: {
    email: string;
    password: string;
    displayName: string;
    title?: string;
    assignedServices?: (ServiceId | 'all')[];
    assignedPlatforms?: string[];
  }): Promise<{
    success: boolean;
    error?: string;
    admin?: AdminAccount;
    credential?: AdminCredentialVaultRecord;
    setupEmailSent?: boolean;
  }> => {
    const callerCtx = getCallerRbacContext();
    const callerEmail = (user?.email || '').toLowerCase().trim();
    if (!canManageAdminAccounts(callerCtx)) {
      return {
        success: false,
        error: 'Only the verified Overall Super Admin can create Administrator accounts.',
      };
    }

    const cleanEmail = data.email.trim().toLowerCase();
    const cleanName = sanitizeDisplayNameInput(data.displayName).cleaned || 'Platform Admin';
    const cleanPass = data.password.trim();
    const cleanTitle = data.title?.trim() || 'Platform Administrator';
    const assignedServices: (ServiceId | 'all')[] =
      data.assignedServices && data.assignedServices.length > 0 ? data.assignedServices : ['all'];
    const assignedPlatforms: string[] =
      data.assignedPlatforms && data.assignedPlatforms.length > 0
        ? data.assignedPlatforms
        : ['sportech-education'];

    const emailCheck = validateEmailAddress(cleanEmail);
    if (!emailCheck.valid) {
      return { success: false, error: emailCheck.error || 'Please provide a valid email address for the new Administrator.' };
    }
    const strength = validateStrongPassword(cleanPass, [cleanEmail, cleanName]);
    if (!strength.valid) {
      return {
        success: false,
        error: strength.errors[0] || 'Admin password does not meet strong security requirements.',
      };
    }
    if (cleanEmail === ADMIN_EMAIL.toLowerCase()) {
      return {
        success: false,
        error: `Email "${cleanEmail}" is already reserved for the Overall Super Admin.`,
      };
    }

    try {
      const existingPriv = await educationService.findExistingAccountPrivilegeByEmail(cleanEmail);

      const SECONDARY_NAME = 'AdminWorkerApp';
      const secondaryApp =
        getApps().find((a) => a.name === SECONDARY_NAME) ||
        initializeApp({}, SECONDARY_NAME);
      const secondaryAuth = getAuth(secondaryApp);

      let adminUid: string;
      let setupEmailSent = false;
      try {
        const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, cleanPass);
        adminUid = cred.user.uid;
        if (cleanName) {
          try {
            await updateProfile(cred.user, { displayName: cleanName });
          } catch {}
        }
        try {
          await sendPasswordResetEmailSafe(secondaryAuth, cleanEmail);
          setupEmailSent = true;
        } catch {}
        await signOut(secondaryAuth);
      } catch (authErr: any) {
        if (authErr?.code === 'auth/email-already-in-use') {
          if (existingPriv?.privilege === 'admin') {
            return {
              success: false,
              error: `An Administrator account already exists for "${cleanEmail}".`,
            };
          }
          if (existingPriv?.privilege === 'revoked') {
            return {
              success: false,
              error: `Email "${cleanEmail}" belongs to a previously deleted account whose login still exists. Delete it in the Supabase dashboard → Authentication → Users first, or use a different email.`,
            };
          }
          if (existingPriv) {
            return {
              success: false,
              error: `Email "${cleanEmail}" is already registered with ${getPrivilegeLabel(existingPriv.privilege)} privileges.`,
            };
          }
          return {
            success: false,
            error: `Email "${cleanEmail}" already exists. Delete it in the Supabase dashboard → Authentication → Users if it was previously removed, or use a dedicated email for this Admin account.`,
          };
        }
        return {
          success: false,
          error: getReadableErrorMessage(authErr, 'Could not create a login for Admin.'),
        };
      }

      // Firebase Auth confirmed no active Auth user existed for cleanEmail -> purge any orphaned Firestore docs
      await educationService
        .cleanupOrphanedRecordsForRecreatedAccount(cleanEmail, adminUid, { cleanAdminDocs: true })
        .catch(() => {});

      const nowIso = new Date().toISOString();
      const newAdmin: AdminAccount = {
        id: adminUid,
        uid: adminUid,
        email: cleanEmail,
        displayName: cleanName,
        title: cleanTitle,
        adminTier: 'admin',
        status: 'active',
        mfaEnrolled: false,
        assignedServices,
        assignedPlatforms,
        createdBy: callerEmail || ADMIN_EMAIL,
        createdByUid: user?.uid,
        grantedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        ...(setupEmailSent
          ? {
              credentialsSentAt: nowIso,
              credentialsSentTo: cleanEmail,
              credentialsSentBy: callerEmail || ADMIN_EMAIL,
              credentialsSentChannel: 'firebase_email' as const,
            }
          : {}),
      };

      await educationService.saveAdminAccount(newAdmin);

      await setDoc(
        doc(db, 'users', adminUid),
        cleanFirestorePayload({
          uid: adminUid,
          displayName: cleanName,
          email: cleanEmail,
          role: 'admin',
          adminTier: 'admin',
          status: 'active',
          mfaEnrolled: false,
          targetService: assignedServices.includes('all') || assignedServices.length > 1 ? 'all' : assignedServices[0],
          adminService: assignedServices.includes('all') || assignedServices.length > 1 ? 'all' : assignedServices[0],
          assignedServices,
          assignedPlatforms,
          registeredServices: ['code-academy', 'athlete-education', 'coach-education', 'referees-academy'],
          title: cleanTitle,
          createdByAdmin: callerEmail || ADMIN_EMAIL,
          createdAt: nowIso,
          updatedAt: nowIso,
        }),
        { merge: true }
      );

      emitAuthSecurityEvent('admin_provisioned', 'medium', { uid: adminUid, setupEmailSent });
      return { success: true, admin: newAdmin, setupEmailSent };
    } catch (err: any) {
      return {
        success: false,
        error: getReadableErrorMessage(err, 'Failed to provision Administrator account.'),
      };
    }
  };

  // Super Admin triggers secure Firebase password reset link for an Admin (no plaintext password vault)
  const rotateAdminPassword = async (
    admin: AdminAccount
  ): Promise<{
    success: boolean;
    error?: string;
    requiresResetEmail?: boolean;
    message?: string;
    credential?: AdminCredentialVaultRecord;
  }> => {
    if (!canManageAdminAccounts(getCallerRbacContext())) {
      return {
        success: false,
        error: 'Only the verified Overall Super Admin can initiate Admin password rotations.',
      };
    }

    const SECONDARY_NAME = 'AdminWorkerApp';
    const secondaryApp =
      getApps().find((a) => a.name === SECONDARY_NAME) ||
      initializeApp({}, SECONDARY_NAME);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      await sendPasswordResetEmailSafe(secondaryAuth, admin.email.trim().toLowerCase());
      const nowIso = new Date().toISOString();
      await educationService.saveAdminAccount({
        ...admin,
        passwordResetRequestedAt: nowIso,
        updatedAt: nowIso,
      });
      emitAuthSecurityEvent('admin_password_reset_dispatched', 'medium', { targetUid: admin.uid || admin.id });
      return {
        success: true,
        message: `Official password reset email sent to ${admin.email}. They can set a fresh strong password securely via the single-use expiring link.`,
      };
    } catch (err: any) {
      return {
        success: false,
        error: getReadableErrorMessage(err, 'Could not dispatch Admin password reset email.'),
      };
    }
  };

  const markAdminCredentialsSent = async (
    admin: AdminAccount,
    recipientEmail: string,
    channel: 'firebase_email' | 'email_client' | 'gmail_web' | 'manual_share'
  ): Promise<AdminAccount> => {
    if (!canManageAdminAccounts(getCallerRbacContext())) {
      throw new Error('Only the verified Overall Super Admin can record Admin credential deliveries.');
    }
    const nowIso = new Date().toISOString();
    const updatedAdmin: AdminAccount = {
      ...admin,
      credentialsSentAt: nowIso,
      credentialsSentTo: (recipientEmail || admin.email).trim().toLowerCase(),
      credentialsSentBy: user?.email || ADMIN_EMAIL,
      credentialsSentChannel: channel,
      updatedAt: nowIso,
    };
    await educationService.saveAdminAccount(updatedAdmin);
    return updatedAdmin;
  };

  const sendAdminCredentialsEmail = async (
    admin: AdminAccount,
    recipientEmail?: string
  ): Promise<{ success: boolean; sentTo: string; firebaseEmailSent: boolean; message: string; updatedAdmin?: AdminAccount }> => {
    if (!canManageAdminAccounts(getCallerRbacContext())) {
      return {
        success: false,
        sentTo: admin.email,
        firebaseEmailSent: false,
        message: 'Only the verified Overall Super Admin can dispatch Admin onboarding links.',
      };
    }
    const targetEmail = (recipientEmail || admin.email || '').trim().toLowerCase();
    const emailCheck = validateEmailAddress(targetEmail);
    if (!emailCheck.valid) {
      return {
        success: false,
        sentTo: targetEmail,
        firebaseEmailSent: false,
        message: 'Please provide a valid email address for this Administrator.',
      };
    }

    const SECONDARY_NAME = 'AdminWorkerApp';
    const secondaryApp =
      getApps().find((a) => a.name === SECONDARY_NAME) ||
      initializeApp({}, SECONDARY_NAME);
    const secondaryAuth = getAuth(secondaryApp);

    try {
      await sendPasswordResetEmailSafe(secondaryAuth, targetEmail);
      const updatedAdmin = await markAdminCredentialsSent(admin, targetEmail, 'firebase_email');
      return {
        success: true,
        sentTo: targetEmail,
        firebaseEmailSent: true,
        updatedAdmin,
        message: `Official admin password setup email sent to ${targetEmail}.`,
      };
    } catch (err: any) {
      return {
        success: false,
        sentTo: targetEmail,
        firebaseEmailSent: false,
        message: getReadableErrorMessage(
          err,
          'Could not send the setup email automatically. Please verify the address or send onboarding instructions below.'
        ),
      };
    }
  };

  // Non-enumerating password reset: never discloses whether an account exists
  const resetPassword = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const emailCheck = validateEmailAddress(cleanEmail);
    if (!emailCheck.valid) {
      const invalidErr = new Error('Please enter a valid email address.');
      (invalidErr as any).code = 'auth/invalid-email';
      throw invalidErr;
    }

    const throttle = checkAuthThrottleStatus('reset', cleanEmail);
    if (!throttle.allowed) {
      const rateErr = new Error(
        `Too many password reset requests. Please wait ${throttle.retryAfterSeconds} seconds before trying again.`
      );
      (rateErr as any).code = 'auth/rate-limited';
      (rateErr as any).retryAfterSeconds = throttle.retryAfterSeconds;
      throw rateErr;
    }

    await notifyServerSecurityCheck('reset', cleanEmail, 'attempt');
    try {
      await sendPasswordResetEmailSafe(auth, cleanEmail);
    } catch (err: any) {
      if (isInvalidCredentialOrNotFoundCode(String(err?.code || ''))) {
        // Silently swallow auth/user-not-found to prevent account enumeration
        recordAuthAttemptFailure('reset', cleanEmail);
        return;
      }
      throw err;
    }
  };

  const logout = async (options?: { redirectToLanding?: boolean; reason?: string }) => {
    const shouldRedirect = options?.redirectToLanding !== false;
    const currentUid = auth.currentUser?.uid || user?.uid;

    pendingMfaResolverRef.current = null;
    pendingMfaContextRef.current = null;
    pendingTotpSecretRef.current = null;
    setMfaChallenge(null);
    setSessionWarningSecondsRemaining(null);
    sessionPasswordChangedAtRef.current = null;

    try {
      await signOut(auth);
    } catch (err: any) {
      console.warn('Sign out cleanup handled:', err?.code || 'signout-warning');
    }

    scrubSensitiveAuthStorage(currentUid);

    if (typeof window !== 'undefined') {
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel(AUTH_SYNC_CHANNEL);
          ch.postMessage({ type: 'SIGNED_OUT', reason: options?.reason });
          ch.close();
        }
      } catch {}
      try {
        window.localStorage?.setItem(
          AUTH_SYNC_KEY,
          JSON.stringify({ type: 'SIGNED_OUT', ts: Date.now(), reason: options?.reason })
        );
        window.localStorage?.removeItem(AUTH_SYNC_KEY);
      } catch {}
    }

    setUser(null);
    setProfile(null);
    setIsAdmin(false);
    setIsSuperAdmin(false);
    setIsEducator(false);
    setEmailVerified(false);
    if (options?.reason) {
      setLogoutReason(options.reason);
    }
    if (shouldRedirect) {
      setActiveService(null);
      setActiveAdminPlatformState('sportech-education');
      safeStorageRemove('sportech_admin_platform');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SIGNED_OUT_EVENT));
      }
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await fetchProfile(user);
    }
  };

  const updateUserProfile = async (updates: Partial<UserProfile>) => {
    if (!user) throw new Error('User is not authenticated.');
    const safeUpdates = sanitizeProfileSelfUpdate(updates);
    if (safeUpdates.displayName !== undefined) {
      safeUpdates.displayName = sanitizeDisplayNameInput(safeUpdates.displayName).cleaned || user.displayName || 'Member';
    }

    if (safeUpdates.displayName && auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName: safeUpdates.displayName });
    }
    const cleanUpdates = cleanFirestorePayload(safeUpdates);
    const userRef = doc(db, 'users', user.uid);
    await setDoc(userRef, { ...cleanUpdates, updatedAt: new Date().toISOString() }, { merge: true });
    setProfile((prev) => (prev ? { ...prev, ...cleanUpdates, updatedAt: new Date().toISOString() } : null));
    await refreshProfile();
  };

  const isGoogleProvider = Boolean(user?.providerData?.some((p) => p.providerId === 'google.com'));
  const requiresEmailVerification = Boolean(
    user && !emailVerified && !isAdmin && !isEducator && !isGoogleProvider
  );
  const staffNeedsEmailVerification = Boolean(
    user &&
      !emailVerified &&
      (isAdmin || isEducator) &&
      !isGoogleProvider &&
      Boolean(user.email && !user.email.endsWith('@sportech.internal'))
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        isSuperAdmin,
        isEducator,
        isStaffOrManager: isAdmin || isEducator,
        emailVerified,
        requiresEmailVerification,
        staffNeedsEmailVerification,
        loading,
        activeService,
        setActiveService,
        activeAdminPlatform,
        setActiveAdminPlatform,
        mfaChallenge,
        cancelMfaChallenge,
        completeMfaSignIn,
        getEnrolledMfaFactors,
        startTotpEnrollment,
        completeTotpEnrollment,
        unenrollMfaFactor,
        reauthenticateUser,
        changePassword,
        deleteOwnAccount,
        sessionWarningSecondsRemaining,
        extendSession,
        logoutReason,
        clearLogoutReason,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resendVerificationEmail,
        checkEmailVerification,
        registerForApp,
        isRegisteredForApp,
        createAdminAccount,
        rotateAdminPassword,
        sendAdminCredentialsEmail,
        markAdminCredentialsSent,
        createEducatorAccount,
        sendEducatorCredentialsEmail,
        markEducatorCredentialsSent,
        getAppDisplayName,
        getPlatformDisplayName,
        resetPassword,
        updateUserProfile,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
