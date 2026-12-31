import { auth } from '../backend/compat/instances';
// Help links in admin error reports point to this site's Supabase project (task 9.12).
// The project reference is the first part of the Supabase address, e.g. https://<ref>.supabase.co.
function supabaseProjectRef(): string {
  try {
    const url = String(import.meta.env?.VITE_SUPABASE_URL || '');
    const host = url ? new URL(url).hostname : '';
    return host.endsWith('.supabase.co') ? host.split('.')[0] : '';
  } catch {
    return '';
  }
}

function supabaseDashboardUrl(path = ''): string {
  const ref = supabaseProjectRef();
  return ref ? `https://supabase.com/dashboard/project/${ref}${path}` : 'https://supabase.com/dashboard/projects';
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export type RuntimeActionType =
  | 'retry'
  | 'signin'
  | 'verify_email'
  | 'reload'
  | 'clear_cache'
  | 'external_link';

export interface ActionableErrorDetails {
  title: string;
  locationLabel?: string;
  message: string;
  technicalDetails?: string;
  userTaskPrompt: string;
  severity: 'error' | 'warning' | 'info';
  actionType?: RuntimeActionType;
  actionLabel?: string;
  actionUrl?: string;
  dedupeKey?: string;
}

/** Supabase project home: usage, plan and service health. */
export function getDatabaseDashboardUrl(): string {
  return supabaseDashboardUrl();
}

/** Supabase Authentication → URL Configuration (site address and allowed redirect addresses). */
export function getAuthUrlSettingsUrl(): string {
  return supabaseDashboardUrl('/auth/url-configuration');
}

/** Supabase Authentication → Sign In / Providers. */
export function getAuthProvidersUrl(): string {
  return supabaseDashboardUrl('/auth/providers');
}

export function getCloudCredentialsUrl(): string {
  return 'https://console.cloud.google.com/apis/credentials';
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.info('Data operation handled:', errInfo.operationType, errInfo.path);
  throw new Error(JSON.stringify(errInfo));
}

function extractRawErrorTextAndCode(error: unknown): {
  rawMessage: string;
  code: string;
  parsedPath: string | null;
  parsedOperation: string | null;
} {
  if (!error) {
    return { rawMessage: '', code: '', parsedPath: null, parsedOperation: null };
  }

  let code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  let rawMessage = '';
  if (error instanceof Error) {
    rawMessage = error.message || error.name || '';
  } else if (typeof error === 'string') {
    rawMessage = error;
  } else if (typeof error === 'object' && error !== null && 'message' in error) {
    rawMessage = String((error as { message?: unknown }).message || '');
  } else {
    rawMessage = String(error);
  }

  let parsedPath: string | null = null;
  let parsedOperation: string | null = null;

  try {
    const trimmed = rawMessage.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed.error === 'string') {
        rawMessage = parsed.error;
        if (parsed.path) parsedPath = String(parsed.path);
        if (parsed.operationType) parsedOperation = String(parsed.operationType);
      }
    }
  } catch {
    // not JSON, keep rawMessage
  }

  return { rawMessage, code, parsedPath, parsedOperation };
}

/**
 * Returns a concise user-facing message for the popup window alongside full technical diagnostics
 * and fix instructions stored for the Administrator & Developer in Admin Panel → Error Reports.
 */
export function getActionableErrorDetails(
  error: unknown,
  fallback = 'Something went wrong. Please check your details and try again.'
): ActionableErrorDetails {
  if (!error) {
    return {
      title: 'Notice',
      message: fallback,
      technicalDetails: fallback,
      userTaskPrompt: 'Review the action context and retry or inspect browser console/network logs.',
      severity: 'error',
    };
  }

  const { rawMessage, code, parsedPath, parsedOperation } = extractRawErrorTextAndCode(error);
  const lowerMsg = rawMessage.toLowerCase();
  const lowerCode = code.toLowerCase();
  const combined = `${lowerCode} ${lowerMsg}`;
  const errorName =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name || '').toLowerCase()
      : '';

  // 1. Database quota exceeded
  if (
    combined.includes('quota exceeded') ||
    combined.includes('free daily read units') ||
    combined.includes('resource-exhausted')
  ) {
    const upgradeUrl = getDatabaseDashboardUrl();
    return {
      title: 'Service Temporarily Busy',
      locationLabel: 'Service · Usage Limit',
      message: 'The platform is temporarily busy right now. Please try again later or contact the Administrator.',
      technicalDetails: `Service usage limit reached (${rawMessage || code}).${parsedPath ? ` Path: ${parsedPath}` : ''}`,
      userTaskPrompt: `Check the project's usage and plan in the Supabase dashboard: ${upgradeUrl}`,
      severity: 'error',
      actionType: 'external_link',
      actionLabel: 'Open Supabase Dashboard',
      actionUrl: upgradeUrl,
      dedupeKey: 'firestore-quota-exceeded',
    };
  }

  // 2. Admin Access Restrictions, Privilege Conflict & Unregistered Academy Access
  if (
    lowerCode === 'auth/admin-registration-restricted' ||
    lowerMsg.includes('admin accounts and passwords') ||
    lowerMsg.includes('overall super admin') && lowerMsg.includes('cannot be publicly registered')
  ) {
    return {
      title: 'Admin Self-Registration Disabled',
      locationLabel: 'Account Registration · Role Access Control',
      message: 'Public registration is only available for Learners. Administrator accounts and passwords are issued exclusively by the Overall Super Admin.',
      technicalDetails: rawMessage || 'Attempted public registration for Admin role blocked.',
      userTaskPrompt: 'Only the Overall Super Admin can provision Admin accounts from Admin Console → Admin Accounts & Passwords.',
      severity: 'warning',
      dedupeKey: 'auth-admin-registration-restricted',
    };
  }

  if (lowerCode === 'auth/admin-suspended') {
    return {
      title: 'Administrator Access Suspended',
      locationLabel: 'Admin Sign In · Account Status Check',
      message: rawMessage || 'Your Administrator access has been suspended by the Overall Super Admin. Please contact the Super Admin for assistance.',
      technicalDetails: `Suspended Admin account blocked at sign-in (${rawMessage || code}).`,
      userTaskPrompt: 'Super Admin can reactivate or revoke this Admin account under Admin Console → Admin Accounts & Passwords.',
      severity: 'error',
      dedupeKey: 'auth-admin-suspended',
    };
  }

  if (lowerCode === 'auth/admin-unauthorized') {
    return {
      title: 'Administrator Access Required',
      locationLabel: 'Admin Sign In · Authorization Verification',
      message: rawMessage || 'This account is not authorized as an Administrator. Please request an Admin account and password from the Overall Super Admin.',
      technicalDetails: `Unauthorized Admin sign-in attempt rejected (${rawMessage || code}).`,
      userTaskPrompt: 'Provision this email in Admin Console → Admin Accounts & Passwords before the user signs in as Admin.',
      severity: 'warning',
      dedupeKey: 'auth-admin-unauthorized',
    };
  }

  if (lowerCode === 'auth/admin-platform-unauthorized') {
    return {
      title: 'Platform Admin Scope Mismatch',
      locationLabel: 'Admin Sign In · Platform Scope Verification',
      message: rawMessage || 'Your Administrator account is scoped to a different platform. Please choose your assigned platform and try again.',
      technicalDetails: `Admin signed into an unassigned platform scope (${rawMessage || code}).`,
      userTaskPrompt: 'Select an assigned platform on Admin Sign In or ask the Super Admin to add this platform to the Admin account.',
      severity: 'warning',
      dedupeKey: 'auth-admin-platform-unauthorized',
    };
  }

  if (
    lowerCode === 'auth/privilege-conflict' ||
    lowerMsg.includes('auth/privilege-conflict') ||
    (lowerMsg.includes('already registered with') && !lowerMsg.includes('another account')) ||
    lowerMsg.includes('cannot be used across different user privileges')
  ) {
    const actualPrivilege =
      typeof error === 'object' && error !== null && 'actualPrivilege' in error
        ? String((error as { actualPrivilege?: unknown }).actualPrivilege || '')
        : '';
    const attemptedPrivilege =
      typeof error === 'object' && error !== null && 'attemptedPrivilege' in error
        ? String((error as { attemptedPrivilege?: unknown }).attemptedPrivilege || '')
        : '';
    const extractedRoleMatch = rawMessage.match(/registered with\s+(admin|educator|learner|revoked)\s+privileges/i);
    const extractedRole = extractedRoleMatch ? extractedRoleMatch[1].toLowerCase() : '';
    const resolvedPriv = actualPrivilege || extractedRole;
    const roleLabel = resolvedPriv
      ? `${resolvedPriv.charAt(0).toUpperCase()}${resolvedPriv.slice(1)}`
      : '';

    return {
      title: resolvedPriv === 'revoked' ? 'Previously Deleted Account' : 'Email Already Exists Under Another Role',
      locationLabel: 'Sign In · Account Role Selection',
      message:
        resolvedPriv === 'revoked'
          ? 'This email belongs to a previously deleted account. Ask a Sportech administrator to remove the old login, or use a different email.'
          : roleLabel
          ? `This email already exists with ${roleLabel} privileges. Please log in with another email, switch to ${roleLabel}, or sign up with a new email.`
          : 'This email already exists under another account privilege. Please log in with another email or sign up with a different email.',
      technicalDetails:
        rawMessage ||
        `Cross-role login blocked (${attemptedPrivilege || 'unknown'} requested for ${actualPrivilege || 'existing'} account).`,
      userTaskPrompt:
        'Verify whether the user selected the wrong role tab (Learner/Educator/Admin) or needs a dedicated email per privilege.',
      severity: 'warning',
      actionType: 'signin',
      actionLabel: 'Switch Account',
      dedupeKey: 'auth-privilege-conflict',
    };
  }

  if (lowerCode === 'auth/app-not-registered' || lowerMsg.includes('not yet registered')) {
    return {
      title: 'Academy Registration Required',
      locationLabel: 'Academy Access · App Selection',
      message: 'Your account is not registered for this academy yet. Please register for this academy before signing in.',
      technicalDetails: rawMessage || 'User attempted to sign in to an academy they have not enrolled/registered for.',
      userTaskPrompt: 'Direct user to register their learner account for the target academy or enroll via 1-Click Enroll.',
      severity: 'warning',
      actionType: 'signin',
      actionLabel: 'Open Registration',
      dedupeKey: 'auth-app-not-registered',
    };
  }

  // 3. Specific sign-in error codes
  if (combined.includes('auth/popup-blocked')) {
    return {
      title: 'Sign-In Window Blocked',
      locationLabel: 'Google Sign-In · Browser Popup Blocker',
      message: 'Your browser blocked the Google sign-in window. Please allow popups for this site and try again, or sign in with Email & Password.',
      technicalDetails: `Google sign-in pop-up failed with auth/popup-blocked. Raw: ${rawMessage}`,
      userTaskPrompt: 'Advise user to allow popups in the browser address bar or use Email & Password sign-in.',
      severity: 'warning',
      actionType: 'signin',
      actionLabel: 'Use Email Sign-In',
      dedupeKey: 'auth-popup-blocked',
    };
  }

  if (combined.includes('auth/popup-closed-by-user') || combined.includes('auth/cancelled-popup-request')) {
    return {
      title: 'Sign-In Cancelled',
      locationLabel: 'Google Sign-In · Popup Window',
      message: 'You closed the Google sign-in window before finishing. Please try again and choose your account.',
      technicalDetails: `Google OAuth popup dismissed before completion (${code || 'popup-closed'}).`,
      userTaskPrompt: 'No code defect unless closing happens automatically; check COOP headers or authorized domains if self-closing.',
      severity: 'warning',
      dedupeKey: 'auth-popup-closed',
    };
  }

  if (combined.includes('auth/popup-timeout')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this site';
    const isIframe = typeof window !== 'undefined' && window.self !== window.top;
    return {
      title: 'Google Sign-In Timed Out',
      locationLabel: `Google Sign-In · ${host}`,
      message: 'Google sign-in took too long to respond. Please try again, or sign in using your email and password.',
      technicalDetails: isIframe
        ? `Google Sign-In popup timed out inside embedded iframe on "${host}". Cross-origin opener or popup handler did not resolve within 25s.`
        : `Google Sign-In popup timed out on "${host}". COOP isolation, browser popup blocking, or unauthorized domain prevented callback.`,
      userTaskPrompt: `Verify "${host}" is allowed in Supabase → Authentication → URL Configuration and worker.ts serves Cross-Origin-Opener-Policy: same-origin-allow-popups.`,
      severity: 'error',
      actionType: 'external_link',
      actionLabel: 'Open Supabase Auth Settings',
      actionUrl: getAuthUrlSettingsUrl(),
      dedupeKey: 'auth-popup-timeout',
    };
  }

  if (
    combined.includes('auth/unauthorized-domain') ||
    combined.includes('unauthorized-domain') ||
    combined.includes('domain is not authorized') ||
    combined.includes('url is not known') ||
    combined.includes('unknown url') ||
    combined.includes('redirect_uri_mismatch') ||
    combined.includes('origin not allowed')
  ) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this hosted domain';
    const authSettingsUrl = getAuthUrlSettingsUrl();
    return {
      title: 'Google Sign-In Unavailable Here',
      locationLabel: `Authentication · Hosted Domain (${host})`,
      message: 'Google sign-in is not available on this web address right now. Please sign in with your email and password, or contact the Administrator.',
      technicalDetails: `Sign-in rejected "${host}" as an address that is not allowed. Raw: ${rawMessage}`,
      userTaskPrompt: `Add "${host}" in Supabase → Authentication → URL Configuration → Redirect URLs.`,
      severity: 'error',
      actionType: 'external_link',
      actionLabel: 'Open Supabase Auth Settings',
      actionUrl: authSettingsUrl,
      dedupeKey: 'auth-unauthorized-domain',
    };
  }

  if (
    combined.includes('auth/unauthorized-continue-uri') ||
    combined.includes('auth/invalid-continue-uri') ||
    combined.includes('auth/missing-continue-uri') ||
    combined.includes('unauthorized-continue-uri')
  ) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this hosted domain';
    return {
      title: 'Email Link Issue',
      locationLabel: `Authentication · Return Domain (${host})`,
      message: 'We could not set up the redirect link for your email. Please try again later or contact the Administrator.',
      technicalDetails: `Return address "${host}" is not in the allowed redirect URLs (${rawMessage}).`,
      userTaskPrompt: `Add "${host}" in Supabase → Authentication → URL Configuration → Redirect URLs so verification and reset links return to the site.`,
      severity: 'warning',
      actionType: 'external_link',
      actionLabel: 'Open Supabase Auth Settings',
      actionUrl: getAuthUrlSettingsUrl(),
      dedupeKey: 'auth-unauthorized-continue-uri',
    };
  }

  if (
    combined.includes('requests-from-referer') ||
    combined.includes('referer-blocked') ||
    combined.includes('http_referrer') ||
    combined.includes('api-key-not-valid')
  ) {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'this hosted URL';
    return {
      title: 'Sign-In Service Blocked',
      locationLabel: `Cloud Auth · Referrer (${origin})`,
      message: 'Sign-in is temporarily unavailable from this web address. Please contact the Administrator.',
      technicalDetails: `Google Cloud API key website referrer restrictions blocked requests from "${origin}". Raw: ${rawMessage}`,
      userTaskPrompt: `Open Google Cloud Console → APIs & Services → Credentials, edit the Browser API key, and add "${origin}/*" under Website restrictions.`,
      severity: 'error',
      actionType: 'external_link',
      actionLabel: 'Open Google Cloud Credentials',
      actionUrl: getCloudCredentialsUrl(),
      dedupeKey: 'auth-referer-blocked',
    };
  }

  if (combined.includes('auth/web-storage-unsupported')) {
    return {
      title: 'Cookies or Storage Blocked',
      locationLabel: 'Authentication · Browser Cookies & Storage',
      message: 'Your browser privacy mode or cookie blocker is preventing sign-in. Please allow cookies for this site or use a standard browser tab.',
      technicalDetails: `Sign-in failed with auth/web-storage-unsupported (${rawMessage}).`,
      userTaskPrompt: 'User must enable site cookies/localStorage or exit strict private/iframe blocking.',
      severity: 'warning',
      dedupeKey: 'auth-web-storage-unsupported',
    };
  }

  if (combined.includes('auth/email-not-verified')) {
    return {
      title: 'Confirm Your Email',
      locationLabel: 'Account Security · Email Confirmation',
      message:
        'Please open the confirmation link we sent to your email address, then sign in. Check your spam folder if it has not arrived.',
      technicalDetails: `Sign-in requires a confirmed email address (${rawMessage || code}).`,
      userTaskPrompt: 'Open the confirmation email, then sign in again.',
      severity: 'warning',
      dedupeKey: 'auth-email-not-verified',
    };
  }

  if (combined.includes('auth/requires-recent-login')) {
    return {
      title: 'Please Sign In Again',
      locationLabel: 'Account Security · Re-authentication',
      message: 'For your security, please sign out and sign back in before completing this change.',
      technicalDetails: `Sensitive account operation rejected with auth/requires-recent-login.`,
      userTaskPrompt: 'Re-authenticate user before retrying sensitive credential updates.',
      severity: 'warning',
      actionType: 'signin',
      actionLabel: 'Sign In Again',
      dedupeKey: 'auth-requires-recent-login',
    };
  }

  if (combined.includes('auth/account-exists-with-different-credential')) {
    return {
      title: 'Use Your Original Sign-In Method',
      locationLabel: 'Sign In · Provider Mismatch',
      message: 'An account with this email already exists using a different sign-in method. Please sign in with the method you used when registering (Google or Email & Password).',
      technicalDetails: `Sign-in returned auth/account-exists-with-different-credential.`,
      userTaskPrompt: 'Link providers in account settings or instruct user to use original sign-in provider.',
      severity: 'warning',
      actionType: 'signin',
      actionLabel: 'Try Different Method',
      dedupeKey: 'auth-diff-credential',
    };
  }

  if (combined.includes('auth/expired-action-code') || combined.includes('auth/invalid-action-code')) {
    return {
      title: 'Verification Link Expired',
      locationLabel: 'Email Verification / Reset Link',
      message: 'This verification or reset link has expired or was already used. Please request a new link.',
      technicalDetails: `Email link invalid or expired (${code || rawMessage}).`,
      userTaskPrompt: 'Ask user to click Resend Verification Email or request a fresh password reset.',
      severity: 'warning',
      actionType: 'verify_email',
      actionLabel: 'Resend / Check',
      dedupeKey: 'auth-expired-action-code',
    };
  }

  if (combined.includes('auth/operation-not-allowed')) {
    return {
      title: 'Sign-In Method Disabled',
      locationLabel: 'Authentication · Sign-In Providers',
      message: 'This sign-in method is currently unavailable. Please use another sign-in option or contact the Administrator.',
      technicalDetails: `Sign-in provider is disabled (${rawMessage}).`,
      userTaskPrompt: 'Enable the required sign-in provider in Supabase → Authentication → Sign In / Providers.',
      severity: 'error',
      actionType: 'external_link',
      actionLabel: 'Open Supabase Auth Settings',
      actionUrl: getAuthProvidersUrl(),
      dedupeKey: 'auth-operation-not-allowed',
    };
  }

  if (
    combined.includes('auth/invalid-credential') ||
    combined.includes('auth/invalid-login-credentials') ||
    combined.includes('invalid_login_credentials') ||
    combined.includes('auth/user-not-found') ||
    combined.includes('auth/wrong-password')
  ) {
    return {
      title: 'Invalid Sign-In Credentials',
      locationLabel: 'Sign In · Credentials Verification',
      message:
        'Invalid sign-in credentials. Please verify your email/username and password, or click Forgot Password to reset your access.',
      technicalDetails: `Sign-in rejected (${code || 'auth/invalid-credential'}).`,
      userTaskPrompt:
        'Verify your email/username and password are typed accurately, or use Forgot Password to reset your password.',
      severity: 'warning',
      dedupeKey: 'auth-invalid-credential',
    };
  }

  if (combined.includes('auth/multi-factor-auth-required')) {
    return {
      title: 'Two-Factor Verification Required',
      locationLabel: 'Sign In · Multi-Factor Authentication',
      message: 'Please enter the 6-digit verification code from your authenticator app to finish signing in.',
      technicalDetails: 'Sign-in requires second-factor verification (auth/multi-factor-auth-required).',
      userTaskPrompt: 'Open your authenticator app and enter the active 6-digit TOTP code.',
      severity: 'info',
      dedupeKey: 'auth-mfa-required',
    };
  }

  if (combined.includes('auth/invalid-verification-code') || combined.includes('auth/code-expired')) {
    return {
      title: 'Invalid or Expired Verification Code',
      locationLabel: 'Security · 2FA Authenticator Code',
      message: 'That 6-digit authenticator code is invalid or expired. Wait for a fresh code in your authenticator app and try again.',
      technicalDetails: `Sign-in rejected the 2FA code (${code || 'invalid-verification-code'}).`,
      userTaskPrompt: 'Check your device time sync and enter the latest 6-digit authenticator code.',
      severity: 'warning',
      dedupeKey: 'auth-invalid-mfa-code',
    };
  }

  if (combined.includes('auth/account-deleted')) {
    return {
      title: 'Account Deleted / Access Revoked',
      locationLabel: 'Account Security · Access Revoked',
      message:
        'This account has been deleted by an Administrator and can no longer be used to sign in.',
      technicalDetails: `Access denied due to revoked/deleted account (${code || 'account-deleted'}).`,
      userTaskPrompt: 'Deleted educator accounts are permanently revoked; an Administrator must provision a new account if access is required again.',
      severity: 'error',
      dedupeKey: 'auth-account-deleted',
    };
  }

  if (combined.includes('auth/admin-suspended') || combined.includes('auth/account-suspended')) {
    return {
      title: 'Account Suspended',
      locationLabel: 'Account Security · Access Control',
      message:
        'This account is currently suspended. Contact an Administrator or the Overall Super Admin for review.',
      technicalDetails: `Access denied due to suspended account status (${code || 'account-suspended'}).`,
      userTaskPrompt: 'Contact platform administration to verify account standing.',
      severity: 'warning',
      dedupeKey: 'auth-account-suspended',
    };
  }

  if (combined.includes('auth/requires-recent-login')) {
    return {
      title: 'Recent Sign-In Required',
      locationLabel: 'Account Security · Re-Authentication',
      message:
        'For your protection, please confirm your current password (or re-verify your sign-in) before making this sensitive security change.',
      technicalDetails: 'Sign-in requires recent authentication (auth/requires-recent-login).',
      userTaskPrompt: 'Enter your current password or re-authenticate before updating security settings.',
      severity: 'warning',
      dedupeKey: 'auth-requires-recent-login',
    };
  }

  if (combined.includes('auth/email-already-in-use')) {
    return {
      title: 'Account Already Exists',
      locationLabel: 'Account Registration · Email Address',
      message:
        'Unable to complete registration with that email address. Please sign in with your existing password or reset your password if needed.',
      technicalDetails: `Sign-in returned auth/email-already-in-use.`,
      userTaskPrompt: 'Sign in with your existing account or use Forgot Password if you do not remember your credentials.',
      severity: 'warning',
      dedupeKey: 'auth-email-in-use',
    };
  }

  if (combined.includes('auth/leaked-password')) {
    return {
      title: 'Choose Another Password',
      locationLabel: 'Account Security · Password Field',
      message: 'This password is in a list of passwords that were stolen from other websites, so it is not safe. Please choose another one.',
      technicalDetails: 'Refused by leaked-password protection.',
      userTaskPrompt: 'Choose a password that you use nowhere else.',
      severity: 'warning',
      dedupeKey: 'auth-leaked-password',
    };
  }

  if (combined.includes('auth/same-password')) {
    return {
      title: 'Choose A New Password',
      locationLabel: 'Account Security · Password Field',
      message: 'This is the password you already have. Please choose a different one.',
      technicalDetails: 'The new password is the same as the old one.',
      userTaskPrompt: 'Choose a password that is different from your current one.',
      severity: 'warning',
      dedupeKey: 'auth-same-password',
    };
  }

  if (combined.includes('auth/weak-password')) {
    return {
      title: 'Stronger Password Required',
      locationLabel: 'Account Security · Password Field',
      message:
        'Please choose a stronger password with at least 12 characters including uppercase, lowercase, a number, and a special character.',
      technicalDetails: `Password did not satisfy policy requirements (${code || 'auth/weak-password'}).`,
      userTaskPrompt: 'Use at least 12 characters mixing uppercase, lowercase, numbers, and symbols.',
      severity: 'warning',
      dedupeKey: 'auth-weak-password',
    };
  }

  if (combined.includes('auth/invalid-email')) {
    return {
      title: 'Invalid Email Address',
      locationLabel: 'Form Input · Email Address',
      message: 'Please enter a valid email address (for example: name@example.com).',
      technicalDetails: `Sign-in returned auth/invalid-email.`,
      userTaskPrompt: 'Verify email formatting and try again.',
      severity: 'warning',
      dedupeKey: 'auth-invalid-email',
    };
  }

  if (combined.includes('auth/user-disabled')) {
    return {
      title: 'This account is closed',
      locationLabel: 'Account',
      message:
        'This account is closed. If it belongs to someone under 18, their parent or guardian can open it again in their own Account settings, under My children. Otherwise please write to sportechinnovationsug@gmail.com.',
      technicalDetails: 'Sign-in refused: the account is closed.',
      userTaskPrompt: 'Ask the parent or guardian, or write to Sportech.',
      severity: 'warning',
      dedupeKey: 'auth-user-disabled',
    };
  }

  if (
    combined.includes('auth/too-many-requests') ||
    combined.includes('auth/rate-limited') ||
    combined.includes('quota-exceeded')
  ) {
    return {
      title: 'Temporary Security Cooldown Active',
      locationLabel: 'Account Security · Rate Limit',
      message:
        'Too many attempts were detected. A temporary cooldown is active to protect your account — please wait briefly and try again, or reset your password.',
      technicalDetails: `Temporary authentication rate limit (${code || 'too-many-requests'}).`,
      userTaskPrompt: 'Wait for the temporary cooldown timer to finish before trying again.',
      severity: 'warning',
      dedupeKey: 'auth-too-many-requests',
    };
  }

  // 4. Browser Storage Quota Exceeded
  if (
    errorName === 'quotaexceedederror' ||
    combined.includes('quotaexceedederror') ||
    combined.includes('exceeded the quota')
  ) {
    return {
      title: 'Browser Cache Full',
      locationLabel: 'Browser Storage · localStorage',
      message: 'Your browser local storage is full. Click Clear Cache below so the app can save normally.',
      technicalDetails: `Browser raised QuotaExceededError: ${rawMessage}`,
      userTaskPrompt: 'Check for oversized items written to localStorage and ensure clearSportechOfflineCaches() cleans temporary keys.',
      severity: 'warning',
      actionType: 'clear_cache',
      actionLabel: 'Clear Cache',
      dedupeKey: 'storage-quota-exceeded',
    };
  }

  // 5. Camera / Mic / Screen Share Media Permissions
  if (
    errorName === 'notallowederror' ||
    errorName === 'permissiondeniederror' ||
    combined.includes('permission dismissed') ||
    combined.includes('notallowederror')
  ) {
    return {
      title: 'Camera or Microphone Access Needed',
      locationLabel: 'Live Classroom · Browser Media Permissions',
      message: 'Please allow camera and microphone access in your browser address bar, then try again.',
      technicalDetails: `Browser denied getUserMedia/getDisplayMedia (${errorName || rawMessage}).`,
      userTaskPrompt: 'Verify HTTPS origin and instruct host/user to enable camera/microphone permissions or switch stream mode to YouTube Live.',
      severity: 'warning',
      dedupeKey: 'media-permission-denied',
    };
  }

  if (errorName === 'notfounderror' && (combined.includes('device') || combined.includes('media') || combined.includes('video') || combined.includes('audio'))) {
    return {
      title: 'No Camera or Microphone Found',
      locationLabel: 'Live Classroom · Hardware Device Check',
      message: 'No camera or microphone was detected on your device. Please connect a device and try again.',
      technicalDetails: `navigator.mediaDevices threw NotFoundError (${rawMessage}).`,
      userTaskPrompt: 'Check device hardware availability or switch live session mode to YouTube Live.',
      severity: 'warning',
      dedupeKey: 'media-device-not-found',
    };
  }

  if (errorName === 'notreadableerror' || combined.includes('could not start video source')) {
    return {
      title: 'Camera Currently In Use',
      locationLabel: 'Live Classroom · Video Hardware Lock',
      message: 'Your camera or microphone is being used by another app. Close other video apps and try again.',
      technicalDetails: `Media device hardware lock (NotReadableError): ${rawMessage}`,
      userTaskPrompt: 'Instruct host to close Zoom/Meet/Teams or another browser tab locking the camera.',
      severity: 'warning',
      dedupeKey: 'media-device-busy',
    };
  }

  // 6. Database payload / field errors
  if (rawMessage.includes('Unsupported field value: undefined')) {
    const fieldMatch = rawMessage.match(/in field (\w+)/);
    const fieldName = fieldMatch ? ` (${fieldMatch[1]})` : '';
    return {
      title: 'Missing Required Information',
      locationLabel: fieldMatch ? `Form Validation · Field "${fieldMatch[1]}"` : 'Saved Data · Undefined Field',
      message: 'Please make sure all required fields are filled in before saving.',
      technicalDetails: `Save rejected due to undefined field${fieldName}: ${rawMessage}`,
      userTaskPrompt: `Check the form for undefined values in field${fieldName} before saving.`,
      severity: 'error',
      dedupeKey: 'firestore-undefined-field',
    };
  }

  if (
    combined.includes('exceeds the maximum allowed size') ||
    combined.includes('invalid-argument') ||
    combined.includes('longer than 1048487')
  ) {
    return {
      title: 'File or Content Too Large',
      locationLabel: 'Upload / Form Content · Size Limit',
      message: 'Your file or image is too large to upload directly. Please choose a smaller file or paste a web link instead.',
      technicalDetails: `Save rejected (invalid-argument / payload too large): ${rawMessage}`,
      userTaskPrompt: 'Compress uploaded images/attachments further or enforce client-side size validation before saving.',
      severity: 'warning',
      dedupeKey: 'firestore-payload-too-large',
    };
  }

  if (combined.includes('failed-precondition')) {
    return {
      title: 'Data View Needs Refresh',
      locationLabel: `Records · Query Precondition${parsedPath ? ` (${parsedPath})` : ''}`,
      message: 'Some data could not be loaded right now. Please refresh the page and try again.',
      technicalDetails: `Query failed-precondition: ${rawMessage}`,
      userTaskPrompt: 'Check the query and the table definition in supabase/migrations; reproduce locally with the browser console open.',
      severity: 'error',
      actionType: 'reload',
      actionLabel: 'Refresh Page',
      dedupeKey: 'firestore-failed-precondition',
    };
  }

  // 7. Permissions & Session
  if (combined.includes('permission-denied') || combined.includes('missing or insufficient permissions')) {
    return {
      title: 'Permission Required',
      locationLabel: `Access Rules${parsedPath ? ` · ${parsedPath}` : ''}`,
      message: 'You do not have permission to view or change this item. Please make sure you are signed in with the right account.',
      technicalDetails: `Access denied for ${parsedOperation || 'operation'} at path "${parsedPath || 'unknown'}": ${rawMessage}`,
      userTaskPrompt: 'Check the row-level security policies for this table in supabase/migrations and the user\'s role (profiles / admins records).',
      severity: 'error',
      actionType: 'signin',
      actionLabel: 'Sign In',
      dedupeKey: 'firestore-permission-denied',
    };
  }

  if (combined.includes('unauthenticated')) {
    return {
      title: 'Please Sign In',
      locationLabel: 'Authentication · Session Expired',
      message: 'Your session has ended. Please sign in again to continue.',
      technicalDetails: `Unauthenticated request rejected (${rawMessage})${parsedPath ? ` at ${parsedPath}` : ''}.`,
      userTaskPrompt: 'Prompt user to sign in again; verify the sign-in session is kept in the browser.',
      severity: 'warning',
      actionType: 'signin',
      actionLabel: 'Sign In',
      dedupeKey: 'firestore-unauthenticated',
    };
  }

  // 8. Timeouts / Offline / Network / Unavailable
  if (
    combined.includes('auth/network-timeout') ||
    combined.includes('firestore/timeout') ||
    combined.includes('timed out')
  ) {
    return {
      title: 'Connection Timed Out',
      locationLabel: 'Network / Authentication · Timeout Watchdog',
      message: 'This took too long to respond. Please check your internet connection and try again.',
      technicalDetails: `Operation exceeded client watchdog timeout (${code || 'timeout'}): ${rawMessage}`,
      userTaskPrompt: 'Check Supabase service status, allowed redirect URLs, or user network connectivity.',
      severity: 'warning',
      actionType: 'retry',
      actionLabel: 'Try Again',
      dedupeKey: 'network-timeout',
    };
  }

  if (
    combined.includes('auth/network-request-failed') ||
    combined.includes('client is offline') ||
    combined.includes('unavailable') ||
    combined.includes('deadline-exceeded') ||
    combined.includes('failed to get document') ||
    combined.includes('networkerror') ||
    combined.includes('failed to fetch') ||
    combined.includes('load failed') ||
    combined.includes('err_internet_disconnected')
  ) {
    return {
      title: 'Internet Connection Issue',
      locationLabel: 'Network · Cloud Sync Unreachable',
      message: 'We could not connect right now. Please check your internet connection and try again.',
      technicalDetails: `Network/Cloud backend unreachable (${code || rawMessage}).`,
      userTaskPrompt: 'Verify user network connectivity and Supabase/Cloudflare service availability.',
      severity: 'warning',
      actionType: 'retry',
      actionLabel: 'Try Again',
      dedupeKey: 'network-offline',
    };
  }

  if (combined.includes('not-found')) {
    return {
      title: 'Item Not Found',
      locationLabel: `Records${parsedPath ? ` · ${parsedPath}` : ''}`,
      message: 'This item could not be found. It may have been moved or removed. Please refresh the list.',
      technicalDetails: `Record not found: ${rawMessage}`,
      userTaskPrompt: 'Refresh local state after deletion or verify referenced document ID exists.',
      severity: 'warning',
      actionType: 'retry',
      actionLabel: 'Refresh',
      dedupeKey: 'firestore-not-found',
    };
  }

  if (combined.includes('already-exists')) {
    return {
      title: 'Already Exists',
      locationLabel: 'Form Record · Duplicate Key',
      message: 'An item with this name or ID already exists. Please use a different name.',
      technicalDetails: `Save rejected with already-exists: ${rawMessage}`,
      userTaskPrompt: 'Generate unique document IDs or check duplicate validation before create.',
      severity: 'warning',
      dedupeKey: 'firestore-already-exists',
    };
  }

  // 9. YouTube / Embedded Stream Warnings
  if (combined.includes('youtube') && (combined.includes('embed') || combined.includes('unavailable') || combined.includes('restricted') || combined.includes('postmessage'))) {
    return {
      title: 'Video Playback Issue',
      locationLabel: 'Video / Live Stream Player · YouTube Embed',
      message: 'This video could not be played here. Please try opening it directly or ask the instructor to update the link.',
      technicalDetails: `YouTube iframe reported embedding or playback error: ${rawMessage}`,
      userTaskPrompt: 'Ensure YouTube URL uses youtube.com/live/ID or youtu.be/ID and "Allow embedding" is turned ON in YouTube Studio.',
      severity: 'warning',
      dedupeKey: 'youtube-embed-warning',
    };
  }

  // 10. Plain readable text fallback
  const cleanMsg =
    rawMessage.length > 4 && rawMessage.length < 240 && !rawMessage.includes('{') && !rawMessage.includes('"authInfo"')
      ? rawMessage
      : fallback;

  return {
    title: 'Something Went Wrong',
    locationLabel: parsedPath ? `Records · ${parsedPath}` : 'Application Runtime',
    message: cleanMsg,
    technicalDetails: rawMessage || fallback,
    userTaskPrompt: 'Inspect raw error text, source location, and stack context in this report, then reproduce and patch.',
    severity: 'error',
    actionType: 'retry',
    actionLabel: 'Try Again',
  };
}

/**
 * Extracts a concise, user-friendly error message from an exception.
 */
export function getReadableErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.'
): string {
  const details = getActionableErrorDetails(error, fallback);
  return details.message;
}

