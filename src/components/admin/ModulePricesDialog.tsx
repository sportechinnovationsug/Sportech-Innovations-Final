import React, { useId, useRef, useState } from 'react';
import type { Course, Lesson } from '../../types';
import { groupUnitsByYearAndSemester } from '../../utils/academicStructure';
import { MODULE_PRICE_MAX, MODULE_PRICE_MIN, modulePriceError, readPrice } from '../../utils/unitPricing';
import { convertUgxToUsd, formatUgx, formatUsd, resolveCoursePricing } from '../../utils/forex';
import { getReadableErrorMessage } from '../../firebase/errors';
import { useDialogA11y } from '../../hooks/useDialogA11y';

/** The price of every module of a course. The whole course costs their sum. */
export const ModulePricesDialog: React.FC<{
  course: Course;
  units: Lesson[];
  ugxPerUsd: number;
  onClose: () => void;
  onSave: (prices: Record<string, number>) => Promise<void>;
}> = ({ course, units, ugxPerUsd, onClose, onSave }) => {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const terms = groupUnitsByYearAndSemester(units, course, { emptyModules: true })
    .flatMap((y) => y.semesters.map((s) => ({ label: `${y.yearLabel}, ${s.semesterLabel}`, modules: s.modules.filter((m) => m.module) })))
    .filter((t) => t.modules.length > 0);
  const all = terms.flatMap((t) => t.modules.map((m) => m.module!));
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(all.map((m) => [m.id, m.priceUgx ? m.priceUgx.toLocaleString('en-US') : ''])));
  const [same, setSame] = useState('');
  const [error, setError] = useState('');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  useDialogA11y(ref, { active: true, onClose: () => !saving && onClose() });

  const total = all.reduce((sum, m) => sum + (readPrice(typed[m.id]) || 0), 0);
  const missing = all.filter((m) => modulePriceError(typed[m.id])).length;
  const wasFree = resolveCoursePricing(course).isFree;
  const show = (text: string) => { const n = readPrice(text); return n ? n.toLocaleString('en-US') : text; };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (missing > 0) return setError(`${missing} ${missing === 1 ? 'module needs' : 'modules need'} a price from UGX ${MODULE_PRICE_MIN.toLocaleString('en-US')} to UGX ${MODULE_PRICE_MAX.toLocaleString('en-US')}.`);
    setSaving(true);
    setError('');
    try {
      await onSave(Object.fromEntries(all.map((m) => [m.id, readPrice(typed[m.id])!])));
      onClose();
    } catch (err) {
      setError(getReadableErrorMessage(err, 'The prices could not be saved. Please try again.'));
      setSaving(false);
    }
  };

  return (
    <div ref={ref} className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
      <form noValidate onSubmit={submit} className="flex w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-xl max-h-[92dvh] overflow-hidden">
        <div className="border-b border-slate-200 p-5">
          <h3 id={`${id}-title`} className="text-lg font-bold text-slate-900">Module prices</h3>
          <p className="mt-1 text-sm text-slate-600">{course.title}</p>
          <p className="mt-2 text-sm text-slate-700">Type what a learner pays for each module, in shillings. The whole course costs all the modules together.</p>
          {wasFree && <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">This course is free now. When you save these prices, new learners have to pay. Learners who are already enrolled keep it.</p>}
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="flex items-end gap-2">
            <label className="block flex-1 text-sm font-semibold text-slate-800">
              Same price for every module <span className="font-normal text-slate-500">(if you want)</span>
              <input inputMode="numeric" value={same} onChange={(e) => setSame(e.target.value)} onBlur={() => setSame(show(same))} placeholder="e.g. 50,000" className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100" />
            </label>
            <button type="button" disabled={Boolean(modulePriceError(same))} onClick={() => { setError(''); setTyped(Object.fromEntries(all.map((m) => [m.id, show(same)]))); }} className="min-h-[44px] rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-200 disabled:opacity-50">Fill in</button>
          </div>
          {terms.map((term) => (
            <fieldset key={term.label} className="space-y-2">
              <legend className="text-sm font-bold text-slate-900">{term.label}</legend>
              {term.modules.map(({ module, number }) => {
                const wrong = tried && modulePriceError(typed[module!.id]);
                return (
                  <label key={module!.id} className="flex items-center justify-between gap-3 text-sm text-slate-800">
                    <span className="min-w-0 break-words">Module {number}: {module!.title}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="text-xs text-slate-500">UGX</span>
                      <input
                        inputMode="numeric"
                        value={typed[module!.id]}
                        aria-invalid={Boolean(wrong)}
                        onChange={(e) => { setError(''); setTyped((t) => ({ ...t, [module!.id]: e.target.value })); }}
                        onBlur={() => setTyped((t) => ({ ...t, [module!.id]: show(t[module!.id]) }))}
                        className={`w-28 min-h-[44px] rounded-xl border bg-white px-3 text-right text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 ${wrong ? 'border-red-500' : 'border-slate-300'}`}
                      />
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ))}
        </div>
        <div className="space-y-3 border-t border-slate-200 bg-slate-50 p-5">
          <p className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-slate-700">
            <span>Whole course</span>
            <span><strong className="text-lg text-slate-900">{formatUgx(total)}</strong> (about {formatUsd(convertUgxToUsd(total, ugxPerUsd))})</span>
          </p>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="min-h-[44px] rounded-xl bg-white border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">Cancel</button>
            <button type="submit" disabled={saving} className="min-h-[44px] rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? 'Saving…' : 'Save prices'}</button>
          </div>
        </div>
      </form>
    </div>
  );
};
