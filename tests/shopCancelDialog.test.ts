/// <reference types="node" />
// Task 10.6d: cancelling an order asks in clear words, never with the phone's "Cancel / OK" box.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f: string) => fs.readFileSync(f, 'utf8');

test('customers and Shop admins get clear buttons when cancelling an order', () => {
  const mine = read('src/components/shop/ShopOrderScheduleView.tsx');
  assert.doesNotMatch(mine, /window\.confirm/);
  assert.match(mine, /confirmLabel="Yes, cancel my order"\s+cancelLabel="Keep my order"/);
  const admin = read('src/components/shop/ShopAdminWorkspace.tsx');
  assert.doesNotMatch(admin, /window\.confirm\([^)]*[Cc]ancel/);
  assert.match(admin, /confirmLabel="Yes, cancel the order"\s+cancelLabel="Keep the order"/);
  assert.equal(admin.match(/\{cancelOrderModal\}/g)?.length, admin.match(/\{deleteConfirmationModal\}/g)?.length, 'shown in both layouts of the Shop admin');
});

test('the order screen names the address the email really goes to', () => {
  const src = read('src/components/shop/ShopOrderConfirmationModal.tsx');
  assert.match(src, /user\?\.email && user\.emailVerified/);
  assert.match(src, /Spam folder/);
  assert.doesNotMatch(src, /order\.customerEmail/);
});
