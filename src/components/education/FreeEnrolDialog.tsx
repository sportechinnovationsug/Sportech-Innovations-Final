import React, { useRef, useState } from 'react';
import { Award, BookOpen, FolderOpen, Info } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { getReadableErrorMessage } from '../../firebase/errors';
import { educationService } from '../../services/educationService';
import type { Course, Enrolment, Lesson } from '../../types';
import { modulesLabel } from '../../utils/academicStructure';

/** Enrolling in a free course: what the learner gets, and one button. Paid courses use CourseUnitOrderModal. */
export const FreeEnrolDialog: React.FC<{
  course: Course;
  lessons: Lesson[];
  userId: string;
  ugxPerUsd: number;
  onClose: () => void;
  onSuccess: (enrolment: Enrolment | undefined, message: string) => void;
}> = ({ course, lessons, userId, ugxPerUsd, onClose, onSuccess }) => {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: true, onClose: onClose });

  const enrol = async () => {
    setBusy(true);
    setProblem('');
    try {
      const res = await educationService.enrolCourseUnitsOrFull(userId, course, {
        mode: 'full',
        unitIds: lessons.map((l) => l.id),
        allLessons: lessons,
        amountUgx: 0,
        amountUsd: 0,
        exchangeRateUgxPerUsd: ugxPerUsd,
        percentagePaid: 100,
        paymentMethod: 'Free Enrolment',
      });
      if (!res.success) throw new Error(res.message);
      onSuccess(res.enrolment, `You are enrolled in “${course.title}”.`);
      onClose();
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'We could not enrol you right now. Please try again.'));
      setBusy(false);
    }
  };

  const points =
    lessons.length > 0
      ? ([
          [BookOpen, `The whole course: ${modulesLabel(lessons, course)}`],
          [FolderOpen, 'It is kept for you under My courses'],
          [Award, 'A certificate when you have finished everything'],
        ] as const)
      : ([
          [Info, 'The lessons of this course are not ready yet'],
          [FolderOpen, 'You can enrol now and find it under My courses'],
        ] as const);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="free-enrol-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl p-6 text-black"
      >
        <h2 id="free-enrol-title" className="text-xl font-bold leading-snug wrap-break-word">
          {course.title}
        </h2>
        <p className="mt-1 text-[15px] text-[#5E6168]">This course is free. There is nothing to pay.</p>
        <ul className="mt-5 space-y-3">
          {points.map(([Icon, text]) => (
            <li key={text} className="flex items-start gap-3 text-[15px] leading-snug">
              <Icon className="mt-px h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
        {problem && (
          <p role="alert" className="mt-4 text-[14px] text-red-700">
            {problem}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
          <button type="button" onClick={enrol} disabled={busy} className="btn-primary min-h-[44px] px-5 text-sm sm:flex-1">
            {busy ? 'Enrolling…' : 'Enrol for free'}
          </button>
          <button type="button" onClick={onClose} disabled={busy} className="btn-secondary min-h-[44px] px-5 text-sm sm:flex-1">
            Not now
          </button>
        </div>
      </div>
    </div>
  );
};
