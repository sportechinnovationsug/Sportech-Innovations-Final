import React, { useState } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import type { Course, CourseCategory, CoursePlacement, CourseSubcategory } from '../../types';
import { isInformal, toggleSubcategory } from '../../utils/educationLevels';

export const MOST_CATEGORIES = 8;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const field = 'w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-medium';
const small = 'text-[11px] hover:underline font-semibold cursor-pointer';

interface Props {
  value: CoursePlacement[];
  /** The categories of the chosen academy. */
  categories: CourseCategory[];
  level: Course['level'];
  onChange: (value: CoursePlacement[]) => void;
  onLevel: (level: Course['level']) => void;
  /** Opens the managing window for a category, or for a new one. */
  onManage: (category: CourseCategory | null) => void;
  /** Saves a new subcategory in the category; gives it back, or null when it was not saved. */
  onAddSubcategory: (category: CourseCategory, name: string) => Promise<CourseSubcategory | null>;
}

/** The categories of a course, and in each of them its subcategories. */
export const CoursePlacementFields: React.FC<Props> = ({ value, categories, level, onChange, onLevel, onManage, onAddSubcategory }) => {
  const rows = value.length > 0 ? value : [{ category: '', subcategories: [] }];
  const [open, setOpen] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const setRow = (i: number, row: CoursePlacement) => onChange(rows.map((r, k) => (k === i ? row : r)));

  const add = async (i: number, cat: CourseCategory) => {
    const name = draft.trim();
    if (!name || saving) return;
    const known = (cat.subcategories || []).find((s) => same(s.name, name));
    setSaving(true);
    const sub = known || (await onAddSubcategory(cat, name));
    setSaving(false);
    if (!sub) return;
    setDraft('');
    if (!rows[i].subcategories.some((s) => same(s.name, sub.name))) setRow(i, { ...rows[i], subcategories: toggleSubcategory(rows[i].subcategories, sub) });
  };

  return (
    <div className="space-y-3">
      {rows.map((row, i) => {
        const cat = categories.find((c) => same(c.name, row.category));
        const free = categories.filter((c) => !rows.some((r, k) => k !== i && same(r.category, c.name)));
        const own = cat?.subcategories || [];
        // A subcategory that is no longer in the category stays visible until it is taken off.
        const choices = [...own, ...row.subcategories.filter((s) => !own.some((o) => same(o.name, s.name)))];
        const isOpen = open === i;
        return (
          <section key={i} aria-label={`Category ${i + 1}`} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label htmlFor={`course-category-${i}`} className="block font-semibold text-slate-700">{i === 0 ? 'Main category *' : `Category ${i + 1} *`}</label>
                <span className="flex items-center gap-2.5">
                  {cat && <button type="button" onClick={() => onManage(cat)} aria-label={`Manage ${cat.name}`} className={`${small} text-slate-600`}>Manage</button>}
                  <button type="button" onClick={() => onManage(null)} aria-label="Add a new category" className={`${small} text-blue-600`}>+ New</button>
                  {rows.length > 1 && <button type="button" onClick={() => { setOpen(null); onChange(rows.filter((_, k) => k !== i)); }} aria-label={`Take off ${row.category || `category ${i + 1}`}`} className={`${small} text-red-700`}>Take off</button>}
                </span>
              </div>
              <select id={`course-category-${i}`} value={cat?.name ?? row.category} onChange={(e) => { setDraft(''); setOpen(null); setRow(i, { category: e.target.value, subcategories: [] }); }} className={field}>
                <option value="">Choose a category</option>
                {free.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                {row.category && !cat && <option value={row.category}>{row.category}</option>}
              </select>
            </div>

            {row.category && (
              <div className="space-y-2">
                <span id={`course-sub-label-${i}`} className="block font-semibold text-slate-700">Subcategories: who is it for? *</span>
                <button type="button" id={`course-sub-${i}`} aria-expanded={isOpen} aria-controls={`course-sub-list-${i}`} aria-labelledby={`course-sub-label-${i} course-sub-${i}`} onClick={() => { setDraft(''); setOpen(isOpen ? null : i); }} className={`${field} flex items-center justify-between gap-2 text-left cursor-pointer`}>
                  <span>{row.subcategories.length === 0 ? 'Choose one or more' : `${row.subcategories.length} chosen`}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {isOpen && (
                  <div id={`course-sub-list-${i}`} role="group" aria-labelledby={`course-sub-label-${i}`} className="rounded-xl bg-white border border-slate-300 divide-y divide-slate-100 overflow-hidden">
                    <div className="max-h-72 overflow-y-auto">
                      {choices.map((s) => (
                        <label key={s.id || s.name} className="flex items-center gap-2.5 px-3 py-2.5 cursor-pointer hover:bg-blue-50 font-medium text-slate-800">
                          <input type="checkbox" checked={row.subcategories.some((x) => same(x.name, s.name))} onChange={() => setRow(i, { ...row, subcategories: toggleSubcategory(row.subcategories, s) })} className="w-4 h-4 shrink-0 accent-blue-600" />
                          {s.name}
                        </label>
                      ))}
                      {choices.length === 0 && <p className="px-3 py-3 text-slate-500">No subcategories yet. Add one here.</p>}
                    </div>
                    {cat && (
                      <div className="flex items-center gap-1.5 p-2 bg-slate-50">
                        <input type="text" aria-label={`New subcategory in ${cat.name}`} placeholder="New subcategory" maxLength={120} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void add(i, cat); } }} className="flex-1 min-w-0 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-blue-600" />
                        <button type="button" disabled={!draft.trim() || saving} onClick={() => void add(i, cat)} className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] disabled:opacity-50 cursor-pointer shrink-0">{saving ? 'Adding…' : 'Add'}</button>
                        <button type="button" onClick={() => setOpen(null)} className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-[11px] cursor-pointer shrink-0">Done</button>
                      </div>
                    )}
                  </div>
                )}
                {row.subcategories.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5">
                    {row.subcategories.map((s) => (
                      <li key={s.id || s.name} className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[11px] font-semibold">
                        {s.name}
                        <button type="button" onClick={() => setRow(i, { ...row, subcategories: toggleSubcategory(row.subcategories, s) })} aria-label={`Take off ${s.name}`} className="p-1 rounded hover:bg-indigo-100 cursor-pointer"><X className="w-3 h-3" aria-hidden="true" /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        );
      })}

      {rows.length < Math.min(MOST_CATEGORIES, Math.max(1, categories.length)) && (
        <button type="button" onClick={() => { setOpen(null); onChange([...rows, { category: '', subcategories: [] }]); }} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-semibold cursor-pointer">
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />Add another category
        </button>
      )}

      {isInformal({ placements: rows }) && (
        <div>
          <label htmlFor="course-informal-level" className="block font-semibold text-slate-700 mb-1">Level of this informal course *</label>
          <select id="course-informal-level" value={level === 'All Levels' ? 'Beginner' : level} onChange={(e) => onLevel(e.target.value as Course['level'])} className={field}>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
        </div>
      )}
    </div>
  );
};
