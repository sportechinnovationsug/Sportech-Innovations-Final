import React, { useId, useState } from 'react';
import type { Course, CourseModule } from '../../types';
import { orderedModules, STANDARD_ACADEMIC_YEARS, STANDARD_SEMESTERS } from '../../utils/academicStructure';
import { MODULE_PRICE_MAX, MODULE_PRICE_MIN, modulePriceError, readPrice } from '../../utils/unitPricing';
import { getReadableErrorMessage } from '../../firebase/errors';

const field = 'mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100';
const withOwn = (list: string[], own: string) => (list.includes(own) ? list : [...list, own]);

/** Add or change a module of a course: its name, code, year and semester. */
export const CourseModuleDialog: React.FC<{
  course: Course;
  module: CourseModule | null;
  /** How many sub-modules the module has now. */
  subModules: number;
  onClose: () => void;
  onSave: (module: CourseModule) => Promise<void>;
}> = ({ course, module, subModules, onClose, onSave }) => {
  const id = useId();
  const last = orderedModules(course).at(-1);
  const [form, setForm] = useState<CourseModule>(
    module || { id: `m${Date.now().toString(36)}`, title: '', code: '', year: last?.year || course.year || 'Year 1', semester: last?.semester || course.semester || 'Semester 1' }
  );
  // A course with module prices needs one for every module, also for a new one.
  const priced = (course.modules || []).some((m) => m.priceUgx);
  const [price, setPrice] = useState(module?.priceUgx ? module.priceUgx.toLocaleString('en-US') : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (part: Partial<CourseModule>) => setForm((f) => ({ ...f, ...part }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setError('Please write the name of the module.');
    if (priced && modulePriceError(price)) return setError(`Please type a price from UGX ${MODULE_PRICE_MIN.toLocaleString('en-US')} to UGX ${MODULE_PRICE_MAX.toLocaleString('en-US')}.`);
    setSaving(true);
    setError('');
    try {
      await onSave({ ...form, title: form.title.trim(), code: form.code?.trim(), ...(priced ? { priceUgx: readPrice(price)! } : {}) });
      onClose();
    } catch (err) {
      setError(getReadableErrorMessage(err, 'The module could not be saved. Please try again.'));
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onKeyDown={(e) => e.key === 'Escape' && !saving && onClose()}>
      <form noValidate onSubmit={submit} className="w-full max-w-lg space-y-4 rounded-t-3xl sm:rounded-3xl bg-white p-6 shadow-xl max-h-[92dvh] overflow-y-auto">
        <div>
          <h3 id={`${id}-title`} className="text-lg font-bold text-slate-900">{module ? 'Edit module' : 'Add a module'}</h3>
          <p className="mt-1 text-sm text-slate-600">{course.title}</p>
        </div>
        <label className="block text-sm font-semibold text-slate-800">
          Module name *
          <input autoFocus maxLength={160} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Computer Literacy" className={field} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-slate-800">
            Year *
            <select value={form.year} onChange={(e) => set({ year: e.target.value })} className={field}>
              {withOwn(STANDARD_ACADEMIC_YEARS, form.year).map((y) => <option key={y}>{y}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-slate-800">
            Semester *
            <select value={form.semester} onChange={(e) => set({ semester: e.target.value })} className={field}>
              {withOwn(STANDARD_SEMESTERS, form.semester).map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-slate-800">What is inside this module?</legend>
          {([
            [false, 'Sub-modules', 'Each sub-module has its own topics: 2.1, then topic 2.1.1.'],
            [true, 'Topics only', 'The topics belong to the module itself: topic 2.1, then sub-topic 2.1.1.'],
          ] as const).map(([direct, label, text]) => (
            <label key={label} className={`flex items-start gap-3 rounded-xl border p-3 text-sm ${Boolean(form.direct) === direct ? 'border-blue-600 bg-blue-50' : 'border-slate-300'} ${direct && subModules > 1 ? 'opacity-60' : 'cursor-pointer'}`}>
              <input type="radio" name={`${id}-inside`} className="mt-0.5 h-4 w-4" checked={Boolean(form.direct) === direct} disabled={direct && subModules > 1} onChange={() => set({ direct })} />
              <span>
                <span className="block font-semibold text-slate-900">{label}</span>
                <span className="block text-xs text-slate-600">{text}</span>
              </span>
            </label>
          ))}
          {subModules > 1 && <p className="text-xs text-slate-600">This module has {subModules} sub-modules. To use topics only, first move or delete them until one is left.</p>}
          {subModules === 1 && !module?.direct && form.direct && <p className="text-xs text-slate-600">The topics of its one sub-module become the topics of the module.</p>}
        </fieldset>
        <label className="block text-sm font-semibold text-slate-800">
          How is it marked? *
          <select value={form.marking || ''} onChange={(e) => set({ marking: (e.target.value || undefined) as CourseModule['marking'] })} className={field}>
            <option value="">Coursework 20, project 20, final assessment 60</option>
            <option value="whole">One project of 100 marks</option>
            <option value="training">Industrial training, 100 marks</option>
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-800">
          Code in the syllabus <span className="font-normal text-slate-500">(if it has one)</span>
          <input maxLength={60} value={form.code || ''} onChange={(e) => set({ code: e.target.value })} placeholder="e.g. NCITM111" className={field} />
        </label>
        {priced && (
          <label className="block text-sm font-semibold text-slate-800">
            Price of this module in shillings (UGX) *
            <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 50,000" className={field} />
          </label>
        )}
        <p className="text-xs text-slate-600">The number of the module is given by the app: by year, then semester, then the order you choose. Its sub-modules always stay in the same year and semester.</p>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-[44px] rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-200">Cancel</button>
          <button type="submit" disabled={saving} className="min-h-[44px] rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{saving ? 'Saving…' : 'Save module'}</button>
        </div>
      </form>
    </div>
  );
};
