// Task 8.5: the admin list of online (Pesapal) payments, with refunds.
// The database decides which payments an admin may see and refund; the server
// talks to Pesapal. Nothing is marked refunded until Pesapal confirms it.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CreditCard, Download, RefreshCw } from 'lucide-react';
import {
  ADMIN_PAYMENT_STATUS_LABEL,
  adminPaymentsToCsv,
  checkRefund,
  getPaymentsMode,
  listAdminPayments,
  requestRefund,
  resendRefund,
  type AdminPayment,
  type PaymentsModeInfo,
} from '../../services/paymentsService';

const formatMoney = (amount: number, currency: string) =>
  `${currency === 'UGX' ? 'USh' : currency} ${Math.round(amount).toLocaleString('en-UG')}`;
const formatDate = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const STATUS_STYLE: Record<string, string> = {
  paid: 'bg-[#EDF7F0] text-[#16803C] border-[#BBF7D0]',
  refund_requested: 'bg-[#FFF7E6] text-[#8A5A00] border-[#F5D9A8]',
  refunded: 'bg-stone-100 text-stone-700 border-stone-300',
  failed: 'bg-red-50 text-red-700 border-red-200',
  pending: 'bg-[#EEF3FF] text-[#245BFF] border-blue-200',
  cancelled: 'bg-stone-100 text-stone-500 border-stone-200',
};

type Filter = 'all' | 'paid' | 'refunds' | 'other';

export const AdminPaymentsPanel: React.FC<{ service: 'education' | 'shop' | 'fitness'; /** A line under a paid payment, for example what the refund rule says. */ noteFor?: (paymentId: string) => string | null }> = ({ service, noteFor }) => {
  const [rows, setRows] = useState<AdminPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [refundFor, setRefundFor] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modeInfo, setModeInfo] = useState<PaymentsModeInfo | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows((await listAdminPayments()).filter((r) => r.service === service));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the payments.');
    } finally {
      setLoading(false);
    }
  }, [service]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    void getPaymentsMode().then((m) => {
      if (alive) setModeInfo(m);
    });
    return () => {
      alive = false;
    };
  }, []);

  const counts = useMemo(
    () => ({
      all: rows.length,
      paid: rows.filter((r) => r.status === 'paid').length,
      refunds: rows.filter((r) => r.status === 'refund_requested' || r.status === 'refunded').length,
      other: rows.filter((r) => !['paid', 'refund_requested', 'refunded'].includes(r.status)).length,
    }),
    [rows]
  );
  const visible = rows.filter((r) =>
    filter === 'all'
      ? true
      : filter === 'paid'
        ? r.status === 'paid'
        : filter === 'refunds'
          ? r.status === 'refund_requested' || r.status === 'refunded'
          : !['paid', 'refund_requested', 'refunded'].includes(r.status)
  );

  const run = async (id: string, action: () => Promise<string | void>) => {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      const msg = await action();
      if (msg) setNotice(msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusyId(null);
      await load();
    }
  };

  const submitRefund = (p: AdminPayment) =>
    run(p.id, async () => {
      await requestRefund(p.id, reason);
      setRefundFor(null);
      setReason('');
      return 'Refund request sent to Pesapal. Approve it in your Pesapal account, then press "Check refund".';
    });

  const download = () => {
    const blob = new Blob(['\ufeff' + adminPaymentsToCsv(visible)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${service}-online-payments.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const filters: Array<{ id: Filter; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'paid', label: 'Paid' },
    { id: 'refunds', label: 'Refunds' },
    { id: 'other', label: 'Waiting or failed' },
  ];

  return (
    <section className="rounded-2xl border border-[#E6E6E0] bg-white p-4 sm:p-5 space-y-4" aria-labelledby={`payments-${service}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id={`payments-${service}`} className="text-base font-semibold text-black flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
            Online payments
          </h3>
          <p className="text-[13px] text-[#6B6B66] mt-0.5">
            Payments made through Pesapal for {service === 'shop' ? 'Shop orders' : service === 'fitness' ? 'Fitness programmes' : 'courses'}. Refunds are finalised once you approve them in your Pesapal account.
          </p>
          {/* Test or live payments (task 8.8) */}
          {modeInfo && (
            <p
              role="status"
              data-testid="payments-mode"
              className={`mt-2 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-bold ${
                !modeInfo.configured
                  ? 'border-stone-300 bg-stone-100 text-stone-700'
                  : modeInfo.mode === 'live'
                    ? 'border-[#16803C]/30 bg-[#EDF7F0] text-[#16803C]'
                    : 'border-[#F5D9A8] bg-[#FFF7E6] text-[#8A5A00]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${!modeInfo.configured ? 'bg-stone-500' : modeInfo.mode === 'live' ? 'bg-[#16803C]' : 'bg-[#B76E00]'}`}
              />
              {!modeInfo.configured
                ? 'Online payments are not set up'
                : modeInfo.mode === 'live'
                  ? 'Live mode: real payments'
                  : 'Test mode: no real money moves'}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className="btn-secondary min-h-[36px] px-3 text-xs gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" /> Refresh
          </button>
          <button type="button" onClick={download} disabled={visible.length === 0} className="btn-secondary min-h-[36px] px-3 text-xs gap-1.5">
            <Download className="w-3.5 h-3.5" aria-hidden="true" /> Spreadsheet
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Show payments">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
              filter === f.id ? 'bg-[#245BFF] text-white border-[#245BFF]' : 'bg-white text-black border-[#E6E6E0] hover:bg-[#F5F5F0]'
            }`}
          >
            {f.label} ({counts[f.id]})
          </button>
        ))}
      </div>

      {notice && (
        <p className="text-[13px] rounded-xl border border-[#BBF7D0] bg-[#EDF7F0] text-[#16803C] px-3 py-2" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="text-[13px] rounded-xl border border-red-200 bg-red-50 text-red-700 px-3 py-2" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-[13px] text-[#6B6B66]">Loading payments…</p>
      ) : visible.length === 0 ? (
        <p className="text-[13px] text-[#6B6B66] rounded-xl border border-dashed border-[#E6E6E0] px-4 py-6 text-center">
          No online payments here yet.
        </p>
      ) : (
        <ul className="space-y-2.5" aria-label="Online payments">
          {visible.map((p) => (
            <li key={p.id} className="rounded-xl border border-[#E6E6E0] p-3 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-black break-words">{p.description}</p>
                  <p className="text-[12px] text-[#6B6B66]">
                    {p.customerName || 'Customer'}
                    {p.customerEmail ? ` · ${p.customerEmail}` : ''}
                  </p>
                  <p className="text-[12px] text-[#6B6B66]">
                    {formatDate(p.createdAt)}
                    {p.paymentMethod ? ` · ${p.paymentMethod}` : ''}
                    {p.confirmationCode ? ` · Pesapal code ${p.confirmationCode}` : ''}
                    {p.providerMode === 'sandbox' ? ' · Test payment' : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold tabular-nums text-black">{formatMoney(p.amount, p.currency)}</p>
                  <span className={`inline-block mt-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${STATUS_STYLE[p.status] || STATUS_STYLE.cancelled}`}>
                    {ADMIN_PAYMENT_STATUS_LABEL[p.status] || p.status}
                  </span>
                </div>
              </div>

              {p.refundReason && (p.status === 'refund_requested' || p.status === 'refunded') && (
                <p className="mt-2 text-[12px] text-[#4A4A45]">
                  Refund reason: {p.refundReason}
                  {p.refundedAt ? ` · refunded ${formatDate(p.refundedAt)}` : ''}
                </p>
              )}
              {p.status === 'paid' && p.paidAfterCancel && (
                <p className="mt-2 text-[12px] font-semibold text-red-700" role="note">
                  Refund needed: {p.service === 'fitness' ? 'this payment did not open anything new, for example because the programme was already open.' : 'this payment arrived after the order was cancelled.'} Press "Request refund".
                </p>
              )}
              {p.status === 'paid' && !p.paidAfterCancel && noteFor?.(p.id) && <p className="mt-2 text-[13px] text-[#4A4A45]">Refund rule: {noteFor(p.id)}</p>}
              {p.status === 'paid' && p.refundError && (
                <p className="mt-2 text-[12px] text-red-700">Last refund request was not accepted: {p.refundError}</p>
              )}
              {p.status === 'refund_requested' && p.refundSentAt && (
                <p className="mt-2 text-[12px] text-[#8A5A00]">
                  Sent to Pesapal. Approve the refund in your Pesapal account, then press "Check refund".
                </p>
              )}

              <div className="mt-2.5 flex flex-wrap gap-2">
                {p.status === 'paid' && refundFor !== p.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setRefundFor(p.id);
                      setReason('');
                    }}
                    className="btn-secondary min-h-[36px] px-3 text-xs"
                  >
                    Request refund
                  </button>
                )}
                {p.status === 'refund_requested' && !p.refundSentAt && (
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => run(p.id, async () => {
                      await resendRefund(p.id);
                      return 'Refund request sent to Pesapal.';
                    })}
                    className="btn-secondary min-h-[36px] px-3 text-xs"
                  >
                    {busyId === p.id ? 'Sending…' : 'Send to Pesapal again'}
                  </button>
                )}
                {p.status === 'refund_requested' && (
                  <button
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => run(p.id, async () => {
                      const s = await checkRefund(p.id);
                      return s === 'refunded'
                        ? 'Pesapal confirmed the refund.'
                        : 'Pesapal has not completed this refund yet. Approve it in your Pesapal account and check again later.';
                    })}
                    className="btn-primary min-h-[36px] px-3 text-xs"
                  >
                    {busyId === p.id ? 'Checking…' : 'Check refund'}
                  </button>
                )}
              </div>

              {refundFor === p.id && (
                <div className="mt-3 rounded-xl bg-[#F5F5F0] p-3 space-y-2">
                  <label htmlFor={`reason-${p.id}`} className="block text-[13px] font-semibold text-black">
                    Reason for the refund of {formatMoney(p.amount, p.currency)}
                  </label>
                  <textarea
                    id={`reason-${p.id}`}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    maxLength={300}
                    rows={2}
                    className="w-full rounded-lg border border-[#E6E6E0] bg-white px-3 py-2 text-sm"
                    placeholder="For example: order cancelled, item out of stock"
                  />
                  <p className="text-[12px] text-[#6B6B66]">
                    The full amount is refunded. The {p.service === 'shop' ? 'order is marked refunded' : p.service === 'fitness' ? 'programme is closed for this person' : 'course is closed for the learner'} once Pesapal confirms it.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === p.id || reason.trim().length < 5}
                      onClick={() => void submitRefund(p)}
                      className="btn-primary min-h-[36px] px-3 text-xs"
                    >
                      {busyId === p.id ? 'Sending…' : 'Send refund request'}
                    </button>
                    <button type="button" onClick={() => setRefundFor(null)} className="btn-secondary min-h-[36px] px-3 text-xs">
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default AdminPaymentsPanel;
