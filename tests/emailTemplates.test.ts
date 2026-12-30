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

test('a request for modules names them with their price, never the fee of the whole course', () => {
  const c = { courseTitle: 'ICT', learnerName: 'Grace Akello', amountUgx: 85000, moreUnits: false, modules: [{ name: 'Module 1: Literacy', priceUgx: 50000 }, { name: 'Module 3: <b>Networking</b>', priceUgx: 35000 }] };
  for (const e of [courseEmail('requested', c, site), ownerCourseEmail(c, site)]) {
    assert.match(e.text, /for 2 modules of ICT/);
    assert.match(e.text, /Module 1: Literacy: UGX 50,000/);
    assert.match(e.text, /To pay: UGX 85,000/);
    assert.doesNotMatch(e.text, /Course fee/);
    assert.ok(e.html.includes('&lt;b&gt;Networking') && !e.html.includes('<b>Networking'));
  }
  const one = { ...c, moreUnits: true, amountUgx: 35000, modules: [{ name: 'Module 3: Networking' }] };
  assert.match(courseEmail('requested', one, site).text, /for 1 more module of ICT[\s\S]*The module opens once[\s\S]*when it does\.[\s\S]*Module 3: Networking\nTo pay: UGX 35,000/);
  const opened = courseEmail('opened', one, site);
  assert.equal(opened.subject, 'Your module is open: ICT');
  assert.match(opened.text, /This module of ICT is open:[\s\S]*Module 3: Networking\nAmount paid: UGX 35,000/);
  // Many modules stay readable.
  assert.match(courseEmail('requested', { ...c, modules: Array.from({ length: 25 }, (_, i) => ({ name: `Module ${i + 1}: M` })) }, site).text, /Module 20: M\nand 5 more modules/);
});

test('a request for the whole course reads as before', () => {
  const c = { courseTitle: 'ICT', learnerName: 'Grace', amountUgx: 105000, modules: null };
  assert.match(courseEmail('requested', c, site).text, /You asked to join ICT\.[\s\S]*Course fee: UGX 105,000/);
  assert.match(courseEmail('opened', c, site).text, /Your course is open[\s\S]*Amount paid: UGX 105,000/);
  assert.match(ownerCourseEmail(c, site).text, /asked to join ICT\. Confirm the payment in the admin page to open the course\.[\s\S]*Course fee: UGX 105,000/);
});
