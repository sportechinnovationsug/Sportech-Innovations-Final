/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Task 10.1v: a version that fails its checks must never reach the live site.
test('the live site is only released after the checks pass', () => {
  const deploy = fs.readFileSync('.github/workflows/deploy.yml', 'utf8');
  assert.match(deploy, /checks:\s+uses: \.\/\.github\/workflows\/checks\.yml/);
  assert.match(deploy, /deploy:\s+needs: checks\s/);
  assert.doesNotMatch(deploy, /if: *(\$\{\{ *)?(always|failure|!cancelled)\(/);

  const checks = fs.readFileSync('.github/workflows/checks.yml', 'utf8');
  for (const command of ['npm ci', 'npm run lint', 'npm test', 'npm run build']) {
    assert.ok(checks.includes(`run: ${command}\n`), `${command} must be one of the checks`);
  }
  assert.doesNotMatch(checks, /continue-on-error|\|\| true/);
  assert.doesNotMatch(checks, /secrets\./, 'the checks also run on pull requests and must not use secrets');
});
