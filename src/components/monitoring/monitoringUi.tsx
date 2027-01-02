import React from 'react';

/** The look of the Monitoring Centre: white panels, black text, Sportech blue, and state colours that always carry a word. */
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold cursor-pointer transition-colors disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]';
export const mainButton = `${button} bg-[#245BFF] text-white hover:bg-[#1A46D6]`;
export const plainButton = `${button} border border-[#CDD2DC] bg-white text-black hover:bg-[#F1F4FF]`;
export const panel = 'rounded-2xl border border-[#E3E5EA] bg-white p-4 sm:p-6';
export const panelTitle = 'text-lg font-bold text-black';
export const field = 'block min-h-11 w-full rounded-xl border border-[#CDD2DC] bg-white px-3 py-2.5 text-base font-normal text-black placeholder-[#5E6168] focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 sm:text-sm';
export const quiet = 'text-sm text-[#4A4B50]';

/** One choice out of a few, as a row of buttons. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl border border-[#E3E5EA] bg-[#F4F5F7] p-1">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={`min-h-10 rounded-lg px-3.5 text-sm font-semibold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#245BFF] ${value === o.id ? 'bg-white text-[#1A46D6] shadow-sm' : 'text-[#4A4B50] hover:text-black'}`}>{o.label}</button>
      ))}
    </div>
  );
}

export const when = (iso: string): string => new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Kampala', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export const Problem: React.FC<{ text: string; onRetry: () => void }> = ({ text, onRetry }) => (
  <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
    <span>{text}</span>
    <button type="button" onClick={onRetry} className={plainButton}>Try again</button>
  </div>
);

export const Loading: React.FC<{ what: string }> = ({ what }) => <p role="status" className={`${panel} ${quiet}`}>Loading {what}…</p>;
