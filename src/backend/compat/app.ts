/**
 * firebase/app compatibility: `initializeApp(config, name)` / `getApps()`.
 * The app only creates a named "secondary" app so that administrators can
 * create staff accounts without being signed out. On Supabase that is an
 * isolated auth client (see getAuth in ./auth).
 */
import * as fapp from 'firebase/app';
import { BACKEND_PROVIDER } from '../supabase/client';

const IS_SUPABASE = BACKEND_PROVIDER === 'supabase';

interface SbApp {
  name: string;
  options: Record<string, unknown>;
}

const sbApps = new Map<string, SbApp>();

function sbInitializeApp(options: Record<string, unknown> = {}, name = '[DEFAULT]'): SbApp {
  const existing = sbApps.get(name);
  if (existing) return existing;
  const app = { name, options };
  sbApps.set(name, app);
  return app;
}

function sbGetApps(): SbApp[] {
  return [...sbApps.values()];
}

export const initializeApp = (IS_SUPABASE ? sbInitializeApp : fapp.initializeApp) as typeof fapp.initializeApp;
export const getApps = (IS_SUPABASE ? sbGetApps : fapp.getApps) as typeof fapp.getApps;
