/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { buildSalesReport, ordersToCsv } from '../src/services/shop/shopReports';
import type { ShopOrder } from '../src/types';

// Saturday 19 Dec 2026, midday (local time).
const NOW = new Date(2026, 11, 19, 12, 0, 0);
const at = (y: number, m: number, d: number) => new Date(y, m, d, 10, 0, 0).toISOString();

let n = 0;
function order(over: Partial<ShopOrder>): ShopOrder {
  n += 1;
  return {
    id: `o${n}`,
    orderNumber: `SPT-${n}`,
    customerId: 'c1',
    customerEmail: 'c@example.test',
    customerName: 'Test Customer',
    customerPhone: '0700000000',
    deliveryAddress: 'Plot 1',
    district: 'Kampala Central',
    fulfillmentType: 'delivery',
    items: JSON.stringify([
      { productId: 'ball', productName: 'Ball', unitPrice: 50000, quantity: 1, lineTotal: 50000, imageUrl: '', sport: 'football' },
    ]),
    subtotal: 50000,
    deliveryFee: 5000,
    totalAmount: 55000,
    currency: 'UGX',
    orderStatus: 'pending',
    paymentStatus: 'unpaid',
    createdAt: at(2026, 11, 18),
    updatedAt: at(2026, 11, 18),
    ...over,
  } as ShopOrder;
}

describe('Shop sales reports (task 6.6)', () => {
  const orders: ShopOrder[] = [
    // Paid this week (Thursday 17 Dec).
    order({ paymentStatus: 'paid', paidAt: at(2026, 11, 17), createdAt: at(2026, 11, 16), orderStatus: 'delivered' }),
    // Paid earlier this month (3 Dec), two balls and shin guards.
    order({
      paymentStatus: 'paid',
      paidAt: at(2026, 11, 3),
      createdAt: at(2026, 11, 2),
      items: JSON.stringify([
        { productId: 'ball', productName: 'Ball', unitPrice: 50000, quantity: 2, lineTotal: 100000, imageUrl: '', sport: 'football' },
        { productId: 'guards', productName: 'Shin Guards', unitPrice: 20000, quantity: 1, lineTotal: 20000, imageUrl: '', sport: 'football' },
      ]),
      totalAmount: 125000,
    }),
    // Paid in October.
    order({ paymentStatus: 'paid', paidAt: at(2026, 9, 10), createdAt: at(2026, 9, 9), totalAmount: 40000 }),
    // Unpaid, placed yesterday: not yet a follow-up.
    order({ createdAt: at(2026, 11, 18) }),
    // Unpaid, placed 10 Dec: needs a follow-up.
    order({ createdAt: at(2026, 11, 10), orderStatus: 'dispatched' }),
    // Cancelled: never counted in sales, best sellers or follow-ups.
    order({
      orderStatus: 'cancelled',
      createdAt: at(2026, 11, 5),
      items: JSON.stringify([
        { productId: 'roller', productName: 'Roller', unitPrice: 25000, quantity: 9, lineTotal: 225000, imageUrl: '', sport: 'gym' },
      ]),
      totalAmount: 230000,
    }),
  ];

  it('this week: only paid orders paid this week, grouped by day', () => {
    const r = buildSalesReport(orders, 'week', NOW);
    assert.equal(r.grouping, 'day');
    assert.equal(r.paidSales, 55000);
    assert.equal(r.paidOrders, 1);
    assert.equal(r.periods.length, 6, 'Monday to Saturday');
    assert.equal(r.periods.find((p) => p.paidSales > 0)?.label, 'Thu 17');
  });

  it('this month: paid sales by week; unpaid and cancelled kept apart', () => {
    const r = buildSalesReport(orders, 'month', NOW);
    assert.equal(r.grouping, 'week');
    assert.equal(r.paidSales, 55000 + 125000);
    assert.equal(r.averagePaidOrder, 90000);
    assert.equal(r.unpaidOrders, 2);
    assert.equal(r.unpaidValue, 110000);
    assert.equal(r.cancelledOrders, 1);
    assert.equal(r.cancelledValue, 230000);
    assert.equal(
      r.periods.reduce((s, p) => s + p.paidSales, 0),
      r.paidSales,
      'the chart adds up to the total'
    );
  });

  it('last 3 months and all time group by month and include October', () => {
    const q = buildSalesReport(orders, 'quarter', NOW);
    assert.equal(q.grouping, 'month');
    assert.deepEqual(
      q.periods.map((p) => [p.label, p.paidSales]),
      [
        ['Oct 2026', 40000],
        ['Nov 2026', 0],
        ['Dec 2026', 180000],
      ]
    );
    const all = buildSalesReport(orders, 'all', NOW);
    assert.equal(all.paidSales, 220000);
    assert.equal(all.periods[0].label, 'Oct 2026');
  });

  it('best sellers ignore cancelled orders; paid value only from paid orders', () => {
    const r = buildSalesReport(orders, 'month', NOW);
    assert.deepEqual(
      r.bestSellers.map((b) => [b.productName, b.quantity, b.paidValue]),
      [
        ['Ball', 5, 150000],
        ['Shin Guards', 1, 20000],
      ]
    );
    assert.ok(!r.bestSellers.some((b) => b.productId === 'roller'), 'cancelled roller not a best seller');
  });

  it('follow-ups are unpaid orders older than 3 days, oldest first', () => {
    const r = buildSalesReport(orders, 'week', NOW);
    assert.deepEqual(
      r.followUp.map((o) => o.createdAt),
      [at(2026, 11, 10)]
    );
  });

  it('the spreadsheet file lists orders in range and is safe to open', () => {
    const csv = ordersToCsv(
      [...orders, order({ customerName: '=HYPERLINK("http://bad")', createdAt: at(2026, 11, 19) })],
      'month',
      NOW
    );
    const lines = csv.split('\r\n');
    assert.equal(lines[0].split(',')[0], 'Order number');
    assert.equal(lines.length, 1 + 6, 'header plus the six orders placed this month');
    assert.ok(csv.includes(`"'=HYPERLINK(""http://bad"")"`), 'formula is neutralised');
    assert.ok(csv.includes('2 x Ball; 1 x Shin Guards'));
  });
});
