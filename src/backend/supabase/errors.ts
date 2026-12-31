/**
 * Translates Supabase / PostgREST / Postgres / Auth errors into the
 * Firebase-style error codes the app already understands
 * (src/firebase/errors.ts), so every existing user-facing message,
 * recovery hint and runtime alert keeps working unchanged.
 */

export interface AppBackendError extends Error {
  code: string;
  details?: string;
  hint?: string;
  status?: number;
  cause?: unknown;
}

const POSTGRES_CODE_MAP: Readonly<Record<string, string>> = {
  '42501': 'permission-denied', // RLS / guard trigger denial
  '23514': 'permission-denied', // check constraint (Firestore schema rules returned permission-denied)
  '23502': 'permission-denied', // not-null (missing required field)
  '22P02': 'invalid-argument', // invalid input syntax
  '22023': 'failed-precondition', // business rule (e.g. insufficient stock)
  '23505': 'already-exists',
  '23503': 'failed-precondition', // foreign key (parent missing)
  PGRST116: 'not-found', // .single() found no row
  PGRST301: 'unauthenticated', // JWT expired / invalid
  PGRST302: 'unauthenticated',
  '57014': 'deadline-exceeded',
  '40001': 'aborted', // serialization failure
  '40P01': 'aborted', // deadlock
};

const AUTH_CODE_MAP: Readonly<Record<string, string>> = {
  invalid_credentials: 'auth/invalid-credential',
  email_exists: 'auth/email-already-in-use',
  user_already_exists: 'auth/email-already-in-use',
  identity_already_exists: 'auth/credential-already-in-use',
  weak_password: 'auth/weak-password',
  email_address_invalid: 'auth/invalid-email',
  validation_failed: 'auth/invalid-email',
  email_not_confirmed: 'auth/email-not-verified',
  user_not_found: 'auth/user-not-found',
  user_banned: 'auth/user-disabled',
  over_request_rate_limit: 'auth/too-many-requests',
  over_email_send_rate_limit: 'auth/too-many-requests',
  over_sms_send_rate_limit: 'auth/too-many-requests',
  otp_expired: 'auth/expired-action-code',
  flow_state_expired: 'auth/expired-action-code',
  bad_code_verifier: 'auth/invalid-action-code',
  mfa_verification_failed: 'auth/invalid-verification-code',
  mfa_challenge_expired: 'auth/code-expired',
  mfa_factor_not_found: 'auth/multi-factor-info-not-found',
  insufficient_aal: 'auth/multi-factor-auth-required',
  reauthentication_needed: 'auth/requires-recent-login',
  reauthentication_not_valid: 'auth/invalid-verification-code',
  session_not_found: 'auth/requires-recent-login',
  session_expired: 'auth/requires-recent-login',
  refresh_token_not_found: 'auth/requires-recent-login',
  provider_disabled: 'auth/operation-not-allowed',
  signup_disabled: 'auth/operation-not-allowed',
  email_provider_disabled: 'auth/operation-not-allowed',
  same_password: 'auth/same-password',
  not_admin: 'permission-denied',
};

type RawError = {
  code?: unknown;
  message?: unknown;
  details?: unknown;
  hint?: unknown;
  status?: unknown;
  name?: unknown;
  __isAuthError?: boolean;
  /** Why Supabase refuses a password: length, characters or pwned (in a list of stolen passwords). */
  reasons?: unknown;
};

function isNetworkFailure(message: string): boolean {
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|ECONNREFUSED|ETIMEDOUT/i.test(
    message
  );
}

export function toAppError(error: unknown, fallbackMessage = 'Request failed.'): AppBackendError {
  if (error && typeof error === 'object' && typeof (error as AppBackendError).code === 'string' &&
      (error as { __sportechMapped?: boolean }).__sportechMapped) {
    return error as AppBackendError;
  }

  const raw = (error && typeof error === 'object' ? error : {}) as RawError;
  const message = typeof raw.message === 'string' && raw.message ? raw.message : String(error || fallbackMessage);
  const rawCode = typeof raw.code === 'string' ? raw.code : '';
  const status = typeof raw.status === 'number' ? raw.status : undefined;
  const isAuthError = raw.__isAuthError === true || String(raw.name || '').startsWith('Auth');

  let code = 'unknown';
  if (isAuthError) {
    code = AUTH_CODE_MAP[rawCode] || (status === 429 ? 'auth/too-many-requests' : 'auth/internal-error');
    // Leaked-password protection (Auth settings): the rules of the app are met, but the password was stolen somewhere.
    if (code === 'auth/weak-password' && Array.isArray(raw.reasons) && raw.reasons.length === 1 && raw.reasons[0] === 'pwned') code = 'auth/leaked-password';
    // "Current password required": not about the email address.
    if (code === 'auth/invalid-email' && /current[_ ]password/i.test(message)) code = 'auth/requires-recent-login';
    if (code === 'auth/internal-error' && /invalid login credentials/i.test(message)) {
      code = 'auth/invalid-credential';
    }
  } else if (POSTGRES_CODE_MAP[rawCode]) {
    code = POSTGRES_CODE_MAP[rawCode];
  } else if (status === 401) {
    code = 'unauthenticated';
  } else if (status === 403) {
    code = 'permission-denied';
  } else if (status === 404) {
    code = 'not-found';
  } else if (isNetworkFailure(message)) {
    code = isAuthError ? 'auth/network-request-failed' : 'unavailable';
  }

  const mapped = new Error(message) as AppBackendError & { __sportechMapped: boolean };
  mapped.name = 'SportechBackendError';
  mapped.code = code;
  mapped.details = typeof raw.details === 'string' ? raw.details : undefined;
  mapped.hint = typeof raw.hint === 'string' ? raw.hint : undefined;
  mapped.status = status;
  mapped.cause = error;
  mapped.__sportechMapped = true;
  return mapped;
}

export function permissionDenied(message = 'Missing or insufficient permissions.'): AppBackendError {
  return toAppError({ code: '42501', message });
}

export function notFound(message = 'No document to update.'): AppBackendError {
  return toAppError({ code: 'PGRST116', message });
}
