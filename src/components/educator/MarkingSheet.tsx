import React, { useEffect, useId, useState } from 'react';
import { BookLock } from 'lucide-react';
import type { ProjectMarkingSheet } from '../../types';
import { educationService } from '../../services/educationService';
import { LATE_MARKS, PROJECT_MARKS, markingLines, markingTotal, type MarkingKey } from '../../utils/moduleProjects';

/** The educator marks a project line by line. The marks are added up here, and again by the database. */
export const MarkingSheet: React.FC<{ sheet: ProjectMarkingSheet; maxScore: number; onChange: (sheet: ProjectMarkingSheet) => void }> = ({ sheet, maxScore, onChange }) => {
  const id = useId();
  const set = (key: MarkingKey, change: { marks?: number; comment?: string }) => onChange({ ...sheet, lines: { ...sheet.lines, [key]: { ...sheet.lines[key], ...change } } });
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="mb-1 text-[16px] font-bold text-black">Marking sheet</legend>
      <ol className="space-y-3">
        {markingLines(maxScore, sheet.kind).map((l) => {
          const line = sheet.lines[l.key];
          const steps = [l.marks, Math.round(l.marks) / 2, 0];
          return (
            <li key={l.key} className="space-y-2.5 rounded-[14px] border border-[#E2E2DC] bg-white p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={`${id}-${l.key}`} className="min-w-0 text-[15px] font-bold text-black">{l.name}{l.by && <span className="block text-[14px] font-normal text-[#5E6168]">{l.by.replace('your educator at Sportech', 'you, the educator').replace('your supervisor', 'the signed form of the supervisor')}</span>}</label>
                <span className="flex shrink-0 items-center gap-2 text-[15px] text-[#3A3D44]">
                  <input
                    id={`${id}-${l.key}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={l.marks}
                    step={0.5}
                    value={line?.marks ?? ''}
                    onChange={(e) => set(l.key, { marks: e.target.value === '' ? undefined : Number(e.target.value) })}
                    className="min-h-[44px] w-[76px] rounded-xl border border-slate-400 bg-white px-2 text-center text-[17px] font-bold text-black focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20"
                  />
                  of {l.marks}
                </span>
              </div>
              <div role="group" aria-label={`What ${l.name} is worth`} className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {[l.full, l.half, l.none].map((words, i) => (
                  <button
                    key={words + i}
                    type="button"
                    aria-pressed={line?.marks === steps[i]}
                    onClick={() => set(l.key, { marks: steps[i] })}
                    className={`min-h-[44px] cursor-pointer rounded-[10px] border px-3 py-2 text-left text-[14px] leading-snug ${line?.marks === steps[i] ? 'border-[#245BFF] bg-[#EEF2FF] text-black' : 'border-[#E2E2DC] bg-[#F7F7F3] text-[#3A3D44] hover:border-[#245BFF]'}`}
                  >
                    <strong className="text-black">{steps[i]}:</strong> {words}
                  </button>
                ))}
              </div>
              <input
                type="text"
                maxLength={600}
                aria-label={`Comment on ${l.name}`}
                value={line?.comment || ''}
                onChange={(e) => set(l.key, { comment: e.target.value })}
                placeholder="Comment for the learner"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-[15px] text-black focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20"
              />
            </li>
          );
        })}
      </ol>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-[15px] text-black">
        <input type="checkbox" checked={Boolean(sheet.late)} onChange={(e) => onChange({ ...sheet, late: e.target.checked })} className="h-5 w-5 shrink-0 accent-[#245BFF]" />
        Handed in up to one week late: {(LATE_MARKS * maxScore) / PROJECT_MARKS} marks less
      </label>
      <p role="status" className="flex items-baseline justify-between gap-3 rounded-[14px] bg-black px-4 py-3 text-[17px] font-bold text-white">
        <span>Total</span>
        <span>{markingTotal(sheet, maxScore)} of {maxScore}</span>
      </p>
    </fieldset>
  );
};

/** How to mark this task. It comes only to staff, from its own place in the database. */
export const MarkingGuide: React.FC<{ materialId: string }> = ({ materialId }) => {
  const [guide, setGuide] = useState('');
  useEffect(() => {
    let isOn = true;
    setGuide('');
    educationService.getMarkingGuides([materialId]).then((g) => isOn && setGuide(g[materialId] || '')).catch(() => {});
    return () => {
      isOn = false;
    };
  }, [materialId]);
  if (!guide) return null;
  return (
    <details className="rounded-[14px] border border-[#C9D6FF] bg-[#F5F8FF] p-4">
      <summary className="flex min-h-[28px] cursor-pointer items-center gap-2 text-[15px] font-bold text-black">
        <BookLock className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" />
        Marking guide, only for staff
      </summary>
      <p className="mt-3 whitespace-pre-line wrap-break-word text-[15px] leading-relaxed text-black">{guide}</p>
    </details>
  );
};
