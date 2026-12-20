import React, { useEffect, useState, useRef } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { KeyRound, X } from 'lucide-react';
import {
  PASSWORD_RECOVERY_EVENT,
  cancelPasswordRecovery,
  completePasswordRecovery,
  isPasswordRecoveryPending,
} from '../backend/compat/auth';
import { validateStrongPassword } from '../utils/authSecurity';
import { getReadableErrorMessage } from '../firebase/errors';

/**
 * "Choose a new password" screen shown when someone opens a password-reset
 * link. Firebase showed its own hosted page for this; with Supabase the link
 * returns to the app. Renders nothing on the Firebase backend.
 */
export default function PasswordRecoveryModal() {
  const [open, setOpen] = useState<boolean>(() => isPasswordRecoveryPending());
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(PASSWORD_RECOVERY_EVENT, show);
    return () => window.removeEventListener(PASSWORD_RECOVERY_EVENT, show);
  }, []);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, {
    active: open,
    onClose: () => {
      cancelPasswordRecovery();
      setOpen(false);
    },
  });
  if (!open) return null;

  const close = () => {
    cancelPasswordRecovery();
    setOpen(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const strength = validateStrongPassword(password);
    if (!strength.valid) {
      setError(strength.errors[0] || 'Please choose a stronger password.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await completePasswordRecovery(password);
      setDone(true);
    } catch (err) {
      setError(getReadableErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="password-recovery-heading"
        className="relative w-full max-w-[420px] bg-white border border-slate-200 rounded-2xl shadow-2xl text-slate-900 p-6"
      >
        <button
          type="button"
          onClick={close}
          className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
          aria-label="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-2 mb-1">
          <KeyRound className="w-5 h-5 text-[#245BFF]" />
          <h2 id="password-recovery-heading" className="text-lg font-semibold">
            Choose a new password
          </h2>
        </div>
        {done ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">Your password has been changed. You are now signed in.</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-full rounded-xl bg-[#245BFF] hover:bg-[#1d4ed8] text-white font-semibold py-2.5 text-sm cursor-pointer"
            >
              Continue
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <p className="text-sm text-slate-600">Enter a new password for your Sportech account.</p>
            <label className="block text-xs font-semibold text-slate-700">
              New password
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
                required
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Confirm new password
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
                required
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-[#245BFF] hover:bg-[#1d4ed8] disabled:opacity-60 text-white font-semibold py-2.5 text-sm cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save new password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
