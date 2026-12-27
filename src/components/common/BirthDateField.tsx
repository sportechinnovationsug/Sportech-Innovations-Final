import React, { useState } from 'react';
import { toBirthDate } from '../../utils/age';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

interface BirthDateFieldProps {
  /** YYYY-MM-DD, or null while the date is not complete or not possible. */
  onChange: (birthDate: string | null) => void;
  idPrefix: string;
  selectClassName: string;
  labelClassName?: string;
  disabled?: boolean;
}

/** Day, month and year lists: easier on a phone than a calendar that starts today. */
export const BirthDateField: React.FC<BirthDateFieldProps> = ({ onChange, idPrefix, selectClassName, labelClassName, disabled }) => {
  const [value, setValue] = useState({ day: '', month: '', year: '' });
  const thisYear = new Date().getFullYear();
  const complete = Boolean(value.day && value.month && value.year);
  const impossible = complete && !toBirthDate(value.day, value.month, value.year);
  const change = (part: Partial<typeof value>) => {
    const next = { ...value, ...part };
    setValue(next);
    onChange(toBirthDate(next.day, next.month, next.year));
  };
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className={labelClassName}>Date of birth</legend>
      <div className="grid grid-cols-[1fr_1.7fr_1.2fr] gap-2">
        <select id={`${idPrefix}-day`} aria-label="Day of birth" autoComplete="bday-day" value={value.day} onChange={(e) => change({ day: e.target.value })} className={selectClassName}>
          <option value="">Day</option>
          {DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select id={`${idPrefix}-month`} aria-label="Month of birth" autoComplete="bday-month" value={value.month} onChange={(e) => change({ month: e.target.value })} className={selectClassName}>
          <option value="">Month</option>
          {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
        </select>
        <select id={`${idPrefix}-year`} aria-label="Year of birth" autoComplete="bday-year" value={value.year} onChange={(e) => change({ year: e.target.value })} className={selectClassName}>
          <option value="">Year</option>
          {Array.from({ length: 101 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      {impossible && <p role="alert" className="mt-1 text-[12px] text-red-700">Please check this date.</p>}
    </fieldset>
  );
};
