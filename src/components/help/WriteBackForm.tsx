import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { getReadableErrorMessage } from '../../firebase/errors';
import { helpCaseService, readCaseKey } from '../../services/helpCaseService';
import { fieldInput, fieldLabel, fieldLabelNote } from '../common/formStyles';

const MAX = 2000;
const card = 'rounded-[20px] border border-[#E2E2DC] bg-white p-5 sm:p-7 text-[15px] leading-relaxed text-[#3A3B40]';

/** A person answers an email of the help desk. Nothing of the earlier messages is shown: the link may have been passed on. */
export const WriteBackForm: React.FC<{ onContact: () => void }> = ({ onContact }) => {
  const [key] = useState(() => readCaseKey());
  const [number, setNumber] = useState<number | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const look = () => {
    setFailed(false);
    helpCaseService.open(key).then((found) => setNumber(found?.number ?? null)).catch(() => setFailed(true));
  };
  useEffect(look, [key]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    if (text.trim().length < 2) { setError('Please write your message first.'); return; }
    setSending(true);
    setError('');
    try {
      await helpCaseService.write(key, text.trim());
      setSent(true);
    } catch (err) {
      setError(getReadableErrorMessage(err, 'Your message was not sent. Check your internet and try again.'));
    } finally {
      setSending(false);
    }
  };

  if (sent) return (
    <div role="status" className={card}>
      <CheckCircle2 className="mb-3 h-8 w-8 text-[#10803F]" aria-hidden="true" />
      <h2 className="text-[20px] font-bold text-black">We have your message</h2>
      <p className="mt-2">It is with our earlier messages (number {number}). Our team answers by email.</p>
    </div>
  );
  if (failed) return <div role="alert" className={card}><p>This page could not be opened. Check your internet and try again.</p><button type="button" onClick={look} className="btn-secondary mt-4 min-h-[48px] px-6 text-[15px]">Try again</button></div>;
  if (number === undefined) return <p role="status" className={card}>Opening…</p>;
  if (number === null) return (
    <div className={card}>
      <h2 className="text-[20px] font-bold text-black">This link does not work any more</h2>
      <p className="mt-2">It may be too old, or a part of it is missing. You can write a new message.</p>
      <button type="button" onClick={onContact} className="btn-primary mt-4 min-h-[48px] px-6 text-[15px]">Contact us</button>
    </div>
  );
  return (
    <form noValidate onSubmit={send} className={`${card} space-y-4`}>
      <p>Your message goes to the person who answered you (number {number}).</p>
      <div>
        <label htmlFor="write-back" className={fieldLabel}>Your message <span className={fieldLabelNote}>({text.length} of {MAX})</span></label>
        <textarea id="write-back" rows={6} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} aria-invalid={Boolean(error)} aria-describedby={error ? 'write-back-error' : undefined} className={fieldInput({ invalid: Boolean(error), extra: '!h-auto min-h-[150px] py-3 leading-relaxed' })} />
        {error && <p id="write-back-error" role="alert" className="mt-1.5 text-[13px] font-semibold text-[#D21F2B]">{error}</p>}
      </div>
      <p className="text-[13px] text-[#5E6168]">Never write your password or your mobile money PIN.</p>
      <button type="submit" disabled={sending} className="btn-primary min-h-[48px] w-full px-6 text-[15px] sm:w-auto disabled:opacity-60">{sending ? 'Sending…' : 'Send message'}</button>
    </form>
  );
};
