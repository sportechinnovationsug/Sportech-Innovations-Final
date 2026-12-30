import React, { useState, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  X,
  Sparkles,
  ArrowRight,
  GraduationCap,
  Code2,
  Trophy,
  Scale,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { ServiceId, UserProfile } from '../../types';
import { getReadableErrorMessage } from '../../firebase/errors';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { notifyPopupError } from '../../utils/safeHelpers';

interface AppAccessGateModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentService: ServiceId | null;
  targetService: ServiceId | null;
  onConfirmRegisterAndSwitch: (target: ServiceId) => Promise<void>;
  onOpenAuth: (mode: 'signin' | 'signup', service: ServiceId) => void;
  user: any;
  profile: UserProfile | null;
  isEducator: boolean;
}

export const AppAccessGateModal: React.FC<AppAccessGateModalProps> = ({
  isOpen,
  onClose,
  currentService,
  targetService,
  onConfirmRegisterAndSwitch,
  onOpenAuth,
  user,
  profile,
  isEducator,
}) => {
  const [activating, setActivating] = useState(false);
  const [error, setErrorState] = useState<string | null>(null);
  const setError = (msg: string | null) => {
    setErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Academy Activation Issue',
        where: 'Academy Access Registration',
        message: msg,
        source: 'AppAccessGateModal',
      });
    }
  };

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen && Boolean(targetService), onClose: onClose });
  if (!isOpen || !targetService) return null;

  const getServiceInfo = (id: ServiceId) => {
    switch (id) {
      case 'code-academy':
        return {
          name: 'Sportech Code Academy',
          tagline: 'Sports Software Engineering & Performance Telemetry',
          icon: Code2,
          color: 'blue',
          accentBg: 'bg-blue-50 text-blue-700 border-blue-200',
          btnBg: 'bg-blue-600 hover:bg-blue-700 text-white',
        };
      case 'athlete-education':
        return {
          name: 'Sportech Athlete Academy',
          tagline: 'Sports Science, Athletic Career & High Performance',
          icon: GraduationCap,
          color: 'indigo',
          accentBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
          btnBg: 'bg-indigo-600 hover:bg-indigo-700 text-white',
        };
      case 'coach-education':
        return {
          name: 'Sportech Coaches Academy',
          tagline: 'Tactical Coaching Pedagogy & Team Management',
          icon: Trophy,
          color: 'sky',
          accentBg: 'bg-sky-50 text-sky-800 border-sky-200',
          btnBg: 'bg-sky-600 hover:bg-sky-700 text-white',
        };
      case 'referees-academy':
        return {
          name: 'Sportech Referees Academy',
          tagline: 'Match Officiating, VAR Operations & Dispute Management',
          icon: Scale,
          color: 'amber',
          accentBg: 'bg-amber-50 text-amber-800 border-amber-200',
          btnBg: 'bg-amber-600 hover:bg-amber-700 text-white',
        };
    }
  };

  const currentInfo = currentService ? getServiceInfo(currentService) : null;
  const targetInfo = getServiceInfo(targetService);
  const TargetIcon = targetInfo.icon;

  const handleActivate = async () => {
    setActivating(true);
    setError(null);
    try {
      await onConfirmRegisterAndSwitch(targetService);
      onClose();
    } catch (err: any) {
      console.info('App access activation handled:', err?.code || 'activation-error');
      setError(getReadableErrorMessage(err, 'Failed to activate access. Please check your network connection.'));
    } finally {
      setActivating(false);
    }
  };

  return (
    <div
      ref={dialogRef}
        role="dialog"
      aria-modal="true"
      aria-labelledby="app-access-gate-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
    >
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        
        {/* Header */}
        <div className="p-5 sm:p-6 bg-linear-to-r from-blue-50 via-white to-indigo-50 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-center text-blue-600 shrink-0 mt-0.5">
              <TargetIcon className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                  Academy Access Security
                </span>
                <span className="text-[10px] text-slate-500 font-medium">
                  Isolated App Stream
                </span>
              </div>
              <h3 id="app-access-gate-title" className="text-base sm:text-lg font-bold text-slate-900 mt-1 leading-snug">
                Sign In or Sign Up to Access {targetInfo.name}
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 text-slate-700 text-xs sm:text-sm">
          
          {error && (
            <PopupMessageNotice
              variant="error"
              title="Activation Notice"
              message={error}
              onDismiss={() => setError(null)}
            />
          )}

          {/* Context Explainer */}
          {currentInfo && (
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-slate-600 text-xs space-y-1">
              <span className="font-semibold text-slate-800 block">Current Academy Session:</span>
              <p>
                You are currently inside <strong>{currentInfo.name}</strong>. To maintain separate academic transcripts, module assessments, and educator rosters, you must sign up or sign in for <strong>{targetInfo.name}</strong> before switching.
              </p>
            </div>
          )}

          {/* How enrolment works */}
          <div className="p-4 rounded-2xl bg-white border border-[#E6E6E0] space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-black text-xs">
              <Sparkles className="w-4 h-4 text-[#245BFF] shrink-0" />
              <span>Free and paid courses</span>
            </div>
            <p className="text-slate-600 text-[11px] leading-relaxed">
              Free courses open straight away; paid courses unlock once your payment is confirmed. New learners also get 7 days of free access to selected paid courses.
            </p>
          </div>

          {/* CONDITIONAL ACTIONS: NOT LOGGED IN VS LOGGED IN LEARNER VS EDUCATOR */}
          {!user ? (
            /* User is a visitor / guest: Must Sign Up or Sign In */
            <div className="space-y-3 pt-2">
              <button
                onClick={() => {
                  onClose();
                  onOpenAuth('signup', targetService);
                }}
                className="w-full py-3 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                <span>Sign up for {targetInfo.name}</span>
              </button>

              <button
                onClick={() => {
                  onClose();
                  onOpenAuth('signin', targetService);
                }}
                className="w-full py-2.5 px-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4 text-blue-600" />
                <span>Already have an account? Sign In</span>
              </button>
            </div>
          ) : isEducator ? (
            /* User is logged in as Educator but not assigned to this app */
            <div className="space-y-3 pt-2">
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1">
                <span className="font-bold block">Educator Access Scope:</span>
                <p>
                  Your educator credentials are not registered as an instructor for {targetInfo.name}. Only faculty assigned to this academy may access its teaching workspace.
                </p>
              </div>

              <button
                onClick={() => {
                  onClose();
                  onOpenAuth('signin', targetService);
                }}
                className="w-full py-2.5 px-5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In with Different Educator Credentials</span>
              </button>
            </div>
          ) : (
            /* User is logged in as Learner: Can activate this app with 1 click */
            <div className="space-y-3 pt-2">
              <div className="text-xs text-slate-600">
                Signed in as <span className="font-semibold text-slate-900">{profile?.displayName || user.email}</span>. Click below to add this academy to your account:
              </div>

              <button
                onClick={handleActivate}
                disabled={activating}
                className="w-full py-3 px-5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {activating ? (
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Join this academy</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <button
                onClick={() => {
                  onClose();
                  onOpenAuth('signin', targetService);
                }}
                className="w-full py-2 px-4 rounded-xl text-slate-500 hover:text-slate-800 text-xs font-semibold text-center transition-colors cursor-pointer"
              >
                Sign in with a different account instead
              </button>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <span className="text-[11px] text-slate-400">
            Sportech Multi-Academy Identity Protocol
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer"
          >
            Stay in {currentInfo?.name || 'Current Academy'}
          </button>
        </div>

      </div>
    </div>
  );
};
