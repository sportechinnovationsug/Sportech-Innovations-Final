import React from 'react';

/** "All · 5", "Diploma · 2"…: shows the courses of one category for one level. */
export const LevelButtons: React.FC<{
  category: string;
  total: number;
  tabs: { name: string; count: number }[];
  /** The chosen name, or '' for all. */
  value: string;
  onChange: (name: string) => void;
  admin?: boolean;
}> = ({ category, total, tabs, value, onChange, admin }) => {
  if (tabs.length === 0) return null;
  const look = (on: boolean) =>
    admin
      ? `px-2.5 py-1 rounded-lg text-[11px] border ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'}`
      : `min-h-[40px] px-3.5 rounded-full text-[13px] border ${on ? 'bg-[#245BFF] text-white border-[#245BFF]' : 'bg-white text-black border-[#C9CAC2] hover:border-black'}`;
  return (
    <div role="group" aria-label={`Levels in ${category}`} className="flex flex-wrap gap-2">
      {[{ name: '', count: total }, ...tabs].map((t) => (
        <button key={t.name || 'all'} type="button" aria-pressed={value === t.name} onClick={() => onChange(t.name)} className={`${look(value === t.name)} font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]`}>
          {t.name || 'All'} · {t.count}
        </button>
      ))}
    </div>
  );
};
