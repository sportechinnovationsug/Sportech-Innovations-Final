import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import type { ShopOrder } from '../../types';
import { formatUGX, formatShopDate } from '../../services/shop/shopFormat';
import {
  buildSalesReport,
  ordersToCsv,
  FOLLOW_UP_AFTER_DAYS,
  type PeriodTotal,
  type ReportRange,
} from '../../services/shop/shopReports';

/**
 * Shop sales reports (task 6.6). Read-only: built from the orders the Shop admin
 * console already loads. Cancelled orders never count towards sales.
 */

const RANGES: Array<{ id: ReportRange; label: string }> = [
  { id: 'week', label: 'This week' },
  { id: 'month', label: 'This month' },
  { id: 'quarter', label: 'Last 3 months' },
  { id: 'all', label: 'All time' },
];

const GROUP_WORD = { day: 'day', week: 'week', month: 'month' } as const;

/** Short money label for the chart axis, e.g. USh 1.2M, USh 450K. */
function shortUGX(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1)}M`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}K`;
  return String(v);
}

/** A rounded-up axis maximum with 4 even steps. */
function niceMax(v: number): number {
  if (v <= 0) return 100_000;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (m * pow >= v) return m * pow;
  }
  return 10 * pow;
}

const SalesChart: React.FC<{ periods: PeriodTotal[]; groupWord: string }> = ({ periods, groupWord }) => {
  const [hover, setHover] = useState<number | null>(null);
  // Draw at the real width so text stays readable on phones (no scaling).
  const wrapRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => setW(Math.max(260, Math.round(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 220;
  const pad = { top: 12, right: 8, bottom: 28, left: 44 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;
  const max = niceMax(Math.max(0, ...periods.map((p) => p.paidSales)));
  const slot = plotW / Math.max(1, periods.length);
  const barW = Math.max(4, Math.min(24, slot - 2));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  // Show at most ~8 x labels so they never collide.
  const labelEvery = Math.max(1, Math.ceil(periods.length / Math.max(3, Math.floor(plotW / 70))));
  const shortLabel = (l: string) => l.replace('Week of ', '');

  const y = (v: number) => pad.top + plotH - (v / max) * plotH;

  return (
    <div className="relative" ref={wrapRef}>
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="block max-w-full"
        role="img"
        aria-label={`Paid sales by ${groupWord}. The table below lists the same figures.`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.left}
              x2={W - pad.right}
              y1={y(t)}
              y2={y(t)}
              stroke={t === 0 ? '#A8A29E' : '#E7E5E4'}
              strokeWidth={1}
            />
            <text x={pad.left - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#78716C">
              {shortUGX(t)}
            </text>
          </g>
        ))}
        {periods.map((p, i) => {
          const cx = pad.left + slot * i + slot / 2;
          const h = Math.max(0, (p.paidSales / max) * plotH);
          const x = cx - barW / 2;
          const top = pad.top + plotH - h;
          const r = Math.min(4, barW / 2, h);
          // Rounded top only; flat on the baseline.
          const d =
            h <= 0
              ? ''
              : `M${x},${pad.top + plotH} V${top + r} Q${x},${top} ${x + r},${top} H${x + barW - r} Q${x + barW},${top} ${x + barW},${top + r} V${pad.top + plotH} Z`;
          return (
            <g key={p.key}>
              {d && <path d={d} fill="#245BFF" opacity={hover === null || hover === i ? 1 : 0.55} />}
              {i % labelEvery === 0 && (
                <text x={cx} y={H - 10} textAnchor="middle" fontSize="10" fill="#78716C">
                  {shortLabel(p.label)}
                </text>
              )}
              {/* Hit target bigger than the bar. */}
              <rect
                x={pad.left + slot * i}
                y={pad.top}
                width={slot}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                tabIndex={-1}
              />
            </g>
          );
        })}
      </svg>
      {hover !== null && periods[hover] && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-md"
          style={{
            left: `${((pad.left + slot * hover + slot / 2) / W) * 100}%`,
            transform: 'translateX(-50%)',
          }}
        >
          <p className="font-semibold text-[#111111]">{periods[hover].label}</p>
          <p className="text-slate-600 tabular-nums">{formatUGX(periods[hover].paidSales)}</p>
          <p className="text-slate-500">
            {periods[hover].paidOrders} paid {periods[hover].paidOrders === 1 ? 'order' : 'orders'}
          </p>
        </div>
      )}
    </div>
  );
};

export const ShopSalesReports: React.FC<{ orders: ShopOrder[] }> = ({ orders }) => {
  const [range, setRange] = useState<ReportRange>('month');
  const report = useMemo(() => buildSalesReport(orders, range), [orders, range]);
  const rangeLabel = RANGES.find((r) => r.id === range)?.label || '';
  const groupWord = GROUP_WORD[report.grouping];

  const downloadCsv = () => {
    const csv = ordersToCsv(orders, range);
    // BOM so Excel opens the file as UTF-8.
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `sportech-shop-orders-${range}-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const tiles: Array<{ label: string; value: string; note: string }> = [
    {
      label: 'Paid sales',
      value: formatUGX(report.paidSales),
      note: `${report.paidOrders} paid ${report.paidOrders === 1 ? 'order' : 'orders'}`,
    },
    {
      label: 'Average paid order',
      value: report.paidOrders ? formatUGX(report.averagePaidOrder) : '—',
      note: 'Per paid order',
    },
    {
      label: 'Waiting for payment',
      value: formatUGX(report.unpaidValue),
      note: `${report.unpaidOrders} ${report.unpaidOrders === 1 ? 'order' : 'orders'} placed in this period`,
    },
    {
      label: 'Cancelled',
      value: String(report.cancelledOrders),
      note: report.cancelledOrders ? `${formatUGX(report.cancelledValue)} not charged` : 'None',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="group" aria-label="Report period" className="flex flex-wrap gap-2">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              aria-pressed={range === r.id}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                range === r.id
                  ? 'bg-[#111111] text-white border-[#111111]'
                  : 'bg-white text-slate-700 border-stone-200 hover:border-stone-400'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={downloadCsv} className="btn-secondary inline-flex items-center gap-2 text-xs">
          <Download className="w-4 h-4" />
          Download orders (spreadsheet)
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="p-4 bg-white border border-stone-200 rounded-2xl shadow-2xs">
            <p className="text-xs font-medium text-slate-500">{t.label}</p>
            <p className="text-lg sm:text-xl font-black text-[#111111] tabular-nums mt-1">{t.value}</p>
            <p className="text-[11px] text-slate-500 mt-1">{t.note}</p>
          </div>
        ))}
      </div>

      <section className="p-4 sm:p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs">
        <h3 className="text-sm font-bold text-[#111111]">Paid sales by {groupWord}</h3>
        <p className="text-xs text-slate-500 mb-3">
          {rangeLabel}. Counted on the day an order was marked paid. Cancelled orders are left out.
        </p>
        {report.paidOrders === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No paid orders in this period yet.</p>
        ) : (
          <SalesChart periods={report.periods} groupWord={groupWord} />
        )}
        <details className="mt-3">
          <summary className="cursor-pointer text-xs font-semibold text-[#245BFF]">Show as a table</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-500 border-b border-stone-200">
                  <th className="py-1.5 pr-3 font-medium capitalize">{groupWord}</th>
                  <th className="py-1.5 pr-3 font-medium text-right">Paid orders</th>
                  <th className="py-1.5 font-medium text-right">Paid sales</th>
                </tr>
              </thead>
              <tbody>
                {report.periods.map((p) => (
                  <tr key={p.key} className="border-b border-stone-100">
                    <td className="py-1.5 pr-3 text-slate-700">{p.label}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{p.paidOrders}</td>
                    <td className="py-1.5 text-right tabular-nums">{formatUGX(p.paidSales)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="p-4 sm:p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs">
          <h3 className="text-sm font-bold text-[#111111]">Best-selling products</h3>
          <p className="text-xs text-slate-500 mb-3">
            Items in orders placed {rangeLabel.toLowerCase()}, not counting cancelled orders.
          </p>
          {report.bestSellers.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">No orders in this period yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-stone-200">
                  <th className="py-1.5 pr-3 font-medium">Product</th>
                  <th className="py-1.5 pr-3 font-medium text-right">Sold</th>
                  <th className="py-1.5 font-medium text-right">Paid so far</th>
                </tr>
              </thead>
              <tbody>
                {report.bestSellers.map((b) => (
                  <tr key={b.productId} className="border-b border-stone-100">
                    <td className="py-2 pr-3 text-slate-800">{b.productName}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{b.quantity}</td>
                    <td className="py-2 text-right tabular-nums">{formatUGX(b.paidValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="p-4 sm:p-5 bg-white border border-stone-200 rounded-2xl shadow-2xs">
          <h3 className="text-sm font-bold text-[#111111]">Unpaid orders to follow up</h3>
          <p className="text-xs text-slate-500 mb-3">
            Not paid and placed more than {FOLLOW_UP_AFTER_DAYS} days ago, oldest first. Shown for any date.
          </p>
          {report.followUp.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">Nothing to follow up.</p>
          ) : (
            <ul className="divide-y divide-stone-100" aria-label="Unpaid orders to follow up">
              {report.followUp.map((o) => (
                <li key={o.id} className="py-2 flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#111111]">{o.orderNumber}</p>
                    <p className="text-xs text-slate-600 min-w-0 wrap-break-word">
                      {o.customerName}
                      {o.customerPhone ? ` · ${o.customerPhone}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-500">Placed {formatShopDate(o.createdAt)}</p>
                  </div>
                  <p className="font-semibold tabular-nums text-[#111111] shrink-0">{formatUGX(o.totalAmount)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
