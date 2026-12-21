/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isStaleDeployError, reloadOnceForNewVersion } from '../src/utils/staleDeployReload';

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
