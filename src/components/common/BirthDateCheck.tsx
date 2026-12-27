import React from 'react';

interface BirthDateCheckProps {
  /** YYYY-MM-DD */
  birthDate: string;
  busy?: boolean;
  onConfirm: () => void;
  onChangeDate: () => void;
}

/** Before anyone is told that they are under 18: a wrong tap in the date lists can be corrected. */
export const BirthDateCheck: React.FC<BirthDateCheckProps> = ({ birthDate, busy, onConfirm, onChangeDate }) => {
  const date = new Date(`${birthDate}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (
    <div role="alertdialog" aria-label="Check your date of birth" className="space-y-3 text-sm leading-relaxed text-slate-700">
      <h3 className="text-lg font-bold text-black">Is this date right?</h3>
      <p>
        You chose <strong className="font-semibold text-black">{date}</strong> as your date of birth.
      </p>
      <button type="button" onClick={onChangeDate} disabled={busy} className="btn-primary min-h-[44px] w-full px-5 text-sm">
        No, change the date
      </button>
      <button type="button" onClick={onConfirm} disabled={busy} className="btn-secondary min-h-[44px] w-full px-5 text-sm">
        {busy ? 'Checking…' : 'Yes, this is my date of birth'}
      </button>
    </div>
  );
};
