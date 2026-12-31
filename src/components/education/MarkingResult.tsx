import React from 'react';
import type { Submission } from '../../types';
import { LATE_MARKS, PROJECT_MARKS, markingLines } from '../../utils/moduleProjects';

/** The filled-in marking sheet, as the learner and the administrator read it. */
export const MarkingResult: React.FC<{ submission: Submission }> = ({ submission }) => {
  const sheet = submission.marking;
  if (!sheet?.lines) return null;
  const max = submission.maxScore || PROJECT_MARKS;
  return (
    <ul className="divide-y divide-[#E2E2DC] text-[15px] text-black">
      {markingLines(max, sheet.kind).map((l) => (
        <li key={l.key} className="py-2">
          <p className="flex items-baseline justify-between gap-4">
            <span className="min-w-0 font-semibold">{l.name}</span>
            <strong className="shrink-0">{sheet.lines[l.key]?.marks ?? '–'} of {l.marks}</strong>
          </p>
          {sheet.lines[l.key]?.comment && <p className="wrap-break-word text-[#3A3D44]">{sheet.lines[l.key]!.comment}</p>}
        </li>
      ))}
      {sheet.late && (
        <li className="flex items-baseline justify-between gap-4 py-2">
          <span className="font-semibold">Handed in late</span>
          <strong className="shrink-0">−{(LATE_MARKS * max) / PROJECT_MARKS}</strong>
        </li>
      )}
      <li className="flex items-baseline justify-between gap-4 py-2 font-bold">
        <span>Total</span>
        <span>{submission.score ?? '–'} of {max}</span>
      </li>
    </ul>
  );
};
