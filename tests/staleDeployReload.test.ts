/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { handleWorkerRequest } from '../worker';
import { installStaleDeployHandler, isReloadUnderWay, isStaleDeployError, reloadOnceForNewVersion } from '../src/utils/staleDeployReload';

// Task 9.10: reload once when a new version went live while the site was open.
function memoryStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

describe('stale deploy recovery (task 9.10)', () => {
  it('recognises the browser errors for missing code files', () => {
    for (const msg of [
      'TypeError: Failed to fetch dynamically imported module: https://x.dev/assets/MyAccountPage-CjFl6nZv.js',
      'TypeError: error loading dynamically imported module',
      'TypeError: Importing a module script failed.',
      'Error: Unable to preload CSS for /assets/index-abc.css',
    ]) {
      assert.equal(isStaleDeployError(new Error(msg)), true, msg);
    }
    assert.equal(isStaleDeployError('Failed to fetch dynamically imported module: /assets/a.js'), true);
  });

  it('ignores ordinary errors', () => {
    assert.equal(isStaleDeployError(new Error('Minified React error #300')), false);
    assert.equal(isStaleDeployError(new TypeError('Failed to fetch')), false);
    assert.equal(isStaleDeployError(null), false);
  });

  it('reloads once, then not again within 30 seconds (no reload loop)', () => {
    const storage = memoryStorage(); let reloads = 0; let t = 1_000_000;
    const deps = { storage, now: () => t, reload: () => { reloads++; } };
    assert.equal(reloadOnceForNewVersion(deps), true);
    t += 5_000;
    assert.equal(reloadOnceForNewVersion(deps), false);
    t += 30_000;
    assert.equal(reloadOnceForNewVersion(deps), true);
    assert.equal(reloads, 2);
  });

  it('is wired into start-up, the error screen and background errors', () => {
    assert.match(fs.readFileSync('src/main.tsx', 'utf8'), /installStaleDeployHandler\(\);/);
    const eb = fs.readFileSync('src/components/ErrorBoundary.tsx', 'utf8');
    assert.match(eb, /isStaleDeployError\(error\) && reloadOnceForNewVersion\(\)/);
    assert.match(eb, /Loading the latest version of Sportech/);
    assert.match(fs.readFileSync('src/utils/runtimeMonitor.ts', 'utf8'), /isStaleDeployError\(event\.reason\) && reloadOnceForNewVersion\(\)/);
  });
});

// 26 Dec 2026: blank page and "reading 'default'" crashes around a release.
describe('pages survive a release', () => {
  it('leaves the original error alone and treats a running reload as handled', () => {
    const listeners: Record<string, (e: unknown) => void> = {};
    let reloads = 0;
    const g = globalThis as Record<string, unknown>;
    g.window = {
      sessionStorage: memoryStorage(),
      location: { reload: () => { reloads++; } },
      addEventListener: (name: string, fn: (e: unknown) => void) => { listeners[name] = fn; },
    };
    try {
      installStaleDeployHandler();
      let cancelled = false;
      listeners['vite:preloadError']({ preventDefault: () => { cancelled = true; } });
      assert.equal(cancelled, false, 'cancelling makes the page crash while it waits for the reload');
      assert.equal(reloads, 1);
      assert.equal(isReloadUnderWay(), true);
      assert.equal(reloadOnceForNewVersion(), true, 'the error screen must see that a reload is under way');
      assert.equal(reloads, 1);
    } finally {
      delete g.window;
    }
  });

  it('answers a missing code file with "not found", never with the home page', async () => {
    const env = { ASSETS: { fetch: async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }) } };
    const get = (path: string) => handleWorkerRequest(new Request('https://x.dev' + path), env as never);
    const gone = await get('/assets/ShopPage-old.js');
    assert.equal(gone.status, 404);
    assert.equal(gone.headers.get('cache-control'), 'no-store');
    assert.doesNotMatch(await gone.text(), /doctype/);
    assert.equal((await get('/some/page')).status, 200);
  });

  function boot(storage: unknown, started = false) {
    const on: Record<string, (e: unknown) => void> = {};
    const timers: Array<{ fn: () => void; ms: number }> = [];
    const shown: string[] = [];
    let reloads = 0;
    const el = () => ({ style: {}, setAttribute() {}, appendChild() {}, addEventListener() {}, remove() {}, set textContent(t: string) { shown.push(t); } });
    const window = {
      location: { origin: 'https://x.dev', reload: () => { reloads++; } },
      addEventListener: (n: string, fn: (e: unknown) => void) => { on[n] = fn; },
    };
    const document = {
      readyState: 'interactive', body: { appendChild() {} }, createElement: el,
      getElementById: (id: string) => (id === 'root' ? { childElementCount: started ? 1 : 0 } : null),
    };
    vm.runInNewContext(fs.readFileSync('public/start-recovery.js', 'utf8'), {
      window, document, sessionStorage: storage, Date, JSON, setTimeout: (fn: () => void, ms: number) => timers.push({ fn, ms }),
    });
    const fail = (src: string) => on.error({ target: { tagName: 'SCRIPT', src } });
    return { fail, timers, shown, reloads: () => reloads };
  }

  it('loads again when the app never started, at most 3 times, then shows a message', () => {
    const storage = memoryStorage();
    const waits: number[] = [];
    for (let i = 0; i < 3; i++) {
      const page = boot(storage);
      page.fail('https://x.dev/assets/index-new.js');
      page.fail('https://x.dev/assets/index-new.js');
      assert.equal(page.timers.length, 1);
      waits.push(page.timers[0].ms);
      page.timers[0].fn();
      assert.equal(page.reloads(), 1);
    }
    assert.deepEqual(waits, [1000, 3000, 6000]);
    const last = boot(storage);
    last.fail('https://x.dev/assets/index-new.js');
    assert.equal(last.timers.length, 0);
    assert.match(last.shown.join(' '), /could not load.*Try again/);
  });

  it('does nothing once the app has started, for other addresses, or when storage is blocked', () => {
    const running = boot(memoryStorage(), true);
    running.fail('https://x.dev/assets/ShopPage.js');
    assert.equal(running.timers.length, 0);
    const other = boot(memoryStorage());
    other.fail('https://elsewhere.dev/assets/x.js');
    assert.equal(other.timers.length, 0);
    const blocked = boot({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
    blocked.fail('https://x.dev/assets/index.js');
    assert.equal(blocked.timers.length, 0);
    assert.match(blocked.shown.join(' '), /Try again/);
  });

  it('runs before the app code', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    assert.ok(html.indexOf('/start-recovery.js') > 0 && html.indexOf('/start-recovery.js') < html.indexOf('/src/main.tsx'));
  });
});
