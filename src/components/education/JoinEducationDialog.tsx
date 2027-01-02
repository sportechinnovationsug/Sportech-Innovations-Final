import React, { useRef, useState } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { getReadableErrorMessage } from '../../firebase/errors';

/** Asked once, before the first course of somebody who came to Sportech through another service. */
export const JoinEducationDialog: React.FC<{
  courseTitle: string;
  onJoin: () => Promise<void>;
  onClose: () => void;
}> = ({ courseTitle, onJoin, onClose }) => {
  const [joining, setJoining] = useState(false);
  const [problem, setProblem] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useDialogA11y(ref, { active: true, onClose });

  const join = async () => {
    setJoining(true);
    setProblem('');
    try {
      await onJoin();
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'We could not add Sportech Education to your account. Please try again.'));
      setJoining(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-education-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl p-6 text-black"
      >
        <h2 id="join-education-title" className="text-xl font-bold leading-snug">
          Join Sportech Education to start this course
        </h2>
        <p className="mt-2 text-[15px] font-semibold wrap-break-word">{courseTitle}</p>
        <p className="mt-3 text-[15px] leading-relaxed text-[#5E6168]">
          You already have a Sportech account, so you sign in the same way as now. Joining is free, and your other services stay as
          they are.
        </p>
        {problem && (
          <p role="alert" className="mt-3 text-[14px] text-red-700">
            {problem}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row-reverse">
          <button type="button" onClick={join} disabled={joining} className="btn-primary min-h-[44px] px-5 text-sm sm:flex-1">
            {joining ? 'Joining…' : 'Join and continue'}
          </button>
          <button type="button" onClick={onClose} disabled={joining} className="btn-secondary min-h-[44px] px-5 text-sm sm:flex-1">
            Not now
          </button>
        </div>
      </div>
    </div>
  );
};
