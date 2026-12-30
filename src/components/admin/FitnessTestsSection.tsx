import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Timer } from 'lucide-react';
import { EXERCISE_EQUIPMENT } from '../../services/fitness/fitnessExercisesService';
import { TEST_MEASURES, fitnessTestsAdminService, testProblem, testToInput, type FitnessTest } from '../../services/fitness/fitnessTestsService';
import { SESSION_LANGUAGES } from '../../services/fitness/fitnessLanguages';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { exercisePicture } from '../fitness/FitnessVideo';
import { AdminBadge, AdminEmpty, AdminHead, AdminNotice, AdminRefresh, AdminRow, AdminRowActions, AdminWaiting, adminPrimary, type AdminNote } from './fitnessAdminUi';
import { FitnessTestForm } from './FitnessTestForm';


/** Sportech Fitness, piece F12: all fitness tests, with add, change, show or hide, and delete. */
export const FitnessTestsSection: React.FC = () => {
  const [all, setAll] = useState<FitnessTest[] | null>(null);
  const [failed, setFailed] = useState('');
  const [open, setOpen] = useState<FitnessTest | 'new' | null>(null);
  const [ask, setAsk] = useState<FitnessTest | null>(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<AdminNote>(null);

  const load = useCallback(async () => {
    setFailed('');
    try {
      setAll(await fitnessTestsAdminService.list());
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'The tests could not be loaded.');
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

  if (!all) return <AdminWaiting error={failed} text="Loading fitness tests…" onRetry={() => void load()} />;

  const toggle = (e: FitnessTest) => {
    const problem = e.isShown ? '' : testProblem({ ...testToInput(e), isShown: true });
    if (problem) return setNote({ ok: false, text: `${e.name}: ${problem.replace(' You can also save it as hidden.', '')}` });
    void run(e.id, () => fitnessTestsAdminService.setShown(e.id, !e.isShown), e.isShown ? `“${e.name}” is hidden.` : `“${e.name}” is shown on the Fitness tests page.`);
  };

  return (
    <div className="space-y-6">
      <AdminHead
        title="Fitness Tests"
        badges={<><AdminBadge tone="blue">{all.length} {all.length === 1 ? 'Test' : 'Tests'}</AdminBadge><AdminBadge tone="green">{all.filter((e) => e.isShown).length} Shown</AdminBadge><AdminBadge>{all.filter((e) => !e.isShown).length} Hidden</AdminBadge></>}
        text="Create, edit, show or hide, and delete the tests people use to measure their fitness."
      >
        <AdminRefresh onClick={() => void load()} />
        <button type="button" onClick={() => { setNote(null); setOpen('new'); }} className={adminPrimary}><Plus className="w-4 h-4" aria-hidden="true" />Add New Fitness Test</button>
      </AdminHead>

      <AdminNotice note={note ?? (failed ? { ok: false, text: failed } : null)} onClose={() => { setNote(null); setFailed(''); }} />

      {all.length === 0 ? (
        <AdminEmpty icon={Timer} title="No fitness tests yet" text="Add the first one. You need a name and, when you have it, a YouTube video link.">
          <button type="button" onClick={() => setOpen('new')} className={adminPrimary}><Plus className="w-3.5 h-3.5" aria-hidden="true" />Add New Fitness Test</button>
        </AdminEmpty>
      ) : (
        <ul className="grid grid-cols-1 gap-3.5">
          {all.map((e) => (
            <AdminRow
              key={e.id}
              picture={exercisePicture(null, e.youtubeId)}
              icon={Timer}
              name={e.name}
              badges={<><AdminBadge tone={e.isShown ? 'green' : 'slate'}>{e.isShown ? 'Shown' : 'Hidden'}</AdminBadge>{!e.youtubeId && <AdminBadge tone="amber">No video yet</AdminBadge>}</>}
              actions={<AdminRowActions name={e.name} shown={e.isShown} busy={busy !== ''} onEdit={() => { setNote(null); setOpen(e); }} onToggle={() => toggle(e)} onDelete={() => setAsk(e)} />}
            >
              <p className="text-xs text-slate-600 leading-relaxed">{TEST_MEASURES[e.measure].replace(/ \(.*/, '')}{e.timeLimit ? ` in ${e.timeLimit} seconds` : ''} · {EXERCISE_EQUIPMENT[e.equipment]} · {SESSION_LANGUAGES[e.language]}</p>
            </AdminRow>
          ))}
        </ul>
      )}

      {open && (
        <FitnessTestForm
          test={open === 'new' ? null : open}
          onClose={(saved) => {
            setOpen(null);
            setNote(saved ? { ok: true, text: 'The test is saved.' } : null);
            if (saved) void load();
          }}
        />
      )}
      <ConfirmDialogModal
        isOpen={ask !== null}
        serviceName="Sportech Fitness"
        title="Delete this test?"
        message={`“${ask?.name}” is deleted for good. To take it off for a while, choose Hide instead. People keep the results they saved. The video stays on YouTube.`}
        confirmLabel="Delete"
        isProcessing={busy !== ''}
        onConfirm={() => {
          if (ask) void run(ask.id, () => fitnessTestsAdminService.remove(ask.id), `“${ask.name}” is deleted.`).then(() => setAsk(null));
        }}
        onClose={() => setAsk(null)}
      />
    </div>
  );
};
