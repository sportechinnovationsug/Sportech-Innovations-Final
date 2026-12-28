import React, { useState } from 'react';
import { ChevronDown, Lock } from 'lucide-react';
import { EXERCISE_EQUIPMENT, type ExerciseEquipment } from '../../services/fitness/fitnessExercisesService';
import type { PlanItem } from '../../services/fitness/fitnessProgrammesService';
import { FitnessVideo } from './FitnessVideo';
import { NeedsText, T, useFitnessLanguage } from './FitnessLanguage';

/** What a line of a training day shows when it is opened. */
export interface PlanLineExercise {
  name: string;
  youtubeId: string | null;
  picture: string | null;
  steps: string[];
  safetyTips: string[];
  equipment: ExerciseEquipment;
  equipmentNote: string;
}

/** One exercise of a training day: how much to do, and the video, steps and safety tips when opened. */
export const FitnessPlanLine: React.FC<{ number: number; item: PlanItem; exercise?: PlanLineExercise; locked?: boolean; note?: string }> = ({ number, item, exercise, locked = false, note = '' }) => {
  const [open, setOpen] = useState(false);
  const { say } = useFitnessLanguage();
  const title = (
    <span className="min-w-0">
      <span className="block break-words text-[15px] font-semibold text-black">{number}. {exercise?.name || <T k="Deleted exercise" />}{note}</span>
      <span className="block text-[13px] text-[#5E6168]"><T k={item.kind === 'reps' ? '{sets} × {n} repetitions, rest {s} seconds' : '{sets} × {n} seconds, rest {s} seconds'} v={{ sets: item.sets, n: item.amount, s: item.pause }} /></span>
    </span>
  );
  if (locked) {
    return (
      <li className="flex min-h-[52px] items-center justify-between gap-3 rounded-[12px] border border-[#E2E2DC] bg-white px-3 py-2">
        {title}<Lock className="h-4 w-4 shrink-0 text-[#5E6168]" aria-label={say('Opens with a free account')} role="img" />
      </li>
    );
  }
  return (
    <li className="overflow-hidden rounded-[12px] border border-[#E2E2DC] bg-white">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-3 px-3 py-2 text-left focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-[#245BFF]">
        {title}<ChevronDown className={`h-5 w-5 shrink-0 text-[#245BFF] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && exercise && (
        <div className="space-y-3 border-t border-[#E2E2DC] p-3 text-[14px] text-black">
          {exercise.youtubeId ? <FitnessVideo youtubeId={exercise.youtubeId} picture={exercise.picture} name={exercise.name} /> : <p><T k="No video yet." /></p>}
          <p className="text-[#5E6168]"><NeedsText equipment={EXERCISE_EQUIPMENT[exercise.equipment]} note={exercise.equipmentNote} /></p>
          <div><p className="font-bold"><T k="Steps" /></p><ol className="list-decimal space-y-1 pl-5">{exercise.steps.map((s, i) => <li key={i}>{s}</li>)}</ol></div>
          <div className="rounded-[10px] bg-[#FFF6E0] p-3"><p className="font-bold"><T k="Safety tips" /></p><ul className="list-disc space-y-1 pl-5">{exercise.safetyTips.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
        </div>
      )}
    </li>
  );
};
