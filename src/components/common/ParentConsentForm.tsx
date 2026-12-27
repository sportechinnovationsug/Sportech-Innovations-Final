import React, { useState } from 'react';
import { consentMessage, declineRequest, giveConsent, type ConsentForm } from '../../services/parentConsentService';
import { BirthDateField } from './BirthDateField';

const input = 'min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-black';
const label = 'block mb-1 text-[13px] font-semibold text-black';

interface Props {
  requestId: string;
  onDone: (outcome: 'agreed' | 'declined') => void;
}

/** What a parent reads and signs. Nothing is ticked beforehand. */
export const ParentConsentForm: React.FC<Props> = ({ requestId, onDone }) => {
  const [form, setForm] = useState<ConsentForm>({
    parentName: '', parentPhone: '', relationship: '', childName: '', childBirthDate: '', childEmail: '', allowChat: false, agreed: false,
  });
  const [isGuardian, setIsGuardian] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (part: Partial<ConsentForm>) => setForm((f) => ({ ...f, ...part }));

  const problem = (): string | null => {
    if (form.parentName.trim().length < 3) return 'Please give your full name.';
    if (!/^\+?[0-9][0-9 ]{8,18}$/.test(form.parentPhone.trim())) return 'Please check your phone number, for example +256 700 000 000.';
    if (!form.relationship) return 'Please choose if you are the parent or the guardian.';
    if (form.childName.trim().length < 2) return 'Please give the full name of the child.';
    if (!form.childBirthDate) return 'Please choose the date of birth of the child.';
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(form.childEmail.trim())) return 'Please check the email address for the child.';
    if (!isGuardian || !form.agreed) return 'Please read and tick the first two boxes if you agree.';
    return null;
  };
  const act = async (work: () => Promise<void>, outcome: 'agreed' | 'declined') => {
    setBusy(true);
    setError(null);
    try {
      await work();
      onDone(outcome);
    } catch (err) {
      setError(consentMessage(err, 'This did not work. Please try again.'));
      setBusy(false);
    }
  };
  const agree = (e: React.FormEvent) => {
    e.preventDefault();
    const p = problem();
    if (p) setError(p);
    else void act(() => giveConsent(requestId, { ...form, parentPhone: form.parentPhone.trim(), childEmail: form.childEmail.trim() }), 'agreed');
  };

  return (
    <form onSubmit={agree} noValidate className="space-y-4 text-sm leading-relaxed text-slate-700">
      <div>
        <h2 className="text-xl font-bold text-black">Permission for a child</h2>
        <p className="mt-1">A young person asked for a Sportech account and named you as their parent or guardian. Please read this first.</p>
      </div>
      <div className="space-y-2 rounded-xl border border-[#E6E6E0] bg-[#F5F5F0] p-4 text-[13px]">
        <p><strong className="text-black">What we keep:</strong> the child&rsquo;s name, date of birth and email, their courses, work and results, and messages if you allow them. Of you: name, phone, email and this permission.</p>
        <p><strong className="text-black">Why:</strong> to run the account, teach the courses and keep children safe. We do not sell it or use it for advertising.</p>
        <p><strong className="text-black">Who sees it:</strong> Sportech administrators and the educators of the child&rsquo;s courses. The details are stored with Supabase in western Europe; Cloudflare runs the website and Google carries our emails.</p>
        <p><strong className="text-black">What a child cannot do:</strong> order from the Shop or pay online. You do that with your own account.</p>
        <p><strong className="text-black">Your rights:</strong> you decide freely. Without permission there is simply no account. You can see the details and withdraw at any time in your Account settings, under My children, or by writing to sportechinnovationsug@gmail.com, also to correct something. The account then closes at once and everything is deleted after 30 days. We ask you again every year, until the child is 18.</p>
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-base font-bold text-black">About you</legend>
        <div><label htmlFor="pc-name" className={label}>Your full name</label><input id="pc-name" autoComplete="name" maxLength={80} value={form.parentName} onChange={(e) => set({ parentName: e.target.value })} className={input} /></div>
        <div><label htmlFor="pc-phone" className={label}>Your phone number (we will call you)</label><input id="pc-phone" type="tel" autoComplete="tel" maxLength={20} placeholder="+256 700 000 000" value={form.parentPhone} onChange={(e) => set({ parentPhone: e.target.value })} className={input} /></div>
        <div>
          <label htmlFor="pc-rel" className={label}>You are the child&rsquo;s</label>
          <select id="pc-rel" value={form.relationship} onChange={(e) => set({ relationship: e.target.value as ConsentForm['relationship'] })} className={input}>
            <option value="">Please choose</option><option value="parent">Parent</option><option value="guardian">Legal guardian</option>
          </select>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-base font-bold text-black">About the child</legend>
        <div><label htmlFor="pc-child" className={label}>Full name</label><input id="pc-child" autoComplete="off" maxLength={80} value={form.childName} onChange={(e) => set({ childName: e.target.value })} className={input} /></div>
        <BirthDateField idPrefix="pc-birth" onChange={(d) => set({ childBirthDate: d || '' })} labelClassName={label} selectClassName={`${input} !px-2 min-w-0`} />
        <div>
          <label htmlFor="pc-child-email" className={label}>Email address for the child</label>
          <input id="pc-child-email" type="email" autoComplete="off" maxLength={120} value={form.childEmail} onChange={(e) => set({ childEmail: e.target.value })} className={input} />
          <p className="mt-1 text-[12px] text-slate-500">The child signs in with it. It must be different from yours; it can be one that you look after.</p>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 text-base font-bold text-black">Your permission</legend>
        {([
          [isGuardian, setIsGuardian, 'I am 18 or over, and I am the parent or legal guardian of this child.'],
          [form.agreed, (v: boolean) => set({ agreed: v }), 'I have read the text above and agree that Sportech keeps and uses these details for the child’s account.'],
          [form.allowChat, (v: boolean) => set({ allowChat: v }), 'Optional: the child may write messages in Podcast chats and live classes. Other people can read them.'],
        ] as Array<[boolean, (v: boolean) => void, string]>).map(([checked, change, text]) => (
          <label key={text} className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" checked={checked} onChange={(e) => change(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0" />
            <span>{text}</span>
          </label>
        ))}
      </fieldset>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary min-h-[46px] w-full px-5 text-sm">{busy ? 'Please wait…' : 'I agree'}</button>
      <button type="button" disabled={busy} onClick={() => void act(() => declineRequest(requestId), 'declined')} className="btn-secondary min-h-[46px] w-full px-5 text-sm">
        No, delete this request
      </button>
    </form>
  );
};
