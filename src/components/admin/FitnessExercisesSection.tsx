import React, { useCallback, useEffect, useState } from 'react';
import { Dumbbell, Plus, Search } from 'lucide-react';
import {
  EXERCISE_BODY_PARTS, EXERCISE_EQUIPMENT, EXERCISE_LEVELS, NO_FILTER, exerciseProblem, filterExercises,
  fitnessExercisesService, toInput, type ExerciseFilter, type FitnessExercise,
} from '../../services/fitness/fitnessExercisesService';
import { SESSION_LANGUAGES } from '../../services/fitness/fitnessLanguages';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { exercisePicture } from '../fitness/FitnessVideo';
import {
  AdminBadge, AdminEmpty, AdminHead, AdminNotice, AdminRefresh, AdminRow, AdminRowActions, AdminWaiting, adminPlain, adminPrimary, fieldInput, fieldSelect, type AdminNote,
} from './fitnessAdminUi';
import { FitnessExerciseForm } from './FitnessExerciseForm';


/** Sportech Fitness, piece F4: all exercises, with add, change, show or hide, and delete. */
export const FitnessExercisesSection: React.FC = () => {
  const [all, setAll] = useState<FitnessExercise[] | null>(null);
  const [failed, setFailed] = useState('');
  const [filter, setFilter] = useState<ExerciseFilter>(NO_FILTER);
  const [open, setOpen] = useState<FitnessExercise | 'new' | null>(null);
  const [ask, setAsk] = useState<FitnessExercise | null>(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<AdminNote>(null);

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

  if (!all) return <AdminWaiting error={failed} text="Loading exercises…" onRetry={() => void load()} />;

  const shown = filterExercises(all, filter);
  const pick = (key: keyof ExerciseFilter, label: string, options: Record<string, string>) => (
    <select aria-label={label} value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })} className={`${fieldSelect()} sm:!w-auto`}>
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
    <div className="space-y-6">
      <AdminHead
        title="Exercise Library"
        badges={<><AdminBadge tone="blue">{all.length} {all.length === 1 ? 'Exercise' : 'Exercises'}</AdminBadge><AdminBadge tone="green">{all.filter((e) => e.isShown).length} Shown</AdminBadge><AdminBadge>{all.filter((e) => !e.isShown).length} Hidden</AdminBadge></>}
        text="Create, edit, show or hide, and delete the exercises that programmes are built from."
      >
        <button type="button" onClick={() => { setNote(null); setOpen('new'); }} className={adminPrimary}><Plus className="w-4 h-4" aria-hidden="true" />Add New Exercise</button>
      </AdminHead>

      {all.length > 0 && (
        <div className="space-y-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
          <div className="flex items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input type="search" aria-label="Search exercises" placeholder="Search by name" value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value })} className={fieldInput({ iconLeft: true })} />
            </div>
            <AdminRefresh onClick={() => void load()} />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {pick('level', 'Level', EXERCISE_LEVELS)}
            {pick('bodyPart', 'Body part', EXERCISE_BODY_PARTS)}
            {pick('equipment', 'Equipment', EXERCISE_EQUIPMENT)}
            {pick('language', 'Language', SESSION_LANGUAGES)}
            {pick('shown', 'Status', { shown: 'Shown', hidden: 'Hidden' })}
          </div>
        </div>
      )}

      <AdminNotice note={note ?? (failed ? { ok: false, text: failed } : null)} onClose={() => { setNote(null); setFailed(''); }} />

      {all.length === 0 ? (
        <AdminEmpty icon={Dumbbell} title="No exercises yet" text="Add the first one. You need a name and, when you have it, a YouTube video link.">
          <button type="button" onClick={() => setOpen('new')} className={adminPrimary}><Plus className="w-3.5 h-3.5" aria-hidden="true" />Add New Exercise</button>
        </AdminEmpty>
      ) : shown.length === 0 ? (
        <AdminEmpty icon={Search} title="No matching exercises found" text="No exercise fits this search.">
          <button type="button" onClick={() => setFilter(NO_FILTER)} className={adminPlain}>Show all exercises</button>
        </AdminEmpty>
      ) : (
        <ul className="grid grid-cols-1 gap-3.5">
          {shown.map((e) => (
            <AdminRow
              key={e.id}
              picture={exercisePicture(e.picture, e.youtubeId)}
              icon={Dumbbell}
              name={e.name}
              badges={<><AdminBadge tone={e.isShown ? 'green' : 'slate'}>{e.isShown ? 'Shown' : 'Hidden'}</AdminBadge><AdminBadge tone="blue">{EXERCISE_LEVELS[e.level]}</AdminBadge>{!e.youtubeId && <AdminBadge tone="amber">No video yet</AdminBadge>}</>}
              actions={<AdminRowActions name={e.name} shown={e.isShown} busy={busy !== ''} onEdit={() => { setNote(null); setOpen(e); }} onToggle={() => toggle(e)} onDelete={() => setAsk(e)} />}
            >
              <p className="text-xs text-slate-600 leading-relaxed">{EXERCISE_BODY_PARTS[e.bodyPart]} · {EXERCISE_EQUIPMENT[e.equipment]} · {SESSION_LANGUAGES[e.language]}</p>
            </AdminRow>
          ))}
        </ul>
      )}

      {open && (
        <FitnessExerciseForm
          exercise={open === 'new' ? null : open}
          onClose={(saved) => {
            setOpen(null);
            setNote(saved ? { ok: true, text: 'The exercise is saved.' } : null);
            if (saved) void load();
          }}
        />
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
