import React, { useEffect, useState } from 'react';
import {
  Coins,
  DollarSign,
  Gift,
  Minus,
  Plus,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import {
  convertUgxToUsd,
  convertUsdToUgx,
  formatUgx,
  formatUsd,
  useForexRate,
} from '../../utils/forex';
import { safeFiniteNumber } from '../../utils/safeHelpers';

export interface CoursePricingValue {
  isFree: boolean;
  priceUgx: number;
  priceUsd: number;
  exchangeRateUgxPerUsd: number;
  exchangeRateUpdatedAt: string;
}

interface CoursePricingForexFieldProps {
  isFree: boolean;
  priceUgx: number;
  onChange: (next: CoursePricingValue) => void;
}

const UGX_STEPS = [5000, 10000, 25000, 50000];
const UGX_PRESETS = [50000, 100000, 150000, 180000, 250000, 350000];

export const CoursePricingForexField: React.FC<CoursePricingForexFieldProps> = ({
  isFree,
  priceUgx,
  onChange,
}) => {
  const { rateData, loading, refreshRate } = useForexRate();
  const [ugxStep, setUgxStep] = useState<number>(10000);
  const [usdDraft, setUsdDraft] = useState<string>('');
  const [isEditingUsd, setIsEditingUsd] = useState(false);

  const safeUgx = isFree ? 0 : Math.max(0, Math.round(priceUgx || 0));
  const computedUsd = isFree ? 0 : convertUgxToUsd(safeUgx, rateData.ugxPerUsd);

  // Sync saved priceUsd & exchangeRate snapshot whenever live FOREX rate refreshes for a paid course
  useEffect(() => {
    if (!isFree && safeUgx > 0) {
      onChange({
        isFree: false,
        priceUgx: safeUgx,
        priceUsd: convertUgxToUsd(safeUgx, rateData.ugxPerUsd),
        exchangeRateUgxPerUsd: rateData.ugxPerUsd,
        exchangeRateUpdatedAt: rateData.updatedAt,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rateData.ugxPerUsd, rateData.updatedAt]);

  const emitFree = () => {
    onChange({
      isFree: true,
      priceUgx: 0,
      priceUsd: 0,
      exchangeRateUgxPerUsd: rateData.ugxPerUsd,
      exchangeRateUpdatedAt: rateData.updatedAt,
    });
  };

  const emitPaidUgx = (nextUgx: number) => {
    const sanitized = Math.max(0, Math.round(nextUgx));
    onChange({
      isFree: false,
      priceUgx: sanitized,
      priceUsd: convertUgxToUsd(sanitized, rateData.ugxPerUsd),
      exchangeRateUgxPerUsd: rateData.ugxPerUsd,
      exchangeRateUpdatedAt: rateData.updatedAt,
    });
  };

  const emitPaidUsd = (nextUsd: number) => {
    const sanitizedUsd = Math.max(0, Number(nextUsd.toFixed(2)));
    const convertedUgx = convertUsdToUgx(sanitizedUsd, rateData.ugxPerUsd);
    onChange({
      isFree: false,
      priceUgx: convertedUgx,
      priceUsd: sanitizedUsd,
      exchangeRateUgxPerUsd: rateData.ugxPerUsd,
      exchangeRateUpdatedAt: rateData.updatedAt,
    });
  };

  const handleSelectPaidMode = () => {
    const initialUgx = safeUgx > 0 ? safeUgx : 150000;
    emitPaidUgx(initialUgx);
  };

  const sourceBadge =
    rateData.source === 'live'
      ? { label: 'Live FOREX', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' }
      : rateData.source === 'cached'
      ? { label: 'Cached FOREX', cls: 'bg-blue-100 text-blue-800 border-blue-200' }
      : { label: 'Reference Rate', cls: 'bg-amber-100 text-amber-800 border-amber-200' };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
      {/* Header + Live FOREX Ticker */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <label className="block font-bold text-xs uppercase tracking-wider text-slate-800 font-['Space_Grotesk']">
            Course Pricing &amp; Tuition (UGX &harr; USD FOREX)
          </label>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Start by choosing a Free Course or set tuition in Uganda Shillings with real-time FOREX USD conversion.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sourceBadge.cls}`}>
            {sourceBadge.label}: 1 USD = UGX {rateData.ugxPerUsd.toLocaleString()}
          </span>
          <button
            type="button"
            onClick={() => refreshRate()}
            disabled={loading}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 text-blue-700 border border-slate-300 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-60"
            title="Fetch latest live USD to UGX FOREX rate"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Updating...' : 'Refresh FOREX'}</span>
          </button>
        </div>
      </div>

      {/* Step 1: Start with Option for Free Course vs Paid Course */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={emitFree}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
            isFree
              ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-200 shadow-xs'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isFree ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'
            }`}
          >
            <Gift className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-xs text-slate-900">1. Free Course</span>
              {isFree && (
                <span className="px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[9px] font-bold uppercase">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Open access with zero tuition (UGX 0 / $0.00 USD).
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={handleSelectPaidMode}
          className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
            !isFree
              ? 'bg-blue-50 border-blue-600 ring-2 ring-blue-200 shadow-xs'
              : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              !isFree ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'
            }`}
          >
            <Coins className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-bold text-xs text-slate-900">2. Paid Course (UGX &amp; USD)</span>
              {!isFree && (
                <span className="px-1.5 py-0.2 rounded bg-blue-600 text-white text-[9px] font-bold uppercase">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Set amount in Ugandan Shillings with live FOREX USD counter.
            </p>
          </div>
        </button>
      </div>

      {/* Step 2: Counter Controls (Visible when Paid Course is selected) */}
      {!isFree ? (
        <div className="space-y-4 pt-1">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {/* UGX Amount Counter */}
            <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-blue-600" />
                  <span>Amount in UGX (Shillings)</span>
                </span>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-slate-400">Step:</span>
                  <select
                    value={ugxStep}
                    onChange={(e) => setUgxStep(safeFiniteNumber(e.target.value, 10000))}
                    className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 cursor-pointer"
                    aria-label="UGX counter increment step"
                  >
                    {UGX_STEPS.map((st) => (
                      <option key={st} value={st}>
                        {st.toLocaleString()}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => emitPaidUgx(Math.max(0, safeUgx - ugxStep))}
                  className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-800 border border-slate-300 flex items-center justify-center shrink-0 transition-all cursor-pointer"
                  title={`Decrease by UGX ${ugxStep.toLocaleString()}`}
                >
                  <Minus className="w-4 h-4" />
                </button>

                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-500">
                    UGX
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={safeFiniteNumber(safeUgx, 0)}
                    onChange={(e) => {
                      emitPaidUgx(Math.max(0, safeFiniteNumber(e.target.value, 0)));
                    }}
                    className="w-full pl-12 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-sm font-extrabold text-slate-900 font-['Space_Grotesk'] text-right focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    aria-label="Course amount in Ugandan Shillings"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => emitPaidUgx(safeUgx + ugxStep)}
                  className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white flex items-center justify-center shrink-0 transition-all shadow-xs cursor-pointer"
                  title={`Increase by UGX ${ugxStep.toLocaleString()}`}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {UGX_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => emitPaidUgx(preset)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                      safeUgx === preset
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
                    }`}
                  >
                    {(preset / 1000).toLocaleString()}K
                  </button>
                ))}
              </div>
            </div>

            {/* Equivalent in USD (Live FOREX Counter) */}
            <div className="p-3.5 rounded-xl bg-white border border-blue-200 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Equivalent in USD (FOREX)</span>
                </span>
                <span className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1">
                  <TrendingUp className="w-3 h-3" />
                  <span>Auto-Synced</span>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => emitPaidUsd(Math.max(0, computedUsd - 5))}
                  className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-800 border border-slate-300 flex items-center justify-center shrink-0 transition-all cursor-pointer"
                  title="Decrease by $5 USD"
                >
                  <Minus className="w-4 h-4" />
                </button>

                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-emerald-700">
                    USD $
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.50"
                    value={isEditingUsd ? usdDraft : computedUsd.toFixed(2)}
                    onFocus={() => {
                      setIsEditingUsd(true);
                      setUsdDraft(computedUsd.toFixed(2));
                    }}
                    onBlur={() => setIsEditingUsd(false)}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setUsdDraft(raw);
                      const num = Number(raw);
                      if (Number.isFinite(num) && num >= 0) {
                        emitPaidUsd(num);
                      }
                    }}
                    className="w-full pl-14 pr-3 py-2 bg-emerald-50/40 border border-emerald-300 rounded-xl text-sm font-extrabold text-emerald-900 font-['Space_Grotesk'] text-right focus:outline-none focus:ring-2 focus:ring-emerald-100 focus:border-emerald-600"
                    aria-label="Equivalent course amount in US Dollars"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => emitPaidUsd(computedUsd + 5)}
                  className="w-10 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white flex items-center justify-center shrink-0 transition-all shadow-xs cursor-pointer"
                  title="Increase by $5 USD"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="text-[10px] text-slate-500 flex items-center justify-between gap-2">
                <span>Provider: {rateData.provider}</span>
                <span>1 UGX = ${(1 / rateData.ugxPerUsd).toFixed(6)}</span>
              </div>
            </div>
          </div>

          {/* Live Display Preview */}
          <div className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="text-slate-600 font-medium">
              Displayed on Course Cards &amp; Details:
            </span>
            <div className="flex items-center gap-2 font-['Space_Grotesk']">
              <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold">
                {formatUgx(safeUgx)}
              </span>
              <span className="text-slate-400 font-bold">&bull;</span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                &asymp; {formatUsd(computedUsd)} USD
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <span className="text-emerald-900 font-medium">
            This course will be listed as a <strong>Free Course</strong> across all academies and carousels.
          </span>
          <div className="flex items-center gap-2 font-['Space_Grotesk']">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold uppercase text-[11px]">
              FREE
            </span>
            <span className="text-emerald-800 font-bold">UGX 0 / $0.00 USD</span>
          </div>
        </div>
      )}
    </div>
  );
};
