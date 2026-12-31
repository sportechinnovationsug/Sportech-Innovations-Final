import React, { useRef, useState } from 'react';
import { Check, Dumbbell, Plus, Search, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  EXERCISE_BODY_PARTS, EXERCISE_LEVELS, NO_FILTER, filterExercises, type FitnessExercise,
} from '../../services/fitness/fitnessExercisesService';
import { SESSION_LANGUAGES, type SessionLanguage } from '../../services/fitness/fitnessLanguages';
import { adminPrimary, fieldInput, fieldSelect } from './fitnessAdminUi';
import { exercisePicture } from '../fitness/FitnessVideo';

/** Pick one or more exercises from the library for a training day. */
export const FitnessExercisePicker: React.FC<{ title: string; exercises: FitnessExercise[]; language: SessionLanguage; room: number; onAdd: (ids: string[]) => void; onClose: () => void }> = ({ title, exercises, language, room, onAdd, onClose }) => {
  const [search, setSearch] = useState('');
  const [bodyPart, setBodyPart] = useState('');
  // Starts with the language of the programme, when the library has exercises in it.
  const [spoken, setSpoken] = useState<string>(() => (exercises.some((e) => e.language === language) ? language : ''));
  const [picked, setPicked] = useState<string[]>([]);
  const dialog = useRef<HTMLDivElement>(null);
  useDialogA11y(dialog, { active: true, onClose });
  const list = filterExercises(exercises, { ...NO_FILTER, search, bodyPart, language: spoken });
  const full = picked.length >= room;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Pick exercises" className="flex h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white text-slate-900 sm:h-[80dvh] sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div className="min-w-0"><h3 className="text-sm font-bold text-slate-900">Pick exercises</h3><p className="min-w-0 wrap-break-word text-xs text-slate-500">{title}</p></div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-slate-50"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2 p-4 pb-2">
          <div className="relative col-span-2"><Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" /><input type="search" aria-label="Search the library" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} className={fieldInput({ iconLeft: true })} /></div>
          <select aria-label="Body part" value={bodyPart} onChange={(e) => setBodyPart(e.target.value)} className={fieldSelect()}><option value="">All parts</option>{Object.entries(EXERCISE_BODY_PARTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select aria-label="Language" value={spoken} onChange={(e) => setSpoken(e.target.value)} className={fieldSelect()}><option value="">All languages</option>{Object.entries(SESSION_LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4 pt-2">
          {list.length === 0 && <li className="py-8 text-center text-xs text-slate-500">{exercises.length ? 'No exercise fits this search.' : 'Your library is empty. Add exercises first, under Exercises.'}</li>}
          {list.map((e) => {
            const on = picked.includes(e.id);
            const picture = exercisePicture(e.picture, e.youtubeId);
            return (
              <li key={e.id}>
                <button type="button" aria-pressed={on} disabled={!on && full} onClick={() => setPicked((now) => (now.includes(e.id) ? now.filter((x) => x !== e.id) : [...now, e.id].slice(0, room)))} className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border p-2 text-left disabled:cursor-not-allowed disabled:opacity-50 ${on ? 'border-blue-400 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                  <span className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-blue-50 text-blue-600">{picture ? <img src={picture} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <Dumbbell className="h-5 w-5" aria-hidden="true" />}</span>
                  <span className="min-w-0 flex-1"><span className="block break-words text-xs font-semibold">{e.name}</span><span className="block text-xs text-slate-500">{EXERCISE_LEVELS[e.level]} · {EXERCISE_BODY_PARTS[e.bodyPart]} · {SESSION_LANGUAGES[e.language]}{e.isShown ? '' : ' · Hidden'}</span></span>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${on ? 'bg-blue-600 text-white' : 'border border-slate-300 text-blue-600'}`}>{on ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="border-t border-slate-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {full && <p role="status" className="mb-2 text-xs text-amber-900">This day is full (20 exercises).</p>}
          <button type="button" disabled={!picked.length} onClick={() => onAdd(picked)} className={`${adminPrimary} w-full !py-2.5`}>{picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'exercise' : 'exercises'}` : 'Pick an exercise'}</button>
        </div>
      </div>
    </div>
  );
};
