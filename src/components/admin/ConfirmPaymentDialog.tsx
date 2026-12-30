import React, { useEffect, useId, useRef, useState } from 'react';
import type { Course, Enrolment, Lesson } from '../../types';
import { educationService } from '../../services/educationService';
import { checkRequest, type CheckedRequest } from '../../utils/modulePayment';
import { convertUgxToUsd, formatUgx, formatUsd } from '../../utils/forex';
import { useDialogA11y } from '../../hooks/useDialogA11y';

/** Before a payment is confirmed: what the learner asked for, and what it costs by the course's own prices. */
export const ConfirmPaymentDialog: React.FC<{
  enrolment: Enrolment;
  learner: string;
  ugxPerUsd: number;
  onClose: () => void;
  onDone: (enrolment: Enrolment, message: string) => void;
}> = ({ enrolment, learner, ugxPerUsd, onClose, onDone }) => {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [checked, setChecked] = useState<CheckedRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [problem, setProblem] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useDialogA11y(ref, { active: true, onClose: () => !saving && onClose() });

  // The prices and the request are read again, because the lists on the page can be some minutes old.
  useEffect(() => {
    let gone = false;
    void (async () => {
      const [fresh, freshCourse, lessons] = await Promise.all([
        educationService.getEnrolmentForAdmin(enrolment.id).catch(() => null),
        educationService.getCourseById(enrolment.courseId).catch(() => null),
        educationService.getCourseLessons(enrolment.courseId).catch(() => [] as Lesson[]),
      ]);
      if (gone) return;
      const result = fresh && freshCourse ? checkRequest(fresh, freshCourse, lessons, ugxPerUsd) : null;
      setCourse(freshCourse);
      setChecked(result);
      if (!fresh || !freshCourse || lessons.length === 0) setProblem('The request or the course could not be read. Check your internet connection and try again.');
      else if (!result) setProblem('This request names nothing that can still be opened. The learner may have it already, or the modules were changed. Ask the learner to send a new request.');
      setLoading(false);
    })();
    return () => { gone = true; };
  }, [enrolment.id, enrolment.courseId, ugxPerUsd]);

  /** `agreed`: the older price, when the administrator accepts it. */
  const confirm = async (agreed = false) => {
    if (!checked) return;
    const amount = agreed ? { amountUgx: checked.requestedUgx, amountUsd: convertUgxToUsd(checked.requestedUgx, ugxPerUsd) } : {};
    setSaving(true);
    setError('');
    const res = await educationService.confirmEnrolmentPayment(enrolment.id, { ...checked, ...amount });
    if (res.success && res.enrolment) {
      onDone(res.enrolment, res.message);
      return;
    }
    setError(res.message);
    setSaving(false);
  };

  return (
    <div ref={ref} className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
      <div className="flex w-full max-w-lg flex-col rounded-t-3xl sm:rounded-3xl bg-white shadow-xl max-h-[92dvh] overflow-hidden">
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-sm text-slate-800">
          <div>
            <h3 id={`${id}-title`} className="text-lg font-bold text-slate-900">Did you receive this payment?</h3>
            <p className="mt-1 text-slate-600">{learner}</p>
            <p className="text-slate-600">{course?.title || enrolment.courseTitle}</p>
          </div>
          {loading && <p role="status">Reading the prices…</p>}
          {problem && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-800">{problem}</p>}
          {checked && (
            <>
              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {checked.whole ? (
                  <li className="py-2.5">The whole course ({checked.modules.length} {checked.modules.length === 1 ? 'module' : 'modules'})</li>
                ) : (
                  checked.modules.map((m) => (
                    <li key={m.title} className="flex justify-between gap-3 py-2.5">
                      <span className="min-w-0 break-words">{m.title}</span>
                      <span className="shrink-0">{formatUgx(m.priceUgx)}</span>
                    </li>
                  ))
                )}
              </ul>
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <span>Price in your course</span>
                <span><strong className="text-xl text-slate-900">{formatUgx(checked.amountUgx)}</strong> (about {formatUsd(checked.amountUsd)})</span>
              </p>
              {checked.differs && (
                <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-amber-950">
                  <p className="font-bold">The request says {formatUgx(checked.requestedUgx)}</p>
                  <p className="mt-1">That is not the price in your course. Either you changed the price after the learner asked, or somebody changed the request. Check how much money you really received.</p>
                  {checked.requestedUgx > 0 && (
                    <button type="button" onClick={() => confirm(true)} disabled={saving} className="mt-2 min-h-[44px] rounded-xl border border-amber-400 bg-white px-4 font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-60">I received {formatUgx(checked.requestedUgx)} and I agree</button>
                  )}
                </div>
              )}
            </>
          )}
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-800">{error}</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 p-5">
          <button type="button" onClick={onClose} disabled={saving} className="min-h-[44px] rounded-xl bg-white border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100">{checked ? 'Not yet' : 'Close'}</button>
          {checked && (
            <button type="button" onClick={() => confirm()} disabled={saving} className="min-h-[44px] rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              {saving ? 'Confirming…' : checked.amountUgx > 0 ? `Yes, I received ${formatUgx(checked.amountUgx)}` : 'Open without payment'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
