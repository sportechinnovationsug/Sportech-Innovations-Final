import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Dumbbell, Eye, EyeOff, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  EXERCISE_BODY_PARTS, EXERCISE_EQUIPMENT, EXERCISE_LEVELS, NO_FILTER, exerciseProblem, filterExercises,
  fitnessExercisesService, toInput, type ExerciseFilter, type FitnessExercise,
} from '../../services/fitness/fitnessExercisesService';
import { SESSION_LANGUAGES } from '../../services/fitness/fitnessLanguages';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { fieldIconLeft, fieldInput, fieldSelect, fieldWrap } from '../common/formStyles';
import { exercisePicture } from '../fitness/FitnessVideo';
import { FitnessExerciseForm } from './FitnessExerciseForm';

const box = 'rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6';
const act = 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border px-3 text-[13px] font-semibold disabled:opacity-50';

/** Sportech Fitness, piece F4: all exercises, with add, change, show or hide, and delete. */
export const FitnessExercisesSection: React.FC = () => {
  const [all, setAll] = useState<FitnessExercise[] | null>(null);
  const [failed, setFailed] = useState('');
  const [filter, setFilter] = useState<ExerciseFilter>(NO_FILTER);
  const [open, setOpen] = useState<FitnessExercise | 'new' | null>(null);
  const [ask, setAsk] = useState<FitnessExercise | null>(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  // The form replaces the list: bring its top into view when it opens or closes.
  const top = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else top.current?.scrollIntoView({ block: 'start' });
  }, [open]);

  const load = useCallback(async () => {
    setFailed('');
    try {
      setAll(await fitnessExercisesService.list());
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'The exercises could not be loaded.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (id: string, job: () => Promise<void>, done: string) => {
    setBusy(id);
    setNote(null);
    try {
      await job();
      await load();
      setNote({ ok: true, text: done });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'This did not work. Please try again.' });
    } finally {
      setBusy('');
    }
  };

  if (open) {
    return (
      <div ref={top} className="scroll-mt-24">
        <FitnessExerciseForm
          exercise={open === 'new' ? null : open}
          onClose={(saved) => {
            setOpen(null);
            setNote(saved ? { ok: true, text: 'The exercise is saved.' } : null);
            if (saved) void load();
          }}
        />
      </div>
    );
  }
  if (failed && !all) {
    return <section role="alert" className={`${box} text-center`}><p className="text-[14px]">{failed}</p><button type="button" onClick={() => void load()} className="btn-primary mt-4 min-h-[44px] px-5 text-[14px]">Try again</button></section>;
  }
  if (!all) return <section role="status" className={`${box} text-[14px] text-[#5E6168]`}>Loading exercises…</section>;

  const shown = filterExercises(all, filter);
  const pick = (key: keyof ExerciseFilter, label: string, options: Record<string, string>) => (
    <select aria-label={label} value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })} className={fieldSelect()}>
      <option value="">{label}: all</option>
      {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
  const toggle = (e: FitnessExercise) => {
    const problem = e.isShown ? '' : exerciseProblem({ ...toInput(e), isShown: true });
    if (problem) return setNote({ ok: false, text: `${e.name}: ${problem.replace(' You can also save it as hidden.', '')}` });
    void run(e.id, () => fitnessExercisesService.setShown(e.id, !e.isShown), e.isShown ? `“${e.name}” is hidden.` : `“${e.name}” is ready to be shown.`);
  };

  return (
    <div ref={top} className="scroll-mt-24 space-y-5">
      <section className={`${box} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[17px] font-bold text-black">Exercises ({all.length})</h3>
            <p className="mt-1 text-[14px] text-[#5E6168]">{all.filter((e) => e.isShown).length} shown, {all.filter((e) => !e.isShown).length} hidden</p>
          </div>
          <button type="button" onClick={() => setOpen('new')} className="btn-primary min-h-[46px] gap-2 px-5 text-[14px]"><Plus className="h-4 w-4" aria-hidden="true" />Add an exercise</button>
        </div>
        {all.length > 0 && (
          <div className="space-y-2.5">
            <div className={fieldWrap}>
              <Search className={fieldIconLeft} aria-hidden="true" />
              <input type="search" aria-label="Search exercises" placeholder="Search by name" value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value })} className={fieldInput({ iconLeft: true })} />
            </div>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
              {pick('level', 'Level', EXERCISE_LEVELS)}
              {pick('bodyPart', 'Body part', EXERCISE_BODY_PARTS)}
              {pick('equipment', 'Equipment', EXERCISE_EQUIPMENT)}
              {pick('language', 'Language', SESSION_LANGUAGES)}
              {pick('shown', 'Status', { shown: 'Shown', hidden: 'Hidden' })}
            </div>
          </div>
        )}
      </section>

      {note && (
        <p role={note.ok ? 'status' : 'alert'} className={`flex items-start gap-2 rounded-[12px] p-3 text-[14px] font-medium ${note.ok ? 'bg-[#E7F3EC] text-[#0B5A2C]' : 'bg-[#FBE9EA] text-[#A5131D]'}`}>
          {note.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}{note.text}
        </p>
      )}

      {all.length === 0 ? (
        <section className={`${box} text-center`}>
          <Dumbbell className="mx-auto h-8 w-8 text-[#245BFF]" aria-hidden="true" />
          <h4 className="mt-3 text-[16px] font-bold text-black">No exercises yet</h4>
          <p className="mt-1 text-[14px] text-[#5E6168]">Add the first one. You need a name and, when you have it, a YouTube video link.</p>
        </section>
      ) : shown.length === 0 ? (
        <section className={`${box} text-center`}>
          <p className="text-[14px]">No exercise fits this search.</p>
          <button type="button" onClick={() => setFilter(NO_FILTER)} className={`${act} mt-3 border-[#245BFF] text-[#245BFF] hover:bg-[#EEF2FF]`}>Show all exercises</button>
        </section>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((e) => {
            const picture = exercisePicture(e.picture, e.youtubeId);
            return (
              <li key={e.id} className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E2DC] bg-white">
                <div className="relative aspect-video bg-[#EEF2FF]">
                  {picture ? <img src={picture} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center gap-2 text-[14px] text-[#5E6168]"><Dumbbell className="h-5 w-5" aria-hidden="true" />No video yet</span>}
                  <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[12px] font-bold ${e.isShown ? 'bg-[#0B7A3B] text-white' : 'bg-black text-white'}`}>{e.isShown ? 'Shown' : 'Hidden'}</span>
                </div>
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex-1">
                    <h4 className="break-words text-[16px] font-bold text-black">{e.name}</h4>
                    <p className="mt-1 text-[13px] text-[#5E6168]">{EXERCISE_LEVELS[e.level]} · {EXERCISE_BODY_PARTS[e.bodyPart]} · {EXERCISE_EQUIPMENT[e.equipment]} · {SESSION_LANGUAGES[e.language]}</p>
                  </div>
                  <div className="grid grid-cols-[1fr_1fr_44px] gap-2">
                    <button type="button" onClick={() => { setNote(null); setOpen(e); }} aria-label={`Change ${e.name}`} className={`${act} border-[#245BFF] text-[#245BFF] hover:bg-[#EEF2FF]`}><Pencil className="h-4 w-4" aria-hidden="true" />Change</button>
                    <button type="button" disabled={busy !== ''} onClick={() => toggle(e)} aria-label={`${e.isShown ? 'Hide' : 'Show'} ${e.name}`} className={`${act} border-[#C9CAC4] text-black hover:bg-[#F7F7F2]`}>{e.isShown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}{e.isShown ? 'Hide' : 'Show'}</button>
                    <button type="button" disabled={busy !== ''} onClick={() => setAsk(e)} aria-label={`Delete ${e.name}`} className={`${act} border-[#D21F2B]/40 !px-0 text-[#D21F2B] hover:bg-[#FBE9EA]`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialogModal
        isOpen={ask !== null}
        serviceName="Sportech Fitness"
        title="Delete this exercise?"
        message={`“${ask?.name}” is deleted for good. To take it off for a while, choose Hide instead. The video stays on YouTube.`}
        confirmLabel="Delete"
        isProcessing={busy !== ''}
        onConfirm={() => {
          if (ask) void run(ask.id, () => fitnessExercisesService.remove(ask.id), `“${ask.name}” is deleted.`).then(() => setAsk(null));
        }}
        onClose={() => setAsk(null)}
      />
    </div>
  );
};
