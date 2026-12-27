/**
 * End-to-end check of the Supabase data layer against a running Supabase
 * stack (local by default). Not part of the default test run.
 *
 *   npx supabase start
 *   npx supabase db reset
 *   SUPABASE_IT=1 npx tsx --test tests/integration/supabase.integration.test.ts
 *
 * Uses the CLI's public local demo keys unless overridden by
 * SUPABASE_IT_URL / SUPABASE_IT_PUBLISHABLE_KEY / SUPABASE_IT_SECRET_KEY.
 * Never point this at production: it creates and deletes test users.
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const enabled = process.env.SUPABASE_IT === '1';

function localKeys(): { url: string; publishable: string; secret: string } {
  if (process.env.SUPABASE_IT_URL) {
    return {
      url: process.env.SUPABASE_IT_URL,
      publishable: process.env.SUPABASE_IT_PUBLISHABLE_KEY || '',
      secret: process.env.SUPABASE_IT_SECRET_KEY || '',
    };
  }
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' });
  const status = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  return { url: status.API_URL, publishable: status.PUBLISHABLE_KEY, secret: status.SECRET_KEY };
}

test('Supabase data layer (integration)', { skip: !enabled && 'set SUPABASE_IT=1 to run' }, async (t) => {
  const keys = localKeys();
  process.env.VITE_SUPABASE_URL = keys.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = keys.publishable;
  process.env.VITE_BACKEND_PROVIDER = 'supabase';

  const { createClient } = await import('@supabase/supabase-js');
  const { getSupabase } = await import('../../src/backend/supabase/client');
  const repo = await import('../../src/backend/supabase/repository');

  const admin = createClient(keys.url, keys.secret, { auth: { persistSession: false } });
  const suffix = Date.now().toString(36);
  const email = `it-learner-${suffix}@example.test`;
  const password = 'It-Passw0rd!' + suffix;
  const productId = `it-product-${suffix}`;
  const createdUsers: string[] = [];

  t.after(async () => {
    await getSupabase().auth.signOut().catch(() => undefined);
    await admin.from('orders').delete().like('customer_email', 'it-learner-%');
    await admin.from('products').delete().eq('id', productId);
    for (const id of createdUsers) await admin.auth.admin.deleteUser(id);
    getSupabase().removeAllChannels();
  });

  const { error: productError } = await admin.from('products').insert({
    id: productId, name: 'IT Ball', slug: productId, sport: 'football', segment: 'match_equipment',
    image_url: 'https://example.test/ball.png', price: 150000, stock_quantity: 5, sku: `SKU-${suffix}`,
  });
  assert.equal(productError, null, productError?.message);

  let uid = '';
  await t.test('create account, sign in and create own learner profile', async () => {
    // Created already-confirmed through the admin API so no confirmation
    // e-mail is sent to the fake address (hosted projects confirm e-mails).
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { sportech_signup: { adult: 'yes' } } });
    assert.equal(created.error, null, created.error?.message);
    uid = created.data.user!.id;
    createdUsers.push(uid);
    const { data, error } = await getSupabase().auth.signInWithPassword({ email, password });
    assert.equal(error, null, error?.message);
    assert.ok(data.session, 'signed in');
    await repo.setDocument(['users'], uid, {
      uid, email, displayName: 'IT Learner', role: 'learner', createdAt: new Date().toISOString(),
    }, { authUserId: uid });
    const profile = await repo.getDocument<Record<string, unknown>>(['users'], uid);
    assert.equal(profile?.uid, uid);
    assert.equal(profile?.role, 'learner');
    assert.equal(profile?.displayName, 'IT Learner');
    assert.equal('id' in (profile || {}), false, 'auth uuid column stays hidden');
  });

  await t.test('learner cannot promote themselves', async () => {
    await assert.rejects(repo.updateDocument(['users'], uid, { role: 'admin' }), (e: { code?: string }) => {
      assert.equal(e.code, 'permission-denied');
      return true;
    });
    await repo.updateDocument(['users'], uid, { displayName: 'Renamed' });
    const profile = await repo.getDocument<Record<string, unknown>>(['users'], uid);
    assert.equal(profile?.displayName, 'Renamed');
    assert.equal(profile?.role, 'learner');
  });

  await t.test('learner cannot change stock directly', async () => {
    await assert.rejects(repo.updateDocument(['products'], productId, { stockQuantity: 0 }), (e: { code?: string }) => {
      assert.equal(e.code, 'permission-denied');
      return true;
    });
  });

  await t.test('place_order prices on the server and decrements stock', async () => {
    const order = await repo.callFunction<Record<string, unknown>>('place_order', {
      p_order: {
        customerId: uid, customerName: 'IT Learner', customerEmail: email, customerPhone: '0700000000',
        fulfillmentType: 'delivery', district: 'Jinja Sports Hub', deliveryAddress: 'Main St',
        items: JSON.stringify([{ productId, quantity: 2, unitPrice: 1 }]),
        totalAmount: 1,
      },
    });
    assert.ok(order, 'order returned');
    const orders = await repo.listDocuments<Record<string, unknown>>(['orders'], {
      where: [{ field: 'customerId', op: '==', value: uid }],
    });
    assert.equal(orders.length, 1);
    assert.equal(Number(orders[0].totalAmount), 2 * 150000 + 18000, 'client-sent prices are ignored');
    assert.equal(orders[0].orderStatus, 'pending');

    const product = await repo.getDocument<Record<string, unknown>>(['products'], productId);
    assert.equal(product?.stockQuantity, 3);
  });

  await t.test('live listeners receive changes (replaces onSnapshot)', async () => {
    const categoryId = `it-cat-${suffix}`;
    const seen: number[] = [];
    const unsubscribe = repo.subscribeCollection<Record<string, unknown>>(
      ['news_categories'],
      { where: [{ field: 'id', op: '==', value: categoryId }] },
      (items) => seen.push(items.length)
    );
    await new Promise((r) => setTimeout(r, 2000));
    const { error } = await admin.from('news_categories').insert({
      id: categoryId, name: 'IT News', slug: categoryId, sort_order: 99, is_active: true,
    });
    assert.equal(error, null, error?.message);
    const deadline = Date.now() + 8000;
    while (!seen.includes(1) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 200));
    unsubscribe();
    await admin.from('news_categories').delete().eq('id', categoryId);
    assert.equal(seen[0], 0, 'initial load');
    assert.ok(seen.includes(1), `change pushed to listener (saw ${JSON.stringify(seen)})`);
  });

  await t.test('ordering more than the stock is refused', async () => {
    await assert.rejects(
      repo.callFunction('place_order', {
        p_order: {
          customerId: uid, customerName: 'IT', customerEmail: email, customerPhone: '0700000000',
          fulfillmentType: 'pickup', items: [{ productId, quantity: 4 }],
        },
      }),
      (e: { code?: string }) => {
        assert.equal(e.code, 'failed-precondition');
        return true;
      }
    );
  });

  await t.test('signed-out visitors see products but no orders or profiles', async () => {
    await getSupabase().auth.signOut();
    const product = await repo.getDocument<Record<string, unknown>>(['products'], productId);
    assert.equal(product?.name, 'IT Ball');
    const orders = await repo.listDocuments(['orders'], {});
    assert.equal(orders.length, 0);
    const profile = await repo.getDocument(['users'], uid);
    assert.equal(profile, null);
  });
});

before(() => undefined);
after(() => undefined);
