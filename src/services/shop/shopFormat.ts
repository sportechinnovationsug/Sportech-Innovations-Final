export function formatUGX(amount?: number | null): string {
  const num = typeof amount === 'number' && !isNaN(amount) ? amount : 0;
  return new Intl.NumberFormat('en-UG', {
    style: 'currency',
    currency: 'UGX',
    maximumFractionDigits: 0,
  })
    .format(num)
    .replace('UGX', 'UGX ');
}

export function formatShopDate(val: unknown): string {
  if (!val) return '—';
  try {
    let d: Date;
    if (typeof val === 'string' || typeof val === 'number') {
      d = new Date(val);
    } else if (typeof val === 'object' && val !== null && 'seconds' in val && typeof (val as { seconds: unknown }).seconds === 'number') {
      d = new Date(((val as { seconds: number }).seconds) * 1000);
    } else if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      d = (val as { toDate: () => Date }).toDate();
    } else {
      d = new Date(String(val));
    }
    if (isNaN(d.getTime())) return 'Recently';
    return d.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

export function generateShopOrderNumber(): string {
  const datePart = new Date().toISOString().slice(2, 10).replace(/-/g, '');
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  return `SPT-${datePart}-${randomPart}`;
}

/** How the customer pays (task 6.3): on handover, cash or mobile money. */
export function shopPaymentInstruction(fulfillmentType?: string): string {
  return fulfillmentType === 'pickup'
    ? 'Pay when you collect your order at the pickup point: cash or mobile money.'
    : 'Pay the courier when your order arrives: cash or mobile money.';
}

export function shopPaymentShortLabel(order: { paymentStatus?: string; paymentMethod?: string; fulfillmentType?: string; orderStatus?: string }): string {
  if (order.paymentStatus === 'paid') return order.paymentMethod === 'pesapal' ? 'Paid online' : 'Paid';
  if (order.paymentStatus === 'refunded') return 'Refunded';
  if (order.orderStatus === 'cancelled') return 'Not charged';
  return order.fulfillmentType === 'pickup' ? 'Pay at pickup' : 'Pay on delivery';
}
