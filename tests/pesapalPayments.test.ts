import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafePaymentId, pesapalResult, resolvePaymentsConfig } from '../src/utils/pesapalPayments';

test('Pesapal status codes map to Sportech results', () => {
  assert.equal(pesapalResult(1), 'paid');
  assert.equal(pesapalResult('2'), 'failed');
  assert.equal(pesapalResult(3), 'reversed');
  assert.equal(pesapalResult(0), 'pending');
  assert.equal(pesapalResult(undefined), 'pending');
});

test('payments stay off until every secret is set, and stay in the sandbox unless told "live"', () => {
  const site = 'https://sportech.example.test';
  const full = {
    PESAPAL_CONSUMER_KEY: 'k',
    PESAPAL_CONSUMER_SECRET: 's',
    SUPABASE_SECRET_KEY: 'x',
    SUPABASE_URL: 'https://db.example.test/',
  };
  assert.equal(resolvePaymentsConfig({ ...full, PESAPAL_CONSUMER_SECRET: '' }, site), null);
  assert.equal(resolvePaymentsConfig({ ...full, SUPABASE_SECRET_KEY: undefined }, site), null);
  const cfg = resolvePaymentsConfig(full, site)!;
  assert.equal(cfg.mode, 'sandbox');
  assert.equal(cfg.supabaseUrl, 'https://db.example.test');
  assert.equal(resolvePaymentsConfig({ ...full, PESAPAL_MODE: 'LIVE' }, site)!.mode, 'live');
  assert.equal(resolvePaymentsConfig({ ...full, PESAPAL_MODE: 'production' }, site)!.mode, 'sandbox');
});

test('payment ids are checked before use', () => {
  assert.equal(isSafePaymentId('abc_DEF-123'), true);
  assert.equal(isSafePaymentId('a b'), false);
  assert.equal(isSafePaymentId('x'.repeat(129)), false);
  assert.equal(isSafePaymentId(42), false);
});
