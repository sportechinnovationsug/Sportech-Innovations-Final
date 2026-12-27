import React, { useState } from 'react';
import { askParent } from '../../services/parentConsentService';

interface UnderAgeNoticeProps {
  onClose: () => void;
  closeLabel: string;
  /** Sign-up form only: go on after Sportech approved the parent's permission. */
  onAlreadyApproved?: () => void;
}

/** For someone under 18 (tasks 10.5a and b): only a parent's email address is asked, nothing about the child. */
export const UnderAgeNotice: React.FC<UnderAgeNoticeProps> = ({ onClose, closeLabel, onAlreadyApproved }) => {
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [state, setState] = useState<'form' | 'busy' | 'sent'>('form');
  const [error, setError] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email.trim())) {
      setError('Please check the email address.');
      return;
    }
    setError(null);
    setState('busy');
    try {
      await askParent(email.trim(), website);
      setState('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again later.');
      setState('form');
    }
  };

  if (state === 'sent') {
    return (
      <div role="status" className="space-y-3 text-sm leading-relaxed text-slate-700">
        <h3 className="text-lg font-bold text-black">Your parent or guardian comes next</h3>
        <p>We are sending them an email. Please tell them about it, and ask them to look in the Spam folder too.</p>
        <p>After they agree, Sportech phones them. Then you can create your account.</p>
        <button type="button" onClick={onClose} className="btn-primary min-h-[44px] w-full px-5 text-sm">
          {closeLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-700">
      <h3 className="text-lg font-bold text-black">You need a parent&rsquo;s permission</h3>
      <p>
        You are under 18, so a parent or guardian must agree before you can have an account. Please give us{' '}
        <strong className="font-semibold text-black">their</strong> email address, not your own.
      </p>
      <form onSubmit={send} noValidate className="space-y-2.5">
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="parent-website">Website</label>
          <input id="parent-website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>
        <label htmlFor="parent-email" className="block text-[13px] font-semibold text-black">
          Email of your parent or guardian
        </label>
        <input
          id="parent-email"
          type="email"
          autoComplete="off"
          maxLength={120}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-black"
        />
        {error && <p role="alert" className="text-[13px] text-red-700">{error}</p>}
        <button type="submit" disabled={state === 'busy'} className="btn-primary min-h-[44px] w-full px-5 text-sm">
          {state === 'busy' ? 'Sending…' : 'Ask my parent or guardian'}
        </button>
      </form>
      {onAlreadyApproved && (
        <button type="button" onClick={onAlreadyApproved} className="btn-secondary min-h-[44px] w-full px-5 text-sm">
          My parent has already been approved
        </button>
      )}
      <button type="button" onClick={onClose} className="min-h-[44px] w-full px-5 text-sm font-semibold text-slate-700 underline underline-offset-4">
        {closeLabel}
      </button>
      <p className="text-[12px] text-slate-500">
        We did not save your date of birth or anything else about you. We keep your parent&rsquo;s address for 7 days, unless they agree.
      </p>
    </div>
  );
};
