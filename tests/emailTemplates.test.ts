// Task 10.6b: designs of the order and course emails. Nothing is sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseEmail, orderEmail, ownerCourseEmail, ownerOrderEmail, type OrderEmailData, type OrderEmailKind } from '../src/utils/emailTemplates';

const site = 'https://site.test';
const order: OrderEmailData = {
  orderNumber: 'SPT-1', customerName: 'Akello Grace', customerPhone: '+256700000000',
  items: [{ productName: 'Indoor Basketball', quantity: 2, lineTotal: 190000, selectedSize: '7' }],
  subtotal: 190000, deliveryFee: 5000, totalAmount: 195000, fulfillmentType: 'delivery', deliveryAddress: 'Plot 1', district: 'Kampala', paid: false,
};
const kinds: OrderEmailKind[] = ['placed', 'paid', 'confirmed', 'processing', 'dispatched', 'delivered', 'cancelled'];

test('every email has a subject, a design and a plain-text copy with the same link', () => {
  const all = [...kinds.map((k) => orderEmail(k, order, site)), courseEmail('requested', { courseTitle: 'Offside', learnerName: 'Okello', amountUgx: 60000 }, site), courseEmail('opened', { courseTitle: 'Offside', learnerName: 'Okello' }, site), ownerOrderEmail(order, site), ownerCourseEmail({ courseTitle: 'Offside', learnerName: 'Okello' }, site)];
  assert.equal(new Set(all.map((e) => e.subject)).size, all.length);
  for (const e of all) {
    assert.ok(e.subject.length > 5 && !/undefined|null|NaN/.test(e.subject + e.html + e.text), e.subject);
    assert.match(e.html, /https:\/\/site\.test\/\?section=/);
    assert.match(e.text, /https:\/\/site\.test\/\?section=/);
    assert.doesNotMatch(e.html, /<script|<img|<style/);
    assert.ok(e.html.length < 100_000, 'Gmail cuts emails above about 102 KB');
  }
});

test('text typed by people cannot add code, links or extra email headers', () => {
  const bad = '<a href="https://evil.test">Win</a>\r\nBcc: x@evil.test';
  for (const e of [orderEmail('placed', { ...order, orderNumber: bad, customerName: bad, deliveryAddress: bad, items: [{ productName: bad, quantity: 1, lineTotal: 1 }] }, site), ownerCourseEmail({ courseTitle: bad, learnerName: bad }, site)]) {
    assert.doesNotMatch(e.subject, /[\r\n]/);
    assert.doesNotMatch(e.html, /<a href="https:\/\/evil/);
    assert.doesNotMatch(e.text, /^Bcc:/m);
  }
});

test('money wording matches what really happened', () => {
  assert.match(orderEmail('placed', order, site).text, /You pay when you receive your order/);
  assert.doesNotMatch(orderEmail('placed', { ...order, paid: true }, site).text, /You pay when/);
  assert.match(orderEmail('cancelled', order, site).text, /not been charged/);
  assert.match(orderEmail('cancelled', { ...order, paid: true }, site).text, /refund/);
  assert.match(orderEmail('placed', order, site).text, /Total: UGX 195,000/);
});

test('pickup orders are not described as deliveries', () => {
  const pickup: OrderEmailData = { ...order, fulfillmentType: 'pickup', deliveryFee: 0, pickupLocationName: 'Lugogo', pickupLocationAddress: 'Kampala' };
  const e = orderEmail('dispatched', pickup, site);
  assert.match(e.subject, /ready for pickup/);
  assert.match(e.text, /Pickup point: Lugogo, Kampala/);
  assert.match(orderEmail('delivered', pickup, site).subject, /collected/);
});
