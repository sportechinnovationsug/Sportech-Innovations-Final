import React from 'react';
import { Plus } from 'lucide-react';
import type { CourseSubcategory } from '../../types';
import { missingLevels, withLevels } from '../../utils/educationLevels';

/** One press adds an education level that this category does not have yet. */
export const StandardLevelsPicker: React.FC<{ value: CourseSubcategory[]; onChange: (subs: CourseSubcategory[]) => void }> = ({ value, onChange }) => {
  const missing = missingLevels(value);
  if (missing.length === 0) return null;
  const chip = 'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer';
  return (
    <div role="group" aria-label="Education levels to add" className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
      <span className="block text-[11px] font-semibold text-slate-600">Education levels: press to add</span>
      <div className="flex flex-wrap gap-1.5">
        {missing.length > 1 && <button type="button" onClick={() => onChange(withLevels(value, missing.map((l) => l.id)))} className={`${chip} bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700`}>Add all {missing.length}</button>}
        {missing.map((l) => <button key={l.id} type="button" onClick={() => onChange(withLevels(value, [l.id]))} className={`${chip} bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100`}><Plus className="w-3 h-3" aria-hidden="true" />{l.name}</button>)}
      </div>
    </div>
  );
};
