/// <reference types="node" />
// Task 10.5d: the Shop's rules on returns, refunds and warranty say the same everywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p: string) => fs.readFileSync(p, 'utf8').replace(/\s+/g, ' ');
const policy = read('src/components/shop/ShopPolicyTexts.tsx');
const terms = read('src/components/modals/LegalPolicyModal.tsx');

test('the Terms and the Help Center promise the same', () => {
  assert.doesNotMatch(terms, /unused items in their original condition/, 'the old refund promise is gone');
  for (const text of [policy, terms]) {
    assert.match(text, /goods once sold are not returnable/i);
    assert.match(text, /within 7 days of receiving/);
    assert.match(text, /refund the price and the delivery fee within 7 days after/);
    assert.match(text, /do not take away your rights under Ugandan law/);
  }
  assert.match(terms, /Refunds for courses\.<\/strong> You may ask for a full refund within 7 days of paying/, 'courses are unchanged');
});

test('customers read the rule before they order', () => {
  assert.match(read('src/components/shop/ShopCheckoutModal.tsx'), /<ShopReturnsShortNote \/>/);
});

test('customers never read notes meant for the admin', () => {
  for (const f of ['ShopHelpCenterView', 'ShopAboutUsView']) {
    assert.doesNotMatch(read(`src/components/shop/${f}.tsx`), /(configured in|added from) the Sportech Shop Admin Console/);
  }
  const help = read('src/components/shop/ShopHelpCenterView.tsx');
  assert.match(help, /!helpContent\.returnsPolicySummary\?\.trim\(\) \? <ShopReturnsText \/>/);
  assert.match(help, /!helpContent\.warrantySummary\?\.trim\(\) \? <ShopWarrantyText \/>/);
});
