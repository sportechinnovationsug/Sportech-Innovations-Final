import React, { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getReadableErrorMessage } from '../../firebase/errors';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type { ServiceId } from '../../types';
import { isMemberOf, isOwnService, joinWords, type JoinPlace } from '../../utils/joinPlaces';

const JoinServiceDialog: React.FC<{ title: string; text: string; about?: string; onJoin: () => Promise<void>; onClose: () => void }> = ({
  title,
  text,
  about,
  onJoin,
  onClose,
}) => {
  const [joining, setJoining] = useState(false);
  const [problem, setProblem] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: true, onClose: onClose });

  const join = async () => {
    setJoining(true);
    setProblem('');
    try {
      await onJoin();
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'We could not add this to your account. Please try again.'));
      setJoining(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-service-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-2xl p-6 text-left text-black"
      >
        <h2 id="join-service-title" className="text-xl font-bold leading-snug">
          {title}
        </h2>
        {about && <p className="mt-2 text-[15px] font-semibold wrap-break-word">{about}</p>}
        <p className="mt-3 text-[15px] leading-relaxed text-[#5E6168]">{text}</p>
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

/**
 * Use it before the first real step in a service: `joinFirst(() => startTheStep())`, and show `joinDialog` on the page.
 * A member goes straight on; anybody else is asked once, and the step goes on by itself after joining.
 */
export function useJoinFirst(place: JoinPlace, about?: string): { joinFirst: (step: () => void) => void; joinDialog: React.ReactNode } {
  const { user, profile, registerForApp } = useAuth();
  const [step, setStep] = useState<(() => void) | null>(null);
  const joinFirst = (next: () => void) => (!user || isMemberOf(profile, place) ? next() : setStep(() => next));
  const joinDialog = step && user && (
    <JoinServiceDialog
      {...joinWords(profile, place)}
      about={about}
      onClose={() => setStep(null)}
      onJoin={async () => {
        if (isOwnService(place)) await registerForApp('code-academy', undefined, place);
        else await registerForApp(place as ServiceId);
        setStep(null);
        step();
      }}
    />
  );
  return { joinFirst, joinDialog };
}
