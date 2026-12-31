import React, { useCallback, useEffect, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import { ClipboardCheck, ClipboardList, Plus } from 'lucide-react';
import { fitnessCheckersService } from '../../services/fitness/fitnessCheckersService';
import { fitnessAccessService } from '../../services/fitness/fitnessAccessService';
import { EXERCISE_LEVELS } from '../../services/fitness/fitnessExercisesService';
import {
  PROGRAMME_AUDIENCES, PROGRAMME_GOALS, PROGRAMME_STATUS, fitnessProgrammesService, programmeSize, type FitnessProgramme,
} from '../../services/fitness/fitnessProgrammesService';
import { SESSION_LANGUAGES } from '../../services/fitness/fitnessLanguages';
import { formatUGX } from '../../services/shop/shopFormat';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import {
  AdminBadge, AdminEmpty, AdminHead, AdminNotice, AdminRefresh, AdminRow, AdminRowActions, AdminWaiting, adminPlain, adminPrimary, type AdminNote,
} from './fitnessAdminUi';
import { FitnessProgrammeForm } from './FitnessProgrammeForm';
import { FitnessProgrammeReview } from './FitnessProgrammeReview';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

const STATUS_TONE = { draft: 'slate', waiting: 'amber', approved: 'blue', returned: 'red' } as const;

/** Sportech Fitness, pieces F5 and F6: all programmes, with add, change, check, show or hide, and delete. */
export const FitnessProgrammesSection: React.FC = () => {
  const [all, setAll] = useState<FitnessProgramme[] | null>(null);
  const [failed, setFailed] = useState('');
  const [open, setOpen] = useState<FitnessProgramme | 'new' | null>(null);
  const [looking, setLooking] = useState<FitnessProgramme | null>(null);
  /** How many people have each paid programme. */
  const [owners, setOwners] = useState<Map<string, number>>(new Map());
  const [isChecker, setIsChecker] = useState(false);
  const [ask, setAsk] = useState<FitnessProgramme | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<AdminNote>(null);

  const load = useCallback(async () => {
    setFailed('');
    try {
      const [list, checker, access] = await Promise.all([fitnessProgrammesService.list(), fitnessCheckersService.amIChecker(), fitnessAccessService.list().catch(() => [])]);
      setAll(list);
      const have = new Map<string, number>();
      access.forEach((a) => have.set(a.programmeId, (have.get(a.programmeId) ?? 0) + 1));
      setOwners(have);
      setIsChecker(checker);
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
      await fitnessProgrammesService.setShown(p.id, !p.isShown);
      return p.isShown ? `“${p.name}” is hidden.${owners.get(p.id) ? ' People who have it keep it.' : ''}` : `“${p.name}” is ready to be shown.`;
    });

  if (!all) return <AdminWaiting error={failed} text="Loading programmes…" onRetry={() => void load()} />;

  return (
    <div className="space-y-6">
      <AdminHead
        title="Training Programmes"
        badges={<><AdminBadge tone="blue">{all.length} {all.length === 1 ? 'Programme' : 'Programmes'}</AdminBadge><AdminBadge tone="green">{all.filter((p) => p.isShown).length} Shown</AdminBadge><AdminBadge tone="amber">{all.filter((p) => p.status === 'waiting').length} Waiting for checking</AdminBadge></>}
        text="Create, edit, check, show or hide, and delete training programmes, week by week."
      >
        <AdminRefresh onClick={() => void load()} />
        <button type="button" onClick={() => { setNote(null); setOpen('new'); }} className={adminPrimary}><Plus className="w-4 h-4" aria-hidden="true" />Add New Programme</button>
      </AdminHead>

      <AdminNotice note={note ?? (failed ? { ok: false, text: failed } : null)} onClose={() => { setNote(null); setFailed(''); }} />

      {all.length === 0 ? (
        <AdminEmpty icon={ClipboardList} title="No programmes yet" text="First add exercises to your library. Then put them together here, week by week.">
          <button type="button" onClick={() => setOpen('new')} className={adminPrimary}><Plus className="w-3.5 h-3.5" aria-hidden="true" />Add New Programme</button>
        </AdminEmpty>
      ) : (
        <ul className="grid grid-cols-1 gap-3.5">
          {all.map((p) => {
            const size = programmeSize(p.plan);
            const toCheck = p.status === 'waiting' && isChecker;
            return (
              <AdminRow
                key={p.id}
                picture={p.picture}
                icon={ClipboardList}
                name={p.name}
                badges={
                  <>
                    <AdminBadge tone={p.closedAt ? 'red' : p.isShown ? 'green' : STATUS_TONE[p.status]}>{p.closedAt ? 'Closed for everyone' : p.isShown ? 'Approved and shown' : p.status === 'approved' ? 'Approved, hidden' : PROGRAMME_STATUS[p.status]}</AdminBadge>
                    <AdminBadge tone="indigo">{p.priceUgx ? formatUGX(p.priceUgx) : 'Free'}</AdminBadge>
                  </>
                }
                actions={
                  <>
                    <button type="button" onClick={() => { setNote(null); setLooking(p); }} aria-label={`${toCheck ? 'Check' : 'Look at'} ${p.name}`} className={toCheck ? `${adminPrimary} !px-3 !py-1.5` : adminPlain}><ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />{toCheck ? 'Check this programme' : 'Look at it'}</button>
                    <AdminRowActions name={p.name} shown={p.isShown} busy={busy} showLocked={p.status === 'approved' ? undefined : 'It must be approved first'} onEdit={() => { setNote(null); setOpen(p); }} onToggle={() => void toggle(p)} onDelete={() => setAsk(p)} />
                  </>
                }
              >
                <p className="text-xs text-slate-600 leading-relaxed">{count(size.weeks, 'week')}, {count(size.training, 'training day')} · {EXERCISE_LEVELS[p.level]} · {PROGRAMME_GOALS[p.goal]} · {PROGRAMME_AUDIENCES[p.audience]} · {SESSION_LANGUAGES[p.language]}</p>
                {Boolean(owners.get(p.id)) && !p.isShown && <p className="text-xs text-slate-900">{p.closedAt ? `${count(owners.get(p.id)!, 'buyer')} cannot open it now. The next approval opens it again.` : `${count(owners.get(p.id)!, 'buyer')} still ${owners.get(p.id) === 1 ? 'trains' : 'train'} with the version approved on ${new Date(p.keptAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.`}</p>}
                {p.note && p.status !== 'approved' && <ReadMore className="whitespace-pre-line text-xs text-red-700">{p.note}</ReadMore>}
              </AdminRow>
            );
          })}
        </ul>
      )}

      {looking && (
        <FitnessProgrammeReview
          programme={looking}
          isChecker={isChecker}
          owners={owners.get(looking.id) ?? 0}
          onClose={(done) => {
            setLooking(null);
            setNote(done ? { ok: true, text: done } : null);
            void load();
          }}
        />
      )}
      {open && (
        <FitnessProgrammeForm
          programme={open === 'new' ? null : open}
          onClose={(saved) => {
            setOpen(null);
            setNote(saved ? { ok: true, text: saved === 'price' ? 'The new price is saved.' : saved === 'sent' ? 'The programme is saved and waits for checking.' : 'The programme is saved. Send it for checking when it is finished.' } : null);
            if (saved) void load();
          }}
        />
      )}
      <ConfirmDialogModal
        isOpen={ask !== null}
        serviceName="Sportech Fitness"
        title="Delete this programme?"
        message={`“${ask?.name}” with all its weeks is deleted for good. Your exercises stay in the library. `}
        confirmLabel="Delete"
        isProcessing={busy}
        onConfirm={() => { if (ask) void run(async () => { await fitnessProgrammesService.remove(ask.id); return `“${ask.name}” is deleted.`; }).then(() => setAsk(null)); }}
        onClose={() => setAsk(null)}
      />
    </div>
  );
};
