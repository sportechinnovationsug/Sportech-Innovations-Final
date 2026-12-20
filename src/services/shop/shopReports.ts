/**
 * Shop sales reports (task 6.5/6.6). Pure functions over the orders the Shop admin
 * can already read; no database change.
 *
 * Rules:
 *  - Cancelled orders never count towards sales or best sellers.
 *  - "Paid sales" are orders a Shop admin marked as paid (task 6.3), dated by when
 *    they were paid (paidAt), falling back to the order date for older rows.
 *  - Everything else is dated by when the order was placed (createdAt).
 */
import type { OrderItemSnapshot, ShopOrder } from '../../types';

export type ReportRange = 'week' | 'month' | 'quarter' | 'all';

export interface PeriodTotal {
  key: string;
  label: string;
  paidSales: number;
  paidOrders: number;
}

export interface BestSeller {
  productId: string;
  productName: string;
  quantity: number;
  paidValue: number;
}

export interface SalesReport {
  range: ReportRange;
  from: Date | null;
  grouping: 'day' | 'week' | 'month';
  paidSales: number;
  paidOrders: number;
  averagePaidOrder: number;
  unpaidValue: number;
  unpaidOrders: number;
  cancelledOrders: number;
  cancelledValue: number;
  periods: PeriodTotal[];
  bestSellers: BestSeller[];
  followUp: ShopOrder[];
}

const DAY = 24 * 60 * 60 * 1000;
export const FOLLOW_UP_AFTER_DAYS = 3;

export function toDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'number') return new Date(val);
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const secs = (val as { seconds: unknown }).seconds;
    if (typeof secs === 'number') return new Date(secs * 1000);
  }
  const d = new Date(String(val));
  return Number.isNaN(d.getTime()) ? null : d;
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** Monday of the week containing d (weeks start on Monday). */
function startOfWeek(d: Date): Date {
  const s = startOfDay(d);
  const shift = (s.getDay() + 6) % 7;
  return new Date(s.getFullYear(), s.getMonth(), s.getDate() - shift);
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function rangeStart(range: ReportRange, now: Date): Date | null {
  switch (range) {
    case 'week':
      return startOfWeek(now);
    case 'month':
      return startOfMonth(now);
    case 'quarter':
      return new Date(now.getFullYear(), now.getMonth() - 2, 1);
    default:
      return null;
  }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function periodStart(d: Date, grouping: SalesReport['grouping']): Date {
  if (grouping === 'day') return startOfDay(d);
  if (grouping === 'week') return startOfWeek(d);
  return startOfMonth(d);
}

function nextPeriod(d: Date, grouping: SalesReport['grouping']): Date {
  if (grouping === 'day') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  if (grouping === 'week') return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7);
  return new Date(d.getFullYear(), d.getMonth() + 1, 1);
}

function periodKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function periodLabel(d: Date, grouping: SalesReport['grouping']): string {
  if (grouping === 'day') return `${DAYS[(d.getDay() + 6) % 7]} ${d.getDate()}`;
  if (grouping === 'week') return `Week of ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function parseOrderItems(order: ShopOrder): OrderItemSnapshot[] {
  try {
    const parsed = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
    return Array.isArray(parsed) ? (parsed as OrderItemSnapshot[]) : [];
  } catch {
    return [];
  }
}

export function buildSalesReport(orders: ShopOrder[], range: ReportRange, now: Date = new Date()): SalesReport {
  const from = rangeStart(range, now);
  const inRange = (d: Date | null) => !!d && (!from || d >= from) && d <= now;
  const placedAt = (o: ShopOrder) => toDate(o.createdAt);
  const paidAt = (o: ShopOrder) => toDate(o.paidAt) || toDate(o.createdAt);

  const live = orders.filter((o) => o.orderStatus !== 'cancelled');
  const paid = live.filter((o) => o.paymentStatus === 'paid' && inRange(paidAt(o)));
  const placedInRange = live.filter((o) => inRange(placedAt(o)));
  const unpaid = placedInRange.filter((o) => o.paymentStatus !== 'paid' && o.paymentStatus !== 'refunded');
  const cancelled = orders.filter((o) => o.orderStatus === 'cancelled' && inRange(placedAt(o)));

  const paidSales = paid.reduce((s, o) => s + (o.totalAmount || 0), 0);

  // Group paid sales into days (this week), weeks (this month) or months (longer).
  const grouping: SalesReport['grouping'] = range === 'week' ? 'day' : range === 'month' ? 'week' : 'month';
  let first = from;
  if (!first) {
    const dates = paid.map(paidAt).filter((d): d is Date => !!d);
    first = dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : startOfMonth(now);
  }
  const periods: PeriodTotal[] = [];
  const index = new Map<string, PeriodTotal>();
  for (let p = periodStart(first, grouping); p <= now; p = nextPeriod(p, grouping)) {
    const row = { key: periodKey(p), label: periodLabel(p, grouping), paidSales: 0, paidOrders: 0 };
    periods.push(row);
    index.set(row.key, row);
    if (periods.length > 60) break; // safety: never draw more than five years of months
  }
  for (const o of paid) {
    const d = paidAt(o);
    if (!d) continue;
    const row = index.get(periodKey(periodStart(d, grouping)));
    if (row) {
      row.paidSales += o.totalAmount || 0;
      row.paidOrders += 1;
    }
  }

  // Best sellers: quantity from every non-cancelled order placed in range;
  // paid value only from orders that are paid.
  const sellers = new Map<string, BestSeller>();
  for (const o of placedInRange) {
    for (const it of parseOrderItems(o)) {
      if (!it?.productId) continue;
      const row = sellers.get(it.productId) || {
        productId: it.productId,
        productName: it.productName || it.productId,
        quantity: 0,
        paidValue: 0,
      };
      row.quantity += Number(it.quantity) || 0;
      if (o.paymentStatus === 'paid') row.paidValue += Number(it.lineTotal) || 0;
      sellers.set(it.productId, row);
    }
  }
  const bestSellers = [...sellers.values()]
    .sort((a, b) => b.quantity - a.quantity || b.paidValue - a.paidValue)
    .slice(0, 5);

  // Follow up: unpaid, not cancelled, placed more than FOLLOW_UP_AFTER_DAYS ago (any date).
  const followUp = live
    .filter((o) => o.paymentStatus !== 'paid' && o.paymentStatus !== 'refunded' && o.orderStatus !== 'delivered')
    .filter((o) => {
      const d = placedAt(o);
      return !!d && now.getTime() - d.getTime() > FOLLOW_UP_AFTER_DAYS * DAY;
    })
    .sort((a, b) => (placedAt(a)?.getTime() || 0) - (placedAt(b)?.getTime() || 0));

  return {
    range,
    from,
    grouping,
    paidSales,
    paidOrders: paid.length,
    averagePaidOrder: paid.length ? Math.round(paidSales / paid.length) : 0,
    unpaidValue: unpaid.reduce((s, o) => s + (o.totalAmount || 0), 0),
    unpaidOrders: unpaid.length,
    cancelledOrders: cancelled.length,
    cancelledValue: cancelled.reduce((s, o) => s + (o.totalAmount || 0), 0),
    periods,
    bestSellers,
    followUp,
  };
}

/** Local date and time as "YYYY-MM-DD HH:mm", which spreadsheets read as a date. */
function csvDate(val: unknown): string {
  const d = toDate(val);
  if (!d) return '';
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** A spreadsheet cell, safe against formula injection when opened in Excel or Sheets. */
function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Orders placed in the range, one row each, for the Shop's own records. */
export function ordersToCsv(orders: ShopOrder[], range: ReportRange, now: Date = new Date()): string {
  const from = rangeStart(range, now);
  const rows = orders
    .filter((o) => {
      const d = toDate(o.createdAt);
      return !!d && (!from || d >= from) && d <= now;
    })
    .sort((a, b) => (toDate(a.createdAt)?.getTime() || 0) - (toDate(b.createdAt)?.getTime() || 0));
  const header = [
    'Order number',
    'Placed on',
    'Customer',
    'Phone',
    'Delivery or pickup',
    'Area or pickup point',
    'Items',
    'Subtotal (UGX)',
    'Delivery fee (UGX)',
    'Total (UGX)',
    'Order status',
    'Payment',
    'Paid on',
  ];
  const lines = rows.map((o) =>
    [
      o.orderNumber,
      csvDate(o.createdAt),
      o.customerName,
      o.customerPhone,
      o.fulfillmentType === 'pickup' ? 'Pickup' : 'Delivery',
      o.fulfillmentType === 'pickup' ? o.pickupLocationName || '' : o.district,
      parseOrderItems(o)
        .map((it) => `${it.quantity} x ${it.productName}${it.selectedSize ? ` (size ${it.selectedSize})` : ''}`)
        .join('; '),
      o.subtotal,
      o.deliveryFee,
      o.totalAmount,
      o.orderStatus,
      o.paymentStatus === 'paid' ? 'Paid' : o.paymentStatus === 'refunded' ? 'Refunded' : o.orderStatus === 'cancelled' ? 'Not charged' : 'Not paid yet',
      csvDate(o.paidAt),
    ]
      .map(csvCell)
      .join(',')
  );
  return [header.map(csvCell).join(','), ...lines].join('\r\n');
}
