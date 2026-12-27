/**
 * Sportech Shop on the Supabase backend, exercised through the SAME service
 * functions the app calls (shopProductsService, pickupLocationsService),
 * against a running stack.
 *
 *   SUPABASE_IT=1 npx tsx --test tests/integration/supabaseShop.integration.test.ts
 *
 * Journey: a Shop admin stocks the catalogue and a pickup point; visitors browse.
 * A customer checks out (doorstep delivery and station pickup) through the
 * place_order database function, which re-prices every line and the delivery fee
 * from the catalogue and reduces stock in one transaction. Tampered prices,
 * overselling, ordering an inactive product and ordering for someone else are
 * refused. Customers see only their own orders; the admin sees all and updates
 * fulfilment. Customers, other services' admins and visitors cannot change the
 * catalogue, stock or orders. Every row and account it creates is removed afterwards.
 *
 * Uses SUPABASE_IT_URL / _PUBLISHABLE_KEY / _SECRET_KEY if set (else the local stack).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const enabled = process.env.SUPABASE_IT === '1';

function keys(): { url: string; publishable: string; secret: string } {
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

function installStorage(): void {
  const make = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
      setItem: (k: string, v: string) => void m.set(k, String(v)),
      removeItem: (k: string) => void m.delete(k),
      clear: () => m.clear(),
      key: (i: number) => [...m.keys()][i] ?? null,
      get length() {
        return m.size;
      },
    };
  };
  const g = globalThis as Record<string, unknown>;
  if (!g.localStorage) g.localStorage = make();
  if (!g.sessionStorage) g.sessionStorage = make();
}

test('Sportech Shop on Supabase', { skip: !enabled && 'set SUPABASE_IT=1 to run' }, async (t) => {
  const k = keys();
  process.env.VITE_BACKEND_PROVIDER = 'supabase';
  process.env.VITE_SUPABASE_URL = k.url;
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = k.publishable;
  installStorage();

  const A = await import('../../src/backend/compat/auth');
  const { auth, db } = await import('../../src/backend/compat/instances');
  const F = await import('../../src/backend/compat/firestore');
  const S = await import('../../src/services/shop/shopProductsService');
  const { pickupLocationsService: L } = await import('../../src/services/shop/shopPickupLocations');
  const { getSupabase } = await import('../../src/backend/supabase/client');
  const { createClient } = await import('@supabase/supabase-js');
  const admin = createClient(k.url, k.secret, { auth: { persistSession: false } });

  const suffix = Date.now().toString(36);
  const password = 'Shop-Passw0rd!' + suffix;
  const userIds: string[] = [];
  const bootsId = `it-boots-${suffix}`;
  const ballId = `it-ball-${suffix}`;
  const retiredId = `it-retired-${suffix}`;
  const productIds = [bootsId, ballId, retiredId];
  const pickupId = `it-pickup-${suffix}`;

  async function makeUser(label: string, role: string): Promise<{ id: string; email: string }> {
    const email = `it-shop-${label}-${suffix}@example.test`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { sportech_signup: { adult: 'yes' } } });
    if (error) throw error;
    const id = data.user.id;
    userIds.push(id);
    const p = await admin.from('profiles').insert({
      id,
      app_uid: id,
      email,
      role,
      display_name: `IT ${label}`,
      email_verified: true,
    });
    if (p.error) throw p.error;
    return { id, email };
  }

  async function makeAdmin(label: string, platform: string): Promise<{ id: string; email: string }> {
    const u = await makeUser(label, 'admin');
    const a = await admin.from('admins').insert({
      id: u.id,
      email: u.email,
      status: 'active',
      assigned_platforms: [platform],
    });
    if (a.error) throw a.error;
    return u;
  }

  t.after(async () => {
    await A.signOut(auth).catch(() => undefined);
    for (const id of userIds) await admin.from('orders').delete().eq('customer_id', id);
    await admin.from('products').delete().in('id', productIds);
    await admin.from('pickup_locations').delete().eq('id', pickupId);
    for (const id of userIds) {
      await admin.from('admins').delete().eq('id', id);
      await admin.from('notifications').delete().eq('user_id', id);
      await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
  });

  const shopAdmin = await makeAdmin('admin', 'sportech-shop');
  const podcastAdmin = await makeAdmin('podcast', 'sportech-podcast');
  const customer = await makeUser('customer', 'learner');
  const otherCustomer = await makeUser('other', 'learner');

  const signIn = async (email: string) => {
    await A.signOut(auth).catch(() => undefined);
    await A.signInWithEmailAndPassword(auth, email, password);
  };

  const stock = async (id: string) =>
    Number((await admin.from('products').select('stock_quantity').eq('id', id).single()).data?.stock_quantity);
  const orderCount = async (customerId: string) =>
    (await admin.from('orders').select('id', { count: 'exact', head: true }).eq('customer_id', customerId)).count;

  const product = (id: string, name: string, price: number, stockQuantity: number, isActive = true) =>
    ({
      id,
      name,
      slug: id,
      description: 'Integration test product.',
      sport: 'football',
      sportName: 'Football',
      segment: 'match_equipment',
      segmentName: 'Match Equipment',
      imageUrl: 'https://example.com/p.png',
      price,
      currency: 'UGX',
      stockQuantity,
      sku: id.toUpperCase(),
      isActive,
      featured: false,
      brand: 'IT Brand',
      sizes: ['40', '41', '42'],
      createdAt: new Date().toISOString(),
    }) as never as Parameters<typeof S.saveShopProduct>[0];

  // The checkout builds this from the bag (ShopCheckoutModal.tsx).
  const snapshot = (p: { id: string; name: string; price: number }, quantity: number, selectedSize?: string) => ({
    productId: p.id,
    productName: p.name,
    unitPrice: p.price,
    quantity,
    lineTotal: p.price * quantity,
    imageUrl: 'https://example.com/p.png',
    sport: 'football',
    segment: 'match_equipment',
    ...(selectedSize ? { selectedSize } : {}),
  });
  const order = (customerId: string, items: ReturnType<typeof snapshot>[], over: Record<string, unknown> = {}) => {
    const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
    const deliveryFee = 7000;
    return {
      orderNumber: `SPT-IT-${suffix}-${Math.random().toString(36).slice(2, 6)}`,
      customerId,
      customerEmail: customer.email,
      customerName: 'IT Customer',
      customerPhone: '+256700000000',
      fulfillmentType: 'delivery',
      deliveryAddress: 'Plot 1, Lugogo Bypass',
      district: 'Kampala (Lugogo, Naguru, Bugolobi, Ntinda)',
      deliveryInstructions: 'Call on arrival',
      items: JSON.stringify(items),
      subtotal,
      deliveryFee,
      totalAmount: subtotal + deliveryFee,
      currency: 'UGX',
      orderStatus: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...over,
    } as never as Parameters<typeof S.placeShopOrder>[0];
  };

  const boots = { id: bootsId, name: `IT Boots ${suffix}`, price: 180000 };
  const ball = { id: ballId, name: `IT Ball ${suffix}`, price: 45000 };

  await t.test('Shop admin stocks the catalogue and a pickup point', async () => {
    await signIn(shopAdmin.email);
    await S.saveShopProduct(product(bootsId, boots.name, boots.price, 5));
    await S.saveShopProduct(product(ballId, ball.name, ball.price, 10));
    await S.saveShopProduct(product(retiredId, `IT Retired ${suffix}`, 1000, 50, false));
    await L.savePickupLocation({
      id: pickupId,
      name: `IT Pickup ${suffix}`,
      address: 'Lugogo Sports Complex, Gate 2',
      district: 'Kampala (Lugogo, Naguru, Bugolobi, Ntinda)',
      contactPhone: '+256700000001',
      operatingHours: 'Mon–Sat 9:00–18:00',
      isActive: true,
    });
    const { data } = await admin.from('products').select('id,stock_quantity,sizes').in('id', productIds).order('id');
    assert.equal(data?.length, 3);
    assert.deepEqual(data?.find((r) => r.id === bootsId)?.sizes, ['40', '41', '42']);
    const { count } = await admin.from('pickup_locations').select('id', { count: 'exact', head: true }).eq('id', pickupId);
    assert.equal(count, 1, 'pickup point stored');
  });

  await t.test('visitor browses the catalogue and pickup points', async () => {
    await A.signOut(auth);
    const all = await S.fetchShopProducts();
    const found = all.find((p) => p.id === bootsId);
    assert.ok(found, 'product listed');
    assert.equal(found.price, boots.price);
    assert.equal(found.stockQuantity, 5);
    const football = await S.fetchShopProducts('football');
    assert.ok(football.some((p) => p.id === ballId), 'sport filter');
    const points = await L.fetchPickupLocations();
    assert.ok(points.some((p) => p.id === pickupId), 'pickup point listed');
  });

  await t.test('customers, other admins and visitors cannot change the catalogue or stock', async () => {
    await A.signOut(auth);
    await assert.rejects(F.updateDoc(F.doc(db, 'products', bootsId), { stockQuantity: 0 }));
    await signIn(customer.email);
    await assert.rejects(S.saveShopProduct(product(bootsId, 'Hacked', 1, 999)));
    await assert.rejects(F.updateDoc(F.doc(db, 'products', bootsId), { stockQuantity: 0 }));
    await assert.rejects(S.removeShopProduct(ballId).then(async () => {
      const { count } = await admin.from('products').select('id', { count: 'exact', head: true }).eq('id', ballId);
      if (count === 1) throw new Error('not deleted');
    }));
    await signIn(podcastAdmin.email);
    await assert.rejects(S.saveShopProduct(product(bootsId, 'Hacked by podcast', 1, 999)));
    const { data } = await admin.from('products').select('name,price,stock_quantity').eq('id', bootsId).single();
    assert.equal(data?.name, boots.name, 'name unchanged');
    assert.equal(Number(data?.price), boots.price, 'price unchanged');
    assert.equal(Number(data?.stock_quantity), 5, 'stock unchanged');
  });

  let firstOrderId = '';
  await t.test('customer checks out with doorstep delivery; stock goes down', async () => {
    await signIn(customer.email);
    const uid = auth.currentUser!.uid;
    const placed = await S.placeShopOrder(order(uid, [snapshot(boots, 2, '41'), snapshot(ball, 1)]));
    firstOrderId = placed.id!;
    assert.ok(firstOrderId, 'order id returned');
    assert.equal(placed.subtotal, 2 * boots.price + ball.price);
    assert.equal(placed.deliveryFee, 7000, 'fee for the Lugogo zone');
    assert.equal(placed.totalAmount, 2 * boots.price + ball.price + 7000);
    assert.equal(placed.orderStatus, 'pending');
    assert.equal(placed.customerId, uid);
    const items = JSON.parse(placed.items);
    assert.equal(items.length, 2);
    assert.equal(items[0].selectedSize, '41', 'size kept');
    assert.equal(items[0].productName, boots.name);
    assert.equal(await stock(bootsId), 3, 'boots stock 5 -> 3');
    assert.equal(await stock(ballId), 9, 'ball stock 10 -> 9');
  });

  await t.test('tampered prices are ignored: the catalogue price is charged', async () => {
    await signIn(customer.email);
    const uid = auth.currentUser!.uid;
    const cheap = { ...snapshot(boots, 1), unitPrice: 1, lineTotal: 1 };
    const placed = await S.placeShopOrder(order(uid, [cheap], { subtotal: 1, deliveryFee: 0, totalAmount: 1 }));
    assert.equal(placed.subtotal, boots.price, 'subtotal from the catalogue');
    assert.equal(placed.deliveryFee, 7000, 'fee from the delivery zones');
    assert.equal(placed.totalAmount, boots.price + 7000);
    assert.equal(JSON.parse(placed.items)[0].unitPrice, boots.price);
    const { data } = await admin.from('orders').select('total_amount').eq('id', placed.id!).single();
    assert.equal(Number(data?.total_amount), boots.price + 7000, 'stored total is the real total');
    assert.equal(await stock(bootsId), 2);
  });

  await t.test('free delivery in Kampala Central over 250,000, and station pickup is free', async () => {
    await signIn(customer.email);
    const uid = auth.currentUser!.uid;
    const central = await S.placeShopOrder(
      order(uid, [snapshot(ball, 6)], { district: 'Kampala Central (City / Nakasero / Kololo)', deliveryFee: 0 }),
    );
    assert.equal(central.subtotal, 6 * ball.price);
    assert.equal(central.deliveryFee, 0, '270,000 in Kampala Central: free');
    const pickup = await S.placeShopOrder(
      order(uid, [snapshot(ball, 1)], {
        fulfillmentType: 'pickup',
        pickupLocationId: pickupId,
        pickupLocationName: `IT Pickup ${suffix}`,
        district: 'Kampala (Lugogo, Naguru, Bugolobi, Ntinda)',
        deliveryFee: 0,
      }),
    );
    assert.equal(pickup.deliveryFee, 0, 'pickup is free');
    assert.equal(pickup.pickupLocationId, pickupId);
    assert.equal(await stock(ballId), 2, 'ball stock 9 -> 3 -> 2');
  });

  await t.test('overselling, inactive products and empty carts are refused; nothing changes', async () => {
    await signIn(customer.email);
    const uid = auth.currentUser!.uid;
    const before = await orderCount(uid);
    await assert.rejects(S.placeShopOrder(order(uid, [snapshot(boots, 3)])), /Insufficient stock/);
    await assert.rejects(S.placeShopOrder(order(uid, [snapshot(ball, 1), snapshot(boots, 3)])), /Insufficient stock/);
    await assert.rejects(
      S.placeShopOrder(order(uid, [snapshot({ id: retiredId, name: 'Retired', price: 1000 }, 1)])),
      /no longer available/,
    );
    await assert.rejects(S.placeShopOrder(order(uid, [snapshot(ball, 0)])), /quantity/);
    await assert.rejects(S.placeShopOrder(order(uid, [])), /empty/);
    assert.equal(await orderCount(uid), before, 'no order created');
    assert.equal(await stock(bootsId), 2, 'boots stock unchanged');
    assert.equal(await stock(ballId), 2, 'ball stock unchanged, even for the line that fitted');
  });

  await t.test('no one can order for someone else or write orders directly', async () => {
    await signIn(customer.email);
    // The app refuses before asking the server ...
    await assert.rejects(S.placeShopOrder(order(otherCustomer.id, [snapshot(ball, 1)])), /on behalf of another user/);
    // ... and the server refuses too.
    const rpc = await getSupabase().rpc('place_order', { p_order: order(otherCustomer.id, [snapshot(ball, 1)]) });
    assert.ok(rpc.error, 'server refused an order for someone else');
    // Writing an order row directly is not allowed.
    await assert.rejects(
      F.setDoc(F.doc(db, 'orders', `it-direct-${suffix}`), order(auth.currentUser!.uid, [snapshot(ball, 1)]) as never),
    );
    // Visitors cannot order.
    await A.signOut(auth);
    await assert.rejects(S.placeShopOrder(order(customer.id, [snapshot(ball, 1)])), /Authentication required/);
    const anon = await getSupabase().rpc('place_order', { p_order: order(customer.id, [snapshot(ball, 1)]) });
    assert.ok(anon.error, 'server refused a visitor');
    assert.equal(await orderCount(otherCustomer.id), 0);
    assert.equal(await stock(ballId), 2, 'stock unchanged');
  });

  await t.test('customers see only their own orders; the Shop admin sees all', async () => {
    await signIn(customer.email);
    const mine = await S.fetchCustomerShopOrders(auth.currentUser!.uid);
    assert.equal(mine.length, 4, 'four orders placed');
    assert.ok(mine.every((o) => o.customerId === customer.id));
    assert.ok(mine[0].createdAt >= mine[mine.length - 1].createdAt, 'newest first');

    await signIn(otherCustomer.email);
    const theirs = await S.fetchCustomerShopOrders(auth.currentUser!.uid);
    assert.equal(theirs.length, 0, 'another customer sees none of them');
    // Read the orders table directly as this person. (fetchAllShopOrders also merges
    // orders placed earlier in the same tab, and this test plays everyone in one tab.)
    const readOrders = async () => (await F.getDocs(F.collection(db, 'orders'))).docs.map((d) => d.data());
    assert.ok(!(await readOrders()).some((o) => o.customerId === customer.id), 'not even by listing all orders');

    await signIn(podcastAdmin.email);
    assert.ok(!(await readOrders()).some((o) => o.customerId === customer.id), 'Podcast admin sees none');

    await signIn(shopAdmin.email);
    const forAdmin = await S.fetchAllShopOrders();
    assert.equal(forAdmin.filter((o) => o.customerId === customer.id).length, 4, 'Shop admin sees them all');
  });

  await t.test('Shop admin updates fulfilment; customers cannot', async () => {
    await signIn(customer.email);
    await assert.rejects(S.updateShopOrderFulfillment(firstOrderId, 'delivered'));
    await signIn(shopAdmin.email);
    await S.updateShopOrderFulfillment(firstOrderId, 'dispatched');
    const { data } = await admin.from('orders').select('order_status').eq('id', firstOrderId).single();
    assert.equal(data?.order_status, 'dispatched');
    await signIn(customer.email);
    const mine = await S.fetchCustomerShopOrders(auth.currentUser!.uid);
    assert.equal(mine.find((o) => o.id === firstOrderId)?.orderStatus, 'dispatched', 'customer sees the new status');
  });

  await t.test('cancelling gives stock back; customers cancel only their own waiting orders (task 6.2)', async () => {
    await signIn(shopAdmin.email);
    await S.saveShopProduct(product(ballId, ball.name, ball.price, 10));
    assert.equal(await stock(ballId), 10);

    // Customer cancels their own waiting order: stock goes back.
    await signIn(customer.email);
    const uid = auth.currentUser!.uid;
    const a = await S.placeShopOrder(order(uid, [snapshot(ball, 2)]));
    assert.equal(await stock(ballId), 8);
    await S.cancelMyShopOrder(a.id!);
    const { data: aRow } = await admin.from('orders').select('order_status').eq('id', a.id!).single();
    assert.equal(aRow?.order_status, 'cancelled');
    assert.equal(await stock(ballId), 10, 'stock back after the customer cancels');
    await assert.rejects(S.cancelMyShopOrder(a.id!), 'cannot cancel twice');
    assert.equal(await stock(ballId), 10, 'stock not added twice');

    // An order already being handled cannot be cancelled by the customer.
    await assert.rejects(S.cancelMyShopOrder(firstOrderId), 'dispatched order refused');

    // Nobody else can cancel the customer's order.
    const b = await S.placeShopOrder(order(uid, [snapshot(ball, 1)]));
    assert.equal(await stock(ballId), 9);
    await signIn(otherCustomer.email);
    await assert.rejects(S.cancelMyShopOrder(b.id!), "another customer's order refused");
    await A.signOut(auth);
    await assert.rejects(S.cancelMyShopOrder(b.id!), 'a visitor is refused');
    assert.equal(await stock(ballId), 9, 'still 9');

    // The Shop admin cancels: stock goes back, and a cancelled order stays cancelled.
    await signIn(shopAdmin.email);
    await S.updateShopOrderFulfillment(b.id!, 'cancelled');
    assert.equal(await stock(ballId), 10, 'stock back after the admin cancels');
    await assert.rejects(S.updateShopOrderFulfillment(b.id!, 'pending'), 'cannot reopen');
    assert.equal(await stock(ballId), 10);

    // Deleting an order before it is delivered also gives stock back.
    await signIn(customer.email);
    const c = await S.placeShopOrder(order(uid, [snapshot(ball, 3)]));
    assert.equal(await stock(ballId), 7);
    await signIn(shopAdmin.email);
    await F.deleteDoc(F.doc(db, 'orders', c.id!));
    assert.equal(await stock(ballId), 10, 'stock back after deleting a waiting order');
  });

  await t.test('orders start unpaid (pay on handover); only the Shop admin records payment (task 6.3)', async () => {
    await signIn(shopAdmin.email);
    await S.saveShopProduct(product(ballId, ball.name, ball.price, 10));
    await signIn(customer.email);
    const uid = auth.currentUser!.uid;
    // The browser tries to claim the order is already paid: ignored.
    const placed = await S.placeShopOrder(
      order(uid, [snapshot(ball, 1)], { paymentStatus: 'paid', paidAt: new Date().toISOString(), paymentMethod: 'card' })
    );
    const row = async () =>
      (await admin.from('orders').select('payment_method, payment_status, paid_at, paid_by').eq('id', placed.id!).single()).data!;
    assert.deepEqual(
      { ...(await row()) },
      { payment_method: 'pay_on_handover', payment_status: 'unpaid', paid_at: null, paid_by: null },
      'new orders are unpaid, pay on handover'
    );
    assert.equal(placed.paymentStatus, 'unpaid', 'the app sees it as unpaid');

    // The customer cannot mark their own order as paid.
    await assert.rejects(S.updateShopOrderPayment(placed.id!, 'paid'));
    assert.equal((await row()).payment_status, 'unpaid');

    // The Shop admin records the payment: who and when are stamped by the database.
    await signIn(shopAdmin.email);
    await S.updateShopOrderPayment(placed.id!, 'paid');
    const paid = await row();
    assert.equal(paid.payment_status, 'paid');
    assert.ok(paid.paid_at, 'paid time recorded');
    assert.equal(paid.paid_by, auth.currentUser!.uid, 'admin recorded as the one who took payment');
    await S.updateShopOrderPayment(placed.id!, 'unpaid');
    assert.equal((await row()).paid_at, null, 'undo clears the payment time');

    // A cancelled order cannot be marked as paid.
    await S.updateShopOrderFulfillment(placed.id!, 'cancelled');
    await assert.rejects(S.updateShopOrderPayment(placed.id!, 'paid'));
    assert.equal((await row()).payment_status, 'unpaid');
  });

  await t.test('the customer is notified about payment and delivery; only they can read it (task 7.4)', async () => {
    await signIn(shopAdmin.email);
    await S.saveShopProduct(product(ballId, ball.name, ball.price, 10));
    await signIn(customer.email);
    const uid = auth.currentUser!.uid;
    const placed = await S.placeShopOrder(order(uid, [snapshot(ball, 1)]));
    const mine = async () =>
      (await admin.from('notifications').select('kind, title, link, read_at').eq('source_id', placed.id!).order('created_at')).data ?? [];
    assert.equal((await mine()).length, 0, 'placing an order notifies nobody');

    await signIn(shopAdmin.email);
    await S.updateShopOrderPayment(placed.id!, 'paid');
    await S.updateShopOrderFulfillment(placed.id!, 'dispatched');
    const rows = await mine();
    assert.deepEqual(
      rows.map((r) => r.kind),
      ['order_paid', 'order_dispatched'],
      'payment and dispatch each create one notification'
    );
    assert.match(rows[1].title, /on its way/);
    assert.equal(rows[1].link, 'shop-orders');
    const { data: adminSees } = await getSupabase().from('notifications').select('id').eq('source_id', placed.id!);
    assert.equal(adminSees?.length ?? 0, 0, 'the Shop admin cannot read the customer\'s notifications');

    // Another customer and visitors see nothing.
    await signIn(otherCustomer.email);
    const { data: otherSees } = await getSupabase().from('notifications').select('id').eq('source_id', placed.id!);
    assert.equal(otherSees?.length ?? 0, 0, 'another customer sees nothing');
    await A.signOut(auth);
    const { data: visitorSees } = await getSupabase().from('notifications').select('id').eq('source_id', placed.id!);
    assert.equal(visitorSees?.length ?? 0, 0, 'a visitor sees nothing');

    // The customer reads them, marks them read, and cannot rewrite or create one.
    await signIn(customer.email);
    const N = (await import('../../src/services/notificationsService')).notificationsService;
    const listed = (await N.list()).filter((n) => rows.some((r) => r.title === n.title));
    assert.equal(listed.length, 2, 'the customer sees both');
    await N.markRead(listed.map((n) => n.id));
    assert.ok((await mine()).every((r) => r.read_at), 'marked as read');
    const rewrite = await getSupabase().from('notifications').update({ title: 'Free boots!' }).eq('id', listed[0].id);
    assert.ok(rewrite.error, 'the text of a notification cannot be changed');
    const fake = await getSupabase().from('notifications').insert({ user_id: uid, service: 'shop', kind: 'x', title: 'Fake' });
    assert.ok(fake.error, 'nobody can create a notification from the browser');

    // A customer's own cancel does not notify them about their own action.
    const second = await S.placeShopOrder(order(uid, [snapshot(ball, 1)]));
    await S.cancelMyShopOrder(second.id!);
    const { count } = await admin.from('notifications').select('id', { count: 'exact', head: true }).eq('source_id', second.id!);
    assert.equal(count, 0, 'no notification for your own cancel');
  });

  await t.test('Shop admin restocks, retires a product and closes the pickup point', async () => {
    await signIn(shopAdmin.email);
    await S.saveShopProduct(product(bootsId, boots.name, boots.price, 20));
    assert.equal(await stock(bootsId), 20);
    await S.removeShopProduct(retiredId);
    const { count } = await admin.from('products').select('id', { count: 'exact', head: true }).eq('id', retiredId);
    assert.equal(count, 0, 'product removed');
    await L.togglePickupLocationStatus(pickupId, false);
    const { data } = await admin.from('pickup_locations').select('is_active').eq('id', pickupId).single();
    assert.equal(data?.is_active, false, 'pickup point closed');
  });

  await t.test('public media opens by link but visitors cannot list it (task 9.5)', async () => {
    const path = `shop/it-media-${suffix}.png`;
    const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
    const up = await admin.storage.from('public-media').upload(path, png, { contentType: 'image/png', upsert: true });
    if (up.error) throw up.error;
    t.after(async () => {
      await admin.storage.from('public-media').remove([path]);
    });
    const anon = createClient(k.url, k.publishable, { auth: { persistSession: false } });
    const listed = await anon.storage.from('public-media').list('shop', { limit: 1000 });
    assert.equal((listed.data || []).some((f) => f.name === `it-media-${suffix}.png`), false, 'visitors cannot list media files');
    const link = anon.storage.from('public-media').getPublicUrl(path).data.publicUrl;
    const res = await fetch(link);
    assert.equal(res.status, 200, 'the file still opens by its link');

    await signIn(customer.email);
    const asCustomer = await getSupabase().storage.from('public-media').list('shop', { limit: 1000 });
    assert.equal((asCustomer.data || []).some((f) => f.name === `it-media-${suffix}.png`), false, 'customers cannot list media files');

    await signIn(shopAdmin.email);
    const asAdmin = await getSupabase().storage.from('public-media').list('shop', { limit: 1000 });
    assert.ok((asAdmin.data || []).some((f) => f.name === `it-media-${suffix}.png`), 'the Shop admin lists their own folder');
  });
});
