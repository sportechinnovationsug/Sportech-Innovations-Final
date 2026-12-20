import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider, type AppCheck } from 'firebase/app-check';
import { getAuth, type Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { getFirestore, initializeFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { dispatchRuntimeNotice } from '../utils/safeHelpers';
import { BACKEND_PROVIDER } from '../backend/supabase/client';

/** On the Supabase backend Firebase is idle: no App Check, no Firestore start-up probe. */
const FIREBASE_ACTIVE = BACKEND_PROVIDER === 'firebase';

const app = initializeApp(firebaseConfig);

const isBrowser = typeof window !== 'undefined';

/**
 * Resolves the active reCAPTCHA v3 / Enterprise site key for Firebase App Check
 * without hardcoding credentials in source.
 */
export function resolveAppCheckSiteKey(
  envSiteKey?: string | null,
  configSiteKey?: string | null
): string {
  const fromEnv = typeof envSiteKey === 'string' ? envSiteKey.trim() : '';
  if (fromEnv) return fromEnv;
  const fromConfig = typeof configSiteKey === 'string' ? configSiteKey.trim() : '';
  return fromConfig;
}

export let appCheckInstance: AppCheck | null = null;

if (isBrowser && FIREBASE_ACTIVE) {
  const metaEnv = (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env;
  const isDevBuild = Boolean(metaEnv?.DEV);
  const debugToken = typeof metaEnv?.VITE_APPCHECK_DEBUG_TOKEN === 'string'
    ? metaEnv.VITE_APPCHECK_DEBUG_TOKEN.trim()
    : '';
  // Never permit App Check debug tokens in production builds
  if (isDevBuild && debugToken) {
    (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken === 'true' ? true : debugToken;
  }

  const siteKey = resolveAppCheckSiteKey(
    typeof metaEnv?.VITE_FIREBASE_APPCHECK_SITE_KEY === 'string'
      ? metaEnv.VITE_FIREBASE_APPCHECK_SITE_KEY
      : '',
    firebaseConfig?.recaptchaSiteKey
  );

  if (siteKey) {
    try {
      appCheckInstance = initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch (err) {
      console.warn('Firebase App Check initialization skipped:', err);
    }
  }
}

// CRITICAL: Pass firebaseConfig.firestoreDatabaseId for custom provisioned databases.
// Use experimentalAutoDetectLongPolling so standard WebChannel runs fast without saturating
// browser HTTP connections during login/onSnapshot, while still falling back on restricted proxies.
// On Supabase, Firebase's sign-in and database are never started (task 9.5): starting
// them made phones load a Google script that the site no longer needs.
export const db: Firestore = !FIREBASE_ACTIVE
  ? (null as unknown as Firestore)
  : isBrowser
  ? initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      firebaseConfig.firestoreDatabaseId
    )
  : getFirestore(app, firebaseConfig.firestoreDatabaseId);

export const auth: Auth = FIREBASE_ACTIVE ? getAuth(app) : (null as unknown as Auth);

// Test Firestore connection on boot when browser is online
export async function testConnection() {
  if (!FIREBASE_ACTIVE) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    dispatchRuntimeNotice({
      severity: 'warning',
      title: 'Offline Mode Active',
      message: 'Your browser is offline. Sportech loaded local cached content where available.',
      userTaskPrompt: 'Reconnect to the internet and click "Retry Connection" to sync live cloud data.',
      actionType: 'retry',
      actionLabel: 'Retry Connection',
      source: 'firebase.config',
      dedupeKey: 'network-offline',
    });
    return;
  }
  try {
    await Promise.race([
      getDocFromServer(doc(db, 'test', 'connection')),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('startup-probe-timeout')), 6000)
      ),
    ]);
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err || '');
    const lower = raw.toLowerCase();
    // Ignore permission-denied or benign cold-start probe timeout; only surface quota or explicit network failures
    if (lower.includes('quota') || lower.includes('resource-exhausted')) {
      const projectId = firebaseConfig?.projectId || 'ai-studio-applet-webapp-540b4';
      const dbId = firebaseConfig?.firestoreDatabaseId || '(default)';
      dispatchRuntimeNotice({
        severity: 'error',
        title: 'Database Quota Reached',
        message: 'Cloud Firestore daily free quota has been reached.',
        userTaskPrompt: 'Administrators can click "Open Firebase Console" to upgrade quota, or retry tomorrow.',
        actionType: 'external_link',
        actionLabel: 'Open Firebase Console',
        actionUrl: `https://console.firebase.google.com/project/${projectId}/firestore/databases/${dbId}/data?openUpgradeDialog=true`,
        source: 'firebase.config',
        dedupeKey: 'firestore-quota-exceeded',
      });
    } else if (
      lower.includes('failed to fetch') ||
      (typeof navigator !== 'undefined' && navigator.onLine === false)
    ) {
      dispatchRuntimeNotice({
        severity: 'warning',
        title: 'Cloud Database Unreachable',
        message: 'Could not reach Cloud Firestore during startup.',
        userTaskPrompt: 'Check your internet connection or firewall, then click "Retry Connection".',
        actionType: 'retry',
        actionLabel: 'Retry Connection',
        source: 'firebase.config',
        dedupeKey: 'network-offline',
      });
    }
  }
}

if (isBrowser) {
  testConnection();
}

export default app;
