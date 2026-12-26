/**
 * Task 9.10: recover when a new version of the site goes live while someone has it open.
 *
 * Each deploy gives the site's code files new names, and the old files are removed. A browser
 * that loaded the old version still asks for the old file names when it opens a page it hasn't
 * visited yet (for example My Account or the Shop), gets "Failed to fetch dynamically imported
 * module", and used to show "Something went wrong". The page itself (index.html) is never cached,
 * so reloading once fetches the new version and everything works again.
 *
 * To avoid a reload loop if a file is genuinely broken, we reload at most once per 30 seconds.
 */

const STORAGE_KEY = 'sportech-stale-deploy-reload-at';
const MIN_GAP_MS = 30_000;

const STALE_CHUNK_PATTERNS: RegExp[] = [
  /Failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /Importing a module script failed/i,
  /Unable to preload CSS/i,
  /is not a valid JavaScript MIME type/i,
  /ChunkLoadError/i,
  /Loading chunk [\w-]+ failed/i,
];

/** True when an error means "this tab is running an old version whose files are gone". */
export function isStaleDeployError(error: unknown): boolean {
  if (!error) return false;
  const text =
    typeof error === 'string'
      ? error
      : `${(error as { name?: string }).name || ''}: ${(error as { message?: string }).message || ''}`;
  return STALE_CHUNK_PATTERNS.some((pattern) => pattern.test(text));
}

// A reload takes a moment on a slow connection, and the app keeps running until then. While one
// is under way, every further "file is missing" error is answered with "already reloading".
const RELOAD_UNDER_WAY_MS = 15_000;
let reloadStartedAt = 0;

/** True while the page is being reloaded to fetch the new version. */
export function isReloadUnderWay(now: number = Date.now()): boolean {
  return reloadStartedAt > 0 && now - reloadStartedAt < RELOAD_UNDER_WAY_MS;
}

interface ReloadDeps {
  now?: () => number;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  reload?: () => void;
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Reload the page to pick up the new version, unless we already did so in the last 30 seconds.
 * Returns true when a reload was started or is already under way.
 */
export function reloadOnceForNewVersion(deps: ReloadDeps = {}): boolean {
  const now = (deps.now || Date.now)();
  if (!deps.reload && isReloadUnderWay(now)) return true;
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  const reload =
    deps.reload || (() => (typeof window !== 'undefined' ? window.location.reload() : undefined));
  try {
    const last = Number(storage?.getItem(STORAGE_KEY) || 0);
    if (last && now - last < MIN_GAP_MS) return false;
    storage?.setItem(STORAGE_KEY, String(now));
  } catch {
    // Storage unavailable (private mode): still reload once; the browser keeps us from looping
    // because the fresh page load starts with the new file names.
  }
  if (!deps.reload) reloadStartedAt = now;
  reload();
  return true;
}

let installed = false;

/**
 * Listen for Vite's "a file of this page failed to load" event and reload once.
 *
 * The event must not be cancelled: cancelling it makes the import finish with nothing in it, and
 * the page then crashed ("reading 'default'") while it waited for the reload. Left alone, the
 * original error reaches ErrorBoundary, which shows "Loading the latest version" instead.
 */
export function installStaleDeployHandler(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('vite:preloadError', () => {
    reloadOnceForNewVersion();
  });
}
