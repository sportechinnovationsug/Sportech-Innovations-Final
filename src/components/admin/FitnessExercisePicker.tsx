import React, { useRef, useState } from 'react';
import { Check, Dumbbell, Plus, Search, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  EXERCISE_BODY_PARTS, EXERCISE_LEVELS, NO_FILTER, filterExercises, type FitnessExercise,
} from '../../services/fitness/fitnessExercisesService';
import { SESSION_LANGUAGES, type SessionLanguage } from '../../services/fitness/fitnessLanguages';
import { fieldIconLeft, fieldInput, fieldSelect, fieldWrap } from '../common/formStyles';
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
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Pick exercises" className="flex h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[20px] bg-white text-black sm:h-[80dvh] sm:rounded-[20px]">
        <div className="flex items-center justify-between gap-3 border-b border-[#E2E2DC] p-4">
          <div className="min-w-0"><h3 className="text-[17px] font-bold text-black">Pick exercises</h3><p className="truncate text-[13px] text-[#5E6168]">{title}</p></div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-[#F7F7F2]"><X className="h-5 w-5" aria-hidden="true" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2 p-4 pb-2">
          <div className={`${fieldWrap} col-span-2`}><Search className={fieldIconLeft} aria-hidden="true" /><input type="search" aria-label="Search the library" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} className={fieldInput({ iconLeft: true })} /></div>
          <select aria-label="Body part" value={bodyPart} onChange={(e) => setBodyPart(e.target.value)} className={fieldSelect()}><option value="">All parts</option>{Object.entries(EXERCISE_BODY_PARTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select aria-label="Language" value={spoken} onChange={(e) => setSpoken(e.target.value)} className={fieldSelect()}><option value="">All languages</option>{Object.entries(SESSION_LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4 pt-2">
          {list.length === 0 && <li className="py-8 text-center text-[14px] text-[#5E6168]">{exercises.length ? 'No exercise fits this search.' : 'Your library is empty. Add exercises first, under Exercises.'}</li>}
          {list.map((e) => {
            const on = picked.includes(e.id);
            const picture = exercisePicture(e.picture, e.youtubeId);
            return (
              <li key={e.id}>
                <button type="button" aria-pressed={on} disabled={!on && full} onClick={() => setPicked((now) => (now.includes(e.id) ? now.filter((x) => x !== e.id) : [...now, e.id].slice(0, room)))} className={`flex w-full cursor-pointer items-center gap-3 rounded-[14px] border p-2 text-left disabled:cursor-not-allowed disabled:opacity-50 ${on ? 'border-[#245BFF] bg-[#EEF2FF]' : 'border-[#E2E2DC] hover:bg-[#F7F7F2]'}`}>
                  <span className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#EEF2FF] text-[#245BFF]">{picture ? <img src={picture} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <Dumbbell className="h-5 w-5" aria-hidden="true" />}</span>
                  <span className="min-w-0 flex-1"><span className="block break-words text-[15px] font-semibold">{e.name}</span><span className="block text-[13px] text-[#5E6168]">{EXERCISE_LEVELS[e.level]} · {EXERCISE_BODY_PARTS[e.bodyPart]} · {SESSION_LANGUAGES[e.language]}{e.isShown ? '' : ' · Hidden'}</span></span>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${on ? 'bg-[#245BFF] text-white' : 'border border-[#C9CAC4] text-[#245BFF]'}`}>{on ? <Check className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="border-t border-[#E2E2DC] p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {full && <p role="status" className="mb-2 text-[13px] text-[#6B4500]">This day is full (20 exercises).</p>}
          <button type="button" disabled={!picked.length} onClick={() => onAdd(picked)} className="btn-primary min-h-[46px] w-full text-[14px] disabled:opacity-50">{picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'exercise' : 'exercises'}` : 'Pick an exercise'}</button>
        </div>
      </div>
    </div>
  );
};
