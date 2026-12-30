import React, { useId, useState } from 'react';
import type { Course, CourseModule } from '../../types';
import { orderedModules, STANDARD_ACADEMIC_YEARS, STANDARD_SEMESTERS } from '../../utils/academicStructure';
import { getReadableErrorMessage } from '../../firebase/errors';

const field = 'mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100';
const withOwn = (list: string[], own: string) => (list.includes(own) ? list : [...list, own]);

/** Add or change a module of a course: its name, code, year and semester. */
export const CourseModuleDialog: React.FC<{
  course: Course;
  module: CourseModule | null;
  onClose: () => void;
  onSave: (module: CourseModule) => Promise<void>;
}> = ({ course, module, onClose, onSave }) => {
  const id = useId();
  const last = orderedModules(course).at(-1);
  const [form, setForm] = useState<CourseModule>(
    module || { id: `m${Date.now().toString(36)}`, title: '', code: '', year: last?.year || course.year || 'Year 1', semester: last?.semester || course.semester || 'Semester 1' }
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (part: Partial<CourseModule>) => setForm((f) => ({ ...f, ...part }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return setError('Please write the name of the module.');
    setSaving(true);
    setError('');
    try {
      await onSave({ ...form, title: form.title.trim(), code: form.code?.trim() });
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
        <label className="block text-sm font-semibold text-slate-800">
          Code in the syllabus <span className="font-normal text-slate-500">(if it has one)</span>
          <input maxLength={60} value={form.code || ''} onChange={(e) => set({ code: e.target.value })} placeholder="e.g. NCITM111" className={field} />
        </label>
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
