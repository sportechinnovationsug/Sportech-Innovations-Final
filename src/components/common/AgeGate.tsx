import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { confirmMyAge, isMyAgeConfirmed } from '../../services/ageService';
import { isAdult } from '../../utils/age';
import { deleteUser } from '../../backend/compat/auth';
import { AGE_CONFIRMED_EVENT } from './ParentConsentHost';
import { BirthDateCheck } from './BirthDateCheck';
import { BirthDateField } from './BirthDateField';
import { UnderAgeNotice } from './UnderAgeNotice';

/**
 * Asks people who already had an account (or whose account was made by an administrator) for
 * their date of birth once, after signing in. New people answer in the sign-up form.
 */
export const AgeGate: React.FC = () => {
  const { user, logout } = useAuth();
  const uid = user?.emailVerified ? user.uid : null;
  const [step, setStep] = useState<'none' | 'ask' | 'check' | 'under'>('none');
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: step !== 'none' });

  useEffect(() => {
    if (!uid) {
      // Signing out keeps the explanation for someone under 18 on the screen.
      setStep((s) => (s === 'under' ? s : 'none'));
      return;
    }
    let active = true;
    isMyAgeConfirmed()
      .then((confirmed) => {
        if (active) setStep(confirmed === false ? 'ask' : 'none');
      })
      // If the answer cannot be read, people are not locked out: the database still refuses.
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [uid]);

  if (step === 'none') return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!birthDate) {
      setError('Please choose your day, month and year of birth.');
    } else if (!isAdult(birthDate)) {
      // Nothing is sent yet. A wrong tap can still be corrected.
      setError(null);
      setStep('check');
    } else {
      void send(birthDate);
    }
  };

  const send = async (date: string) => {
    setBusy(true);
    setError(null);
    try {
      if ((await confirmMyAge(date)) !== 'minor') {
        setStep('none');
        window.dispatchEvent(new Event(AGE_CONFIRMED_EVENT));
      } else {
        setStep('under');
        // Google shares a name and email before we can ask the age: a new account like that is deleted.
        const isNew = Date.now() - Date.parse(user?.metadata?.creationTime || '') < 60 * 60 * 1000;
        const viaGoogle = user?.providerData?.some((p) => p.providerId === 'google.com');
        if (user && isNew && viaGoogle) await deleteUser(user).catch(() => undefined);
        await logout();
      }
    } catch {
      setError('We could not check this right now. Please try again.');
      if (!isAdult(date)) {
        setBirthDate(null);
        setStep('ask');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-sm">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Your date of birth" className="w-full max-w-md rounded-2xl bg-white p-6 text-black shadow-2xl">
        {step === 'under' ? (
          <UnderAgeNotice onClose={() => setStep('none')} closeLabel="Continue without an account" />
        ) : step === 'check' && birthDate ? (
          <BirthDateCheck
            birthDate={birthDate}
            busy={busy}
            onConfirm={() => void send(birthDate)}
            onChangeDate={() => {
              setBirthDate(null);
              setStep('ask');
            }}
          />
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <h2 className="text-lg font-bold">One question before you continue</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Please give your date of birth. We use it to check your age and do not keep the date itself. You are asked only once.
                By continuing as an adult you accept our Terms of Service and Privacy Policy.
              </p>
            </div>
            <BirthDateField
              idPrefix="age-gate"
              onChange={setBirthDate}
              disabled={busy}
              labelClassName="mb-1.5 text-[13px] font-semibold text-black"
              selectClassName="min-h-[44px] w-full min-w-0 rounded-xl border border-slate-300 bg-white px-2 text-sm text-black"
            />
            {error && <p role="alert" className="text-[13px] text-red-700">{error}</p>}
            <button type="submit" disabled={busy} className="btn-primary min-h-[44px] w-full px-5 text-sm">
              {busy ? 'Checking…' : 'Continue'}
            </button>
            <button type="button" onClick={() => void logout()} disabled={busy} className="btn-secondary min-h-[44px] w-full px-5 text-sm">
              Sign out
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
