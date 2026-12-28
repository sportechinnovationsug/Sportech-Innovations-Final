/// <reference types="node" />
// Sportech Fitness, piece F15: paid programmes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newProgramme, priceOf } from '../src/services/fitness/fitnessProgrammesService';
import { adminPaymentsToCsv, type AdminPayment } from '../src/services/paymentsService';
import { PaymentError, resetPesapalCaches, startPayment, type PaymentsConfig } from '../src/utils/pesapalPayments';

test('a price is typed with or without commas; empty is free', () => {
  assert.deepEqual(['20,000', '20 000', '1000', '', ' ', '0', '5000000'].map(priceOf), [20000, 20000, 1000, 0, 0, 0, 5000000]);
  for (const wrong of ['999', '5000001', '-5000', '20.5', 'UGX 20000', '1e4']) assert.equal(priceOf(wrong), null, wrong);
  assert.equal(newProgramme().priceUgx, 0);
});

const PROGRAMME = '0b1c2d3e-0000-4000-8000-00000000000a';
async function start(purpose: string, targetId: string, email = 'sportechinnovationsug@gmail.com') {
  resetPesapalCaches();
  const sent: Record<string, Record<string, unknown>> = {};
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const answer: Array<[string, unknown]> = [
      ['payment_start', [{ payment_id: 'pay1', amount: 20000, currency: 'UGX', description: 'x', email: null, display_name: null }]],
      ['payment_set_tracking', null],
      ['RequestToken', { token: 't' }],
      ['RegisterIPN', { ipn_id: 'i' }],
      ['SubmitOrderRequest', { order_tracking_id: 'trk1', redirect_url: 'https://pesapal.test/pay' }],
    ];
    const [name, body] = answer.find(([n]) => url.includes(n))!;
    sent[name] = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  const cfg = { mode: 'sandbox', consumerKey: 'k', consumerSecret: 's', supabaseUrl: 'https://db.test', supabaseSecretKey: 'x', siteOrigin: 'https://site.test', fetcher } as PaymentsConfig;
  await startPayment(cfg, { uid: 'u1', verifiedEmail: email, purpose: purpose as never, targetId });
  return sent;
}

test('paying for a programme leads back to that programme, also for a child', async () => {
  for (const target of [PROGRAMME, `${PROGRAMME}_kid123`]) {
    const sent = await start('fitness_programme', target);
    assert.equal(sent.payment_start.p_target_id, target);
    assert.equal(sent.SubmitOrderRequest.callback_url, `https://site.test/?section=sportech-fitness&programme=${PROGRAMME}&payment=pay1`);
  }
});

test('courses and the Shop lead back as before, and anything else is refused', async () => {
  assert.equal((await start('course_enrolment', 'c1')).SubmitOrderRequest.callback_url, 'https://site.test/?section=sportech-education&payment=pay1');
  assert.equal((await start('shop_order', 'o1')).SubmitOrderRequest.callback_url, 'https://site.test/?section=sportech-shop&payment=pay1');
  await assert.rejects(start('toString', 'x1'), PaymentError);
  await assert.rejects(start('fitness_programme', 'a b'), PaymentError);
  await assert.rejects(start('fitness_programme', PROGRAMME, 'someone@example.com'), /coming soon/);
});

test('the spreadsheet names Fitness', () => {
  const row = { service: 'fitness', description: 'x', amount: 1, currency: 'UGX', status: 'paid', createdAt: '', providerMode: 'sandbox' } as AdminPayment;
  assert.match(adminPaymentsToCsv([row]), /"Fitness"/);
});
