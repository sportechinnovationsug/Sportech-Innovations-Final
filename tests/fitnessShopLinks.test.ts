// Fitness piece F16b: links from equipment to products, and the updates list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fittingProducts, type ShopItem } from '../src/services/fitness/shopEquipment';
import { updatesServiceForPlatform } from '../src/services/updatesSignupsService';

const p = (name: string, price = 1000): ShopItem => ({ id: name, name, price, imageUrl: '' });
const shop = [p('Ball Pump'), p('Competition Football Match Ball', 90000), p('Training Cones, set of 10'), p('Speed Jump Rope'), p('Yoga Mat 10mm'), p('Sports Glasses'), p('Resistance Bands')];
const names = (...things: string[]) => fittingProducts(things, shop).map((x) => x.name);

test('a thing finds the product with all its words', () => {
  assert.deepEqual(names('ball, 4 cones'), ['Competition Football Match Ball', 'Training Cones, set of 10']);
  assert.deepEqual(names('Rope'), ['Speed Jump Rope']);
  assert.deepEqual(names('a mat and resistance band'), ['Yoga Mat 10mm', 'Resistance Bands']);
  assert.deepEqual(names('rope', 'jump rope'), ['Speed Jump Rope'], 'each product once');
});

test('nothing is offered that the Shop does not have', () => {
  assert.deepEqual(names('dumbbell', 'climbing rope', 'football boots', '20 metres marked, and a friend with the phone'), []);
  assert.deepEqual(names('', ' , ', '4', 'the'), []);
  assert.deepEqual(fittingProducts(['ball'], []), []);
});

test('Fitness has its own updates list', () => {
  assert.equal(updatesServiceForPlatform('sportech-fitness'), 'fitness');
  assert.equal(updatesServiceForPlatform('sportech-shop'), 'shop');
});
