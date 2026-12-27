import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ClipboardList, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { EXERCISE_LEVELS, fitnessExercisesService } from '../../services/fitness/fitnessExercisesService';
import {
  PROGRAMME_AUDIENCES, PROGRAMME_GOALS, fitnessProgrammesService, programmeProblem, programmeSize, type FitnessProgramme,
} from '../../services/fitness/fitnessProgrammesService';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { FitnessProgrammeForm } from './FitnessProgrammeForm';

const box = 'rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6';
const act = 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border px-3 text-[13px] font-semibold disabled:opacity-50';
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Sportech Fitness, piece F5: all programmes, with add, change, show or hide, and delete. */
export const FitnessProgrammesSection: React.FC = () => {
  const [all, setAll] = useState<FitnessProgramme[] | null>(null);
  const [failed, setFailed] = useState('');
  const [open, setOpen] = useState<FitnessProgramme | 'new' | null>(null);
  const [ask, setAsk] = useState<FitnessProgramme | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else top.current?.scrollIntoView({ block: 'start' });
  }, [open]);

  const load = useCallback(async () => {
    setFailed('');
    try {
      setAll(await fitnessProgrammesService.list());
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'The programmes could not be loaded.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (job: () => Promise<string>) => {
    setBusy(true);
    setNote(null);
    try {
      const done = await job();
      await load();
      setNote({ ok: true, text: done });
    } catch (err) {
      setNote({ ok: false, text: err instanceof Error ? err.message : 'This did not work. Please try again.' });
    } finally {
      setBusy(false);
    }
  };
  const toggle = (p: FitnessProgramme) =>
    run(async () => {
      if (!p.isShown) {
        const library = new Map((await fitnessExercisesService.list()).map((e) => [e.id, e]));
        const problem = programmeProblem({ ...p, isShown: true }, library);
        if (problem) throw new Error(`${p.name}: ${problem.replace(' You can also save it as hidden.', '')}`);
      }
      await fitnessProgrammesService.setShown(p.id, !p.isShown);
      return p.isShown ? `“${p.name}” is hidden.` : `“${p.name}” is ready to be shown.`;
    });

  if (open) {
    return (
      <div ref={top} className="scroll-mt-24">
        <FitnessProgrammeForm
          programme={open === 'new' ? null : open}
          onClose={(saved) => {
            setOpen(null);
            setNote(saved ? { ok: true, text: 'The programme is saved.' } : null);
            if (saved) void load();
          }}
        />
      </div>
    );
  }
  if (failed && !all) return <section role="alert" className={`${box} text-center`}><p className="text-[14px]">{failed}</p><button type="button" onClick={() => void load()} className="btn-primary mt-4 min-h-[44px] px-5 text-[14px]">Try again</button></section>;
  if (!all) return <section role="status" className={`${box} text-[14px] text-[#5E6168]`}>Loading programmes…</section>;

  return (
    <div ref={top} className="scroll-mt-24 space-y-5">
      <section className={`${box} flex flex-wrap items-center justify-between gap-3`}>
        <div>
          <h3 className="text-[17px] font-bold text-black">Programmes ({all.length})</h3>
          <p className="mt-1 text-[14px] text-[#5E6168]">{all.filter((p) => p.isShown).length} shown, {all.filter((p) => !p.isShown).length} hidden</p>
        </div>
        <button type="button" onClick={() => setOpen('new')} className="btn-primary min-h-[46px] gap-2 px-5 text-[14px]"><Plus className="h-4 w-4" aria-hidden="true" />Add a programme</button>
      </section>
      {note && <p role={note.ok ? 'status' : 'alert'} className={`flex items-start gap-2 rounded-[12px] p-3 text-[14px] font-medium ${note.ok ? 'bg-[#E7F3EC] text-[#0B5A2C]' : 'bg-[#FBE9EA] text-[#A5131D]'}`}>{note.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}{note.text}</p>}
      {all.length === 0 ? (
        <section className={`${box} text-center`}>
          <ClipboardList className="mx-auto h-8 w-8 text-[#245BFF]" aria-hidden="true" />
          <h4 className="mt-3 text-[16px] font-bold text-black">No programmes yet</h4>
          <p className="mt-1 text-[14px] text-[#5E6168]">First add exercises to your library. Then put them together here, week by week.</p>
        </section>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {all.map((p) => {
            const size = programmeSize(p.plan);
            return (
              <li key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E2DC] bg-white">
                <div className="relative aspect-video bg-[#EEF2FF]">
                  {p.picture ? <img src={p.picture} alt="" loading="lazy" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-[#245BFF]"><ClipboardList className="h-10 w-10" aria-hidden="true" /></span>}
                  <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[12px] font-bold text-white ${p.isShown ? 'bg-[#0B7A3B]' : 'bg-black'}`}>{p.isShown ? 'Shown' : 'Hidden'}</span>
                </div>
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="flex-1">
                    <h4 className="break-words text-[16px] font-bold text-black">{p.name}</h4>
                    <p className="mt-1 text-[14px] font-medium text-black">{count(size.weeks, 'week')}, {count(size.training, 'training day')}</p>
                    <p className="mt-1 text-[13px] text-[#5E6168]">{EXERCISE_LEVELS[p.level]} · {PROGRAMME_GOALS[p.goal]} · {PROGRAMME_AUDIENCES[p.audience]}</p>
                  </div>
                  <div className="grid grid-cols-[1fr_1fr_44px] gap-2">
                    <button type="button" onClick={() => { setNote(null); setOpen(p); }} aria-label={`Change ${p.name}`} className={`${act} border-[#245BFF] text-[#245BFF] hover:bg-[#EEF2FF]`}><Pencil className="h-4 w-4" aria-hidden="true" />Change</button>
                    <button type="button" disabled={busy} onClick={() => void toggle(p)} aria-label={`${p.isShown ? 'Hide' : 'Show'} ${p.name}`} className={`${act} border-[#C9CAC4] text-black hover:bg-[#F7F7F2]`}>{p.isShown ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}{p.isShown ? 'Hide' : 'Show'}</button>
                    <button type="button" disabled={busy} onClick={() => setAsk(p)} aria-label={`Delete ${p.name}`} className={`${act} border-[#D21F2B]/40 !px-0 text-[#D21F2B] hover:bg-[#FBE9EA]`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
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
        title="Delete this programme?"
        message={`“${ask?.name}” with all its weeks is deleted for good. Your exercises stay in the library. To take it off for a while, choose Hide instead.`}
        confirmLabel="Delete"
        isProcessing={busy}
        onConfirm={() => { if (ask) void run(async () => { await fitnessProgrammesService.remove(ask.id); return `“${ask.name}” is deleted.`; }).then(() => setAsk(null)); }}
        onClose={() => setAsk(null)}
      />
    </div>
  );
};
