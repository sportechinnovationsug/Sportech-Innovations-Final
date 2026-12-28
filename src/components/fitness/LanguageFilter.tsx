import React from 'react';
import { Languages } from 'lucide-react';
import { SESSION_LANGUAGES, type SessionLanguage } from '../../services/fitness/fitnessLanguages';

/** Above a list: show all sessions, or only those made in one language. '' = all. */
export const LanguageFilter: React.FC<{ value: string; onChange: (language: SessionLanguage | '') => void }> = ({ value, onChange }) => (
  <div className="flex items-center gap-2.5">
    <Languages className="hidden h-5 w-5 shrink-0 text-[#245BFF] sm:block" aria-hidden="true" />
    <div role="group" aria-label="Language of the session" className="flex min-w-0 flex-1 gap-0.5 rounded-full border border-[#C9CAC4] bg-white p-1 sm:flex-none sm:gap-1">
      {([['', 'All'], ...Object.entries(SESSION_LANGUAGES)] as Array<[SessionLanguage | '', string]>).map(([l, name]) => (
        <button key={l || 'all'} type="button" aria-pressed={value === l} onClick={() => onChange(l)} className={`min-h-[44px] flex-auto cursor-pointer rounded-full px-2.5 text-[14px] font-semibold focus-visible:outline-3 focus-visible:outline-[#245BFF] sm:px-6 ${value === l ? 'bg-black text-white' : 'text-black hover:bg-[#EEF2FF]'}`}>{name}</button>
      ))}
    </div>
  </div>
);
