import React from 'react';
import { Check } from 'lucide-react';
import type { CourseCategory, ServiceId } from '../../types';
import { ACADEMY_IDS, academyScope, categoryAcademies } from '../../utils/categoryAcademies';

const NAMES: Record<ServiceId, string> = {
  'code-academy': 'Code Academy',
  'athlete-education': 'Athlete Academy',
  'coach-education': 'Coaches Academy',
  'referees-academy': 'Referees Academy',
};

type Scope = Required<Pick<CourseCategory, 'serviceId' | 'serviceIds'>>;

/** Choose the academies of a course category: tick one, some or all. */
export const AcademyPicker: React.FC<{ value: Partial<Scope>; onChange: (scope: Scope) => void }> = ({ value, onChange }) => {
  const chosen = categoryAcademies(value);
  const all = chosen.length === ACADEMY_IDS.length;
  const box = (on: boolean) =>
    `min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default ${
      on ? 'bg-blue-50 border-blue-600 text-blue-900' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
    }`;
  return (
    <fieldset>
      <legend className="block font-semibold text-slate-700 mb-1">Academies</legend>
      <p className="text-xs text-slate-600 mb-2">Tick every academy that shows this category.</p>
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
        <button type="button" aria-pressed={all} onClick={() => onChange(academyScope(ACADEMY_IDS))} className={`${box(all)} min-[420px]:col-span-2`}>
          All Academies
          {all && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
        </button>
        {ACADEMY_IDS.map((id) => {
          const on = chosen.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              disabled={on && chosen.length === 1}
              onClick={() => onChange(academyScope(on ? chosen.filter((x) => x !== id) : [...chosen, id]))}
              className={box(on)}
            >
              {NAMES[id]}
              {on && <Check className="w-4 h-4 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
};

/** "All Academies", or the short names: "Code, Coaches, Referees". */
export const academyLabel = (cat: Partial<Scope>): string => {
  const chosen = categoryAcademies(cat);
  if (chosen.length === ACADEMY_IDS.length) return 'All Academies';
  if (chosen.length === 1) return NAMES[chosen[0]];
  return chosen.map((id) => NAMES[id].replace(' Academy', '')).join(', ');
};
