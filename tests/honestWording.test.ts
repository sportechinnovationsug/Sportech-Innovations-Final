/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getPaymentsModeOnce } from '../src/services/paymentsService';

const read = (p: string) => fs.readFileSync(p, 'utf8');
function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? files(p) : /\.tsx?$/.test(d.name) ? [p] : [];
  });
}

describe('no unproven claims on public pages (task 10.1w)', () => {
  // Admin-only screens, generated text and the archived security report are not public pages.
  const publicFiles = files('src').filter((p) => !/[\\/](admin|generated)[\\/]|AdminPage|ShopAdminWorkspace|securityReadinessPdf|firebase[\\/]/.test(p));
  const claims = [
    /\baccredited\b/i,
    /accreditation/i,
    /Google Cloud Infrastructure/i,
    /Verified (Competition|Athletic|Equipment|sports gear)/i,
    /100% Authentic/i,
    /Official (sports|equipment|competition)/i,
    /registered division/i,
  ];
  for (const claim of claims) {
    it(`does not say ${claim}`, () => {
      assert.deepEqual(publicFiles.filter((p) => claim.test(read(p))), []);
    });
  }
});

describe('test payments are clearly marked (task 10.1w)', () => {
  it('every screen that can start a payment shows the notice', () => {
    const starters = files('src').filter((p) => p.endsWith('.tsx') && /startOnlinePayment\(/.test(read(p)));
    assert.ok(starters.length >= 2);
    for (const p of starters) assert.match(read(p), /<PaymentTestNotice/, p);
  });

  it('follows the server setting, asks once, and asks again after a failure', async () => {
    const original = globalThis.fetch;
    let calls = 0;
    let ok = false;
    globalThis.fetch = (async () => {
      calls++;
      return new Response(JSON.stringify({ ok: true, configured: true, mode: 'sandbox' }), { status: ok ? 200 : 500 });
    }) as typeof fetch;
    try {
      assert.equal(await getPaymentsModeOnce(), null);
      ok = true;
      assert.equal((await getPaymentsModeOnce())?.mode, 'sandbox');
      await getPaymentsModeOnce();
      assert.equal(calls, 2);
    } finally {
      globalThis.fetch = original;
    }
  });
});
