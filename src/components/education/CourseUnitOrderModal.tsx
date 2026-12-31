import { lockedModules, moduleFee, payableModules, shownModules, wholeModules } from '../../utils/modulePayment';
import React, { useEffect, useMemo, useState, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Coins,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import { Course, Enrolment, Lesson } from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { convertUgxToUsd, formatUsd, useForexRate } from '../../utils/forex';
import {
  computeUnitOrderSummary,
  getEnrolmentUnitAccess,
  resolveUnitFeeAllocations,
} from '../../utils/unitPricing';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { notifyPopupError } from '../../utils/safeHelpers';

interface CourseUnitOrderModalProps {
  isOpen: boolean;
  course: Course;
  lessons: Lesson[];
  userId: string;
  existingEnrolment?: Enrolment | null;
  initialMode?: 'full' | 'selected_units';
  preselectedUnitIds?: string[];
  onClose: () => void;
  onSuccess: (updatedEnrolment: Enrolment | undefined, message: string) => void;
}

export const CourseUnitOrderModal: React.FC<CourseUnitOrderModalProps> = ({
  isOpen,
  course,
  lessons,
  userId,
  existingEnrolment,
  initialMode = 'selected_units',
  preselectedUnitIds = [],
  onClose,
  onSuccess,
}) => {
  const { rateData, loading: loadingForex, refreshRate } = useForexRate();

  const accessInfo = useMemo(
    () => getEnrolmentUnitAccess(existingEnrolment, lessons, false),
    [existingEnrolment, lessons]
  );

  const allocations = useMemo(
    () => resolveUnitFeeAllocations(course, lessons, rateData.ugxPerUsd),
    [course, lessons, rateData.ugxPerUsd]
  );

  const remainingUnitIds = useMemo(
    () => lessons.filter((l) => !accessInfo.ownedUnitIds.has(l.id)).map((l) => l.id),
    [lessons, accessInfo.ownedUnitIds]
  );

  const modules = useMemo(() => payableModules(lessons, course), [lessons, course]);
  const locked = lockedModules(modules, accessInfo.ownedUnitIds);
  // A paid course is bought in order: only the next module can be chosen, or everything at once. Before the learner is
  // enrolled the window names no module.
  const inOrder = !allocations.coursePricing.isFree;
  const enrolled = existingEnrolment?.status === 'active';
  const offered = useMemo(
    () => (!inOrder ? modules : enrolled ? shownModules(modules, course, existingEnrolment, accessInfo.ownedUnitIds) : modules.slice(0, 1)),
    [inOrder, enrolled, modules, course, existingEnrolment, accessInfo.ownedUnitIds]
  );
  const count = (n: number) => `${n} module${n === 1 ? '' : 's'}`;

  const [mode, setMode] = useState<'full' | 'selected_units'>(initialMode);
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsgState] = useState<string | null>(null);
  const setErrorMsg = (msg: string | null) => {
    setErrorMsgState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Enrolment & Module Order Issue',
        where: 'Course Enrolment · Module Selection',
        message: msg,
        source: 'CourseUnitOrderModal',
      });
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);

    if (lessons.length === 0) {
      setMode('full');
      setSelectedUnitIds([]);
      return;
    }

    const validPreselected = wholeModules(preselectedUnitIds, offered, accessInfo.ownedUnitIds);

    if (validPreselected.length > 0) {
      setMode('selected_units');
      setSelectedUnitIds(validPreselected);
    } else if (initialMode === 'full') {
      setMode('full');
      setSelectedUnitIds(remainingUnitIds);
    } else {
      setMode('selected_units');
      // Start with the first module that the learner does not have yet
      const first = lockedModules(modules, accessInfo.ownedUnitIds)[0];
      setSelectedUnitIds(first ? wholeModules([first.units[0].id], [first], accessInfo.ownedUnitIds) : []);
    }
  }, [isOpen, initialMode, preselectedUnitIds, lessons, modules, offered, remainingUnitIds, accessInfo.ownedUnitIds]);

  const orderSummary = useMemo(
    () =>
      computeUnitOrderSummary(
        course,
        mode,
        selectedUnitIds,
        lessons,
        accessInfo.ownedUnitIds,
        rateData.ugxPerUsd
      ),
    [course, mode, selectedUnitIds, lessons, accessInfo.ownedUnitIds, rateData.ugxPerUsd]
  );

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen, onClose: onClose });
  if (!isOpen) return null;

  const isFreeOrder = orderSummary.coursePricing.isFree || orderSummary.amountUgx === 0;

  const toggleModule = (unitIds: string[]) => {
    const ids = wholeModules(unitIds, modules, accessInfo.ownedUnitIds);
    if (ids.length === 0) return;
    setSelectedUnitIds((prev) => {
      const now = mode === 'full' ? remainingUnitIds : prev;
      return ids.every((id) => now.includes(id)) ? now.filter((id) => !ids.includes(id)) : [...new Set([...now, ...ids])];
    });
    setMode('selected_units');
  };
  const chosenModules = mode === 'full' ? locked.length : locked.filter((m) => wholeModules([m.units[0].id], [m], accessInfo.ownedUnitIds).every((id) => selectedUnitIds.includes(id))).length;

  const handleConfirmOrder = async () => {
    setErrorMsg(null);

    if (mode === 'selected_units' && lessons.length > 0 && orderSummary.newUnitIds.length === 0) {
      setErrorMsg(`Please select at least one module to unlock, or switch to Full Course.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await educationService.enrolCourseUnitsOrFull(userId, course, {
        // Every module chosen is the whole course, so that the certificate is not held back.
        mode: orderSummary.willCompleteFullCourse ? 'full' : mode,
        unitIds: orderSummary.newUnitIds,
        allLessons: lessons,
        amountUgx: orderSummary.amountUgx,
        amountUsd: orderSummary.amountUsd,
        exchangeRateUgxPerUsd: rateData.ugxPerUsd,
        percentagePaid: orderSummary.percentageToPay,
        paymentMethod: isFreeOrder ? 'Free Enrolment' : 'Enrolment Request',
      });

      if (res.success) {
        onSuccess(res.enrolment, res.message);
        onClose();
      } else {
        setErrorMsg(res.message);
      }
    } catch (err: any) {
      console.info('Order checkout notice:', err);
      setErrorMsg(getReadableErrorMessage(err, 'Unable to process module order. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-xs animate-in fade-in">
      <div
        className="relative w-full max-w-2xl max-h-[92vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-900"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
              Flexible Course &amp; Module Enrolment Order
            </span>
            <h3 className="font-bold text-base sm:text-lg text-slate-900 min-w-0 wrap-break-word">
              {course.title}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {inOrder ? 'Pay module by module, in order, or for the whole course.' : 'Choose whole modules, or the whole course.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
            aria-label="Close order modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Mode Switcher: Individual Units vs Full Course */}
          {lessons.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setMode('selected_units');
                  if (inOrder && locked[0]) setSelectedUnitIds(wholeModules([locked[0].units[0].id], [locked[0]], accessInfo.ownedUnitIds));
                }}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                  mode === 'selected_units'
                    ? 'bg-blue-50 border-blue-600 ring-2 ring-blue-100 shadow-2xs'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    mode === 'selected_units'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-xs text-slate-900">
                    {!inOrder ? 'Choose modules' : accessInfo.ownedCount > 0 ? 'The next module' : 'The first module'}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {inOrder
                      ? 'It comes with everything inside it. After that you can add the module that follows.'
                      : 'Pick the modules you want. Each one comes with everything inside it.'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('full');
                  setSelectedUnitIds(remainingUnitIds);
                }}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                  mode === 'full'
                    ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-100 shadow-2xs'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    mode === 'full'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-xs text-slate-900">
                    {accessInfo.ownedCount > 0 ? 'Unlock everything that is left' : 'Full course (100%)'}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {accessInfo.ownedCount > 0
                      ? `Unlock the other ${count(locked.length)} without paying again for the ones you have.`
                      : `Complete syllabus (${count(modules.length)}) for ${allocations.coursePricing.isFree ? 'Free' : `${allocations.coursePricing.ugxFormatted} / ${allocations.coursePricing.usdFormatted}`}.`}
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Course Units Checklist with Admin-Assigned % Share & Dual Currency */}
          {lessons.length > 0 && !(inOrder && mode === 'full') && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-blue-600" />
                  <span>{inOrder ? 'Your modules' : `Choose your modules (${modules.length})`}</span>
                </span>

                <div className="flex items-center gap-2">
                  {!inOrder && remainingUnitIds.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('selected_units');
                          setSelectedUnitIds(remainingUnitIds);
                        }}
                        className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                      >
                        Select All Available
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => {
                          setMode('selected_units');
                          setSelectedUnitIds([]);
                        }}
                        className="text-[11px] font-semibold text-slate-500 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {offered.map((module) => {
                  const unit = module.units[0];
                  const ids = module.units.map((u) => u.id);
                  const isOwned = ids.every((id) => accessInfo.ownedUnitIds.has(id));
                  const isChecked = isOwned || mode === 'full' || ids.every((id) => accessInfo.ownedUnitIds.has(id) || selectedUnitIds.includes(id));
                  const fee = moduleFee(module, course, lessons, isOwned ? new Set() : accessInfo.ownedUnitIds, rateData.ugxPerUsd);

                  return (
                    <button
                      key={module.id}
                      type="button"
                      aria-pressed={isChecked}
                      disabled={isOwned}
                      onClick={() => toggleModule(ids)}
                      className={`w-full p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                        isOwned
                          ? 'bg-emerald-50/70 border-emerald-200 cursor-default'
                          : isChecked
                          ? 'bg-blue-50/70 border-blue-400 shadow-2xs cursor-pointer'
                          : 'bg-white border-slate-200 hover:border-slate-300 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            isOwned
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : isChecked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-white border-slate-300'
                          }`}
                        >
                          {isChecked && <Check className="w-3.5 h-3.5" />}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-slate-900">
                              {inOrder && !enrolled ? module.label : module.title}
                            </span>
                            {isOwned && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9px] font-bold uppercase inline-flex items-center gap-0.5">
                                <Unlock className="w-2.5 h-2.5" />
                                Enrolled
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                            <span>{unit.year || course.year || 'Year 1'} • {unit.semester || course.semester || 'Semester 1'}</span>
                            <span>•</span>
                            <span>{module.units.length > 1 ? `${module.units.length} sub-modules` : unit.estimatedDuration || '1 part'}</span>
                          </div>
                        </div>
                      </div>

                      {/* Percentage Share + Unit Amount */}
                      <div className="text-right shrink-0 space-y-0.5">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-extrabold text-slate-700">
                          {fee.percentageToPay}% of fee
                        </span>
                        <div className="font-extrabold text-slate-900 text-xs">
                          {allocations.coursePricing.isFree ? 'FREE' : fee.ugxFormatted}
                        </div>
                        {!allocations.coursePricing.isFree && (
                          <div className="text-[10px] font-semibold text-emerald-700">
                            &asymp; {fee.usdFormatted} USD
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Order Pricing & FOREX Summary Card */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-blue-600" />
                <span>Order Summary</span>
              </span>

              {!isFreeOrder && (
                <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                  <span>FOREX: 1 USD = UGX {rateData.ugxPerUsd.toLocaleString()}</span>
                  <button
                    type="button"
                    onClick={() => refreshRate()}
                    disabled={loadingForex}
                    className="p-1 rounded bg-white border border-slate-200 hover:bg-blue-50 text-blue-600 cursor-pointer disabled:opacity-50"
                    title="Refresh live FOREX rate"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingForex ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                <div className="text-[10px] text-slate-500 font-semibold">In your order</div>
                <div className="font-bold text-sm text-slate-900 mt-0.5">
                  {lessons.length === 0
                    ? 'Full Course'
                    : `${chosenModules} of ${count(modules.length)}`}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                <div className="text-[10px] text-slate-500 font-semibold">Course Fee Share</div>
                <div className="font-bold text-sm text-blue-700 mt-0.5">
                  {orderSummary.percentageToPay}%
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <div className="text-[10px] text-emerald-800 font-semibold">Fee Allocation Summary</div>
                <div className="font-black text-sm text-slate-900 mt-0.5">
                  {isFreeOrder ? 'FREE (UGX 0)' : orderSummary.ugxFormatted}
                </div>
                {!isFreeOrder && (
                  <div className="text-[10px] font-bold text-emerald-700">
                    &asymp; {formatUsd(convertUgxToUsd(orderSummary.amountUgx, rateData.ugxPerUsd))} USD
                  </div>
                )}
              </div>
            </div>
          </div>

          {errorMsg && (
            <PopupMessageNotice
              variant="error"
              title="Enrolment Order Notice"
              message={errorMsg}
              onDismiss={() => setErrorMsg(null)}
            />
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              {!isFreeOrder
                ? 'Nothing is charged here. We confirm your payment with you, then the course unlocks.'
                : orderSummary.willCompleteFullCourse
                  ? 'Unlocks the whole course.'
                  : 'Unlocks the modules you chose. You can add the others at any time.'}
            </span>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmOrder}
              disabled={submitting || (mode === 'selected_units' && lessons.length > 0 && orderSummary.newUnitIds.length === 0)}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>{isFreeOrder ? 'Processing Order...' : 'Sending request...'}</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {isFreeOrder
                      ? `Enrol Now (${orderSummary.willCompleteFullCourse ? 'whole course' : count(chosenModules)})`
                      : `Send enrolment request (${orderSummary.willCompleteFullCourse ? 'whole course' : count(chosenModules)})`}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
