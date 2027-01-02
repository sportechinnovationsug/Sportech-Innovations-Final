import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ArrowLeft, BadgeCheck, CalendarDays, CheckCircle2, ChevronDown, Dumbbell, HeartPulse, Languages, Lock, Play, ShieldCheck, Tag, Target, Users } from 'lucide-react';
import { EXERCISE_EQUIPMENT, EXERCISE_LEVELS } from '../../services/fitness/fitnessExercisesService';
import { languageText } from '../../services/fitness/fitnessLanguages';
import { fitnessListService, programmeEquipment, type ProgrammePage } from '../../services/fitness/fitnessListService';
import { fitnessTrainingService } from '../../services/fitness/fitnessTrainingService';
import { canContinue, keptTraining, startTraining, type TrainingSession } from '../../services/fitness/trainingSession';
import { PROGRAMME_AUDIENCES, PROGRAMME_GOALS, programmeSize, type PlanDay } from '../../services/fitness/fitnessProgrammesService';
import { PAYMENT_PAID_EVENT } from '../../services/paymentsService';
import { formatUGX } from '../../services/shop/shopFormat';
import { cardSurface } from '../common/cardStyles';
import { useJoinFirst } from '../common/JoinServiceDialog';
import { useIsFitnessAdmin } from '../../hooks/useCanOpenFitness';
import { buildFitnessSharePayload } from '../../utils/shareHelpers';
import { ShareButton } from '../common/ShareButton';
import { FitnessBuy } from './FitnessBuy';
import { FitnessHealthCard, type HealthDate } from './FitnessHealthCard';
import { FitnessHealthDialog } from './FitnessHealthDialog';
import { FitnessShopLinks } from './FitnessShopLinks';
import { FitnessPlanLine } from './FitnessPlanLine';
import { FitnessTraining } from './FitnessTraining';
import { exercisePicture } from './FitnessVideo';
import { unlock } from './trainingSignals';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Sportech Fitness, piece F8: one programme, week by week and day by day. */
export const FitnessProgrammeView: React.FC<{ id: string; backTo: string; onBack: () => void; onProduct: (id: string) => void; onJoin: (mode: 'signin' | 'signup') => void }> = ({ id, backTo, onBack, onProduct, onJoin }) => {
  const [asVisitor, setAsVisitor] = useState(false);
  // undefined = loading, null = not there (any more)
  const [page, setPage] = useState<ProgrammePage | null | undefined>(undefined);
  const [failed, setFailed] = useState('');
  const [week, setWeek] = useState(0);
  const [openDay, setOpenDay] = useState('');
  const [joinNote, setJoinNote] = useState(false);
  // Piece F10: training
  const { user } = useAuth();
  const uid = user?.uid ?? '';
  const isFitnessAdmin = useIsFitnessAdmin();
  const signedIn = Boolean(uid) && !asVisitor;
  const [health, setHealth] = useState<HealthDate>(undefined);
  const [done, setDone] = useState<Map<string, string>>(new Map());
  const [training, setTraining] = useState<{ day: PlanDay; title: string; start: TrainingSession } | null>(null);
  const [askHealthFor, setAskHealthFor] = useState<{ day: PlanDay; title: string } | null>(null);
  const loadDone = useCallback(async () => {
    try {
      setDone(await fitnessTrainingService.daysDone(id));
    } catch {
      // The plan still works; only the "Done" marks are missing until the next visit.
    }
  }, [id]);
  const { joinFirst, joinDialog } = useJoinFirst('sportech-fitness');
  const begin = (day: PlanDay, title: string) => {
    unlock();
    const kept = keptTraining(uid, Date.now());
    setTraining({ day, title, start: canContinue(kept, id, day) ? kept : startTraining(id, day, Date.now()) });
  };

  const load = useCallback(async () => {
    setFailed('');
    try {
      const next = await fitnessListService.page(id, asVisitor);
      const finished = next && signedIn ? await fitnessTrainingService.daysDone(id).catch(() => new Map<string, string>()) : new Map<string, string>();
      setDone(finished);
      setPage(next);
      if (next) {
        // Open the first training day that is not done yet.
        const turn = next.plan.flatMap((w) => w.days).find((d) => !d.rest && !finished.has(d.id))?.id;
        const show = next.full && turn ? turn : next.openDay;
        setWeek(Math.max(0, next.plan.findIndex((w) => w.days.some((d) => d.id === show))));
        setOpenDay(show);
      }
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'The programme could not be loaded.');
    }
  }, [id, asVisitor, signedIn]);
  useEffect(() => {
    void load();
    // After a payment, the whole programme is open.
    const again = () => void load();
    window.addEventListener(PAYMENT_PAID_EVENT, again);
    return () => window.removeEventListener(PAYMENT_PAID_EVENT, again);
  }, [load]);

  useEffect(() => {
    if (!page) return;
    const before = document.title;
    document.title = `${page.name} | Sportech Fitness`;
    return () => { document.title = before; };
  }, [page]);

  const back = <button type="button" onClick={onBack} className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#C9CAC4] bg-white px-4 text-[14px] font-semibold text-black hover:bg-[#EEF2FF]"><ArrowLeft className="h-4 w-4" aria-hidden="true" />{backTo}</button>;

  if (failed || page === null) {
    return (
      <div className="space-y-5">{back}
        <section role={failed ? 'alert' : undefined} className={`${cardSurface} p-8 text-center`}>
          <h2 className="text-[18px] font-bold">{failed || 'This programme is not available now'}</h2>
          {failed ? <button type="button" onClick={() => void load()} className="btn-primary mt-4 min-h-[44px] px-5 text-[14px]">Try again</button> : <p className="mt-1 text-[14px] text-[#5E6168]">Our trainers may be improving it. Please choose another one.</p>}
        </section>
      </div>
    );
  }
  if (!page) return <div className="space-y-5">{back}<div role="status" aria-label="Loading the programme" className={`${cardSurface} h-96 animate-pulse`} /></div>;

  const size = programmeSize(page.plan);
  const first = page.plan.flatMap((w) => w.days).find((d) => d.id === page.openDay)?.items[0];
  const firstExercise = first && page.exercises[first.exercise];
  const picture = exercisePicture(page.picture, firstExercise?.youtubeId ?? null);
  const current = page.plan[week] ?? page.plan[0];
  const doneCount = page.plan.flatMap((w) => w.days).filter((d) => done.has(d.id)).length;
  const kept = signedIn ? keptTraining(uid, Date.now()) : null;
  const facts = [
    [CalendarDays, `${count(size.weeks, 'week')}, ${count(size.training, 'training day')}`],
    [Target, `${EXERCISE_LEVELS[page.level]} · ${PROGRAMME_GOALS[page.goal]}`],
    [Users, PROGRAMME_AUDIENCES[page.audience]],
    [Languages, languageText(page.language)],
    [Tag, page.priceUgx ? `${formatUGX(page.priceUgx)}${page.mine ? ', you have this programme' : ', paid once'}` : 'Free'],
    [Dumbbell, `${EXERCISE_EQUIPMENT[programmeEquipment(page)]}${page.needs.length ? `: ${page.needs.join(', ')}` : ''}`],
  ] as const;

  return (
    <article className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {back}
        <div className="flex flex-wrap items-center gap-2.5">
          <ShareButton
            label="Share"
            title="Share this programme"
            size="md"
            className="!min-h-[44px] !rounded-full !border-[#C9CAC4] !bg-white !px-4 !text-[14px] !text-black hover:!bg-[#EEF2FF]"
            payload={buildFitnessSharePayload({ id: page.id, name: page.name, summary: page.summary, facts: facts[0][1], imageUrl: exercisePicture(page.picture, firstExercise?.youtubeId ?? null) || undefined })}
          />
          {isFitnessAdmin && uid && (
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-[14px] font-medium">
              <input type="checkbox" checked={asVisitor} onChange={(e) => { setJoinNote(false); setAsVisitor(e.target.checked); }} className="h-5 w-5 accent-[#245BFF]" />See it without an account
            </label>
          )}
        </div>
      </div>

      <header className={`${cardSurface} overflow-hidden lg:grid lg:grid-cols-2`}>
        <div className="relative aspect-video bg-[#EEF2FF] lg:aspect-auto lg:min-h-[320px]">
          {picture ? <img src={picture} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-[#245BFF]"><Dumbbell className="h-12 w-12" aria-hidden="true" /></span>}
        </div>
        <div className="space-y-4 p-5 sm:p-7">
          <h2 className="break-words text-[24px] font-extrabold leading-tight sm:text-[30px]">{page.name}</h2>
          <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-[#5E6168]">{page.summary}</p>
          <ul className="space-y-2 text-[15px]">{facts.map(([Icon, text]) => <li key={text} className="flex items-start gap-2.5"><Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" /><span className="min-w-0 break-words">{text}</span></li>)}</ul>
          {page.checkedBy && <p className="flex items-start gap-2.5 rounded-[12px] bg-[#E7F3EC] p-3 text-[14px] text-[#0B5A2C]"><ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><span>Checked and approved by <strong>{page.checkedBy}</strong>{page.checkedAt ? `, ${new Date(page.checkedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</span></p>}
        </div>
      </header>

      <p className="flex items-start gap-3 rounded-[16px] bg-[#FFF6E0] p-4 text-[14px] leading-relaxed"><HeartPulse className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5A00]" aria-hidden="true" /><span><strong>Train safely.</strong> Stop when something hurts, or when you feel dizzy or very short of breath. If you are ill, injured or pregnant, ask a doctor before you start.</span></p>

      {page.kept && <p role="status" className="flex items-start gap-3 rounded-[16px] border border-[#C9D6FF] bg-[#EEF2FF] p-4 text-[14px] leading-relaxed"><BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" /><span><strong>You have this programme, so you keep it.</strong> It is not in the list at the moment, for example because our trainers are improving it. You train with the last version that was checked.</span></p>}

      {signedIn && <FitnessHealthCard date={health} onDate={setHealth} />}
      {signedIn && page.priceUgx > 0 && <FitnessBuy page={page} />}

      <section aria-label="Training plan" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[20px] font-extrabold sm:text-[24px]">The plan</h3>
          {doneCount > 0 && <p className="text-[14px] font-semibold text-[#0B7A3B]">{doneCount} of {count(size.training, 'training day')} done</p>}
        </div>
        {page.plan.length > 1 && (
          <div role="group" aria-label="Choose a week" className="flex gap-2 flex-wrap pb-1">
            {page.plan.map((w, i) => <button key={w.id} type="button" aria-pressed={i === week} onClick={() => { setWeek(i); setOpenDay(w.days.find((d) => !d.rest)?.id || ''); }} className={`min-h-[44px] shrink-0 cursor-pointer rounded-full px-5 text-[14px] font-semibold ${i === week ? 'bg-black text-white' : 'border border-[#C9CAC4] bg-white text-black hover:bg-[#EEF2FF]'}`}>Week {i + 1}</button>)}
          </div>
        )}
        <ol className="space-y-3">
          {current?.days.map((day, d) => {
            const locked = !page.full && day.id !== page.openDay;
            const mayTrain = signedIn && !locked;
            const open = openDay === day.id;
            const title = <span className="min-w-0"><span className="block break-words text-[16px] font-bold">Day {d + 1}{day.title ? `: ${day.title}` : ''}</span><span className="block text-[13px] text-[#5E6168]">{day.rest ? 'Rest day. Your body needs it to get stronger.' : count(day.items.length, 'exercise')}{!day.rest && !page.full && !locked ? ' · Free to try' : ''}</span></span>;
            const dayTitle = `Week ${week + 1}, day ${d + 1}${day.title ? `: ${day.title}` : ''}`;
            const doneAt = done.get(day.id);
            const going = canContinue(kept, id, day);
            if (day.rest) return <li key={day.id} className={`${cardSurface} px-4 py-3.5 sm:px-5`}>{title}</li>;
            return (
              <li key={day.id} className={`${cardSurface} overflow-hidden`}>
                <button type="button" aria-expanded={open} onClick={() => setOpenDay(open ? '' : day.id)} className="flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left focus-visible:outline-3 focus-visible:outline-offset-[-3px] focus-visible:outline-[#245BFF] sm:px-5">
                  {title}<span className="flex shrink-0 items-center gap-2">{doneAt && <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F3EC] px-2.5 py-1 text-[12px] font-bold text-[#0B5A2C]"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Done</span>}{locked && <Lock className="h-4 w-4 text-[#5E6168]" aria-label={page.priceUgx ? 'Opens when the programme is paid' : 'Opens with a free account'} role="img" />}<ChevronDown className={`h-5 w-5 text-[#245BFF] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" /></span>
                </button>
                {open && mayTrain && (
                  <div className="border-t border-[#E6E6E0] bg-[#F7F7F2] px-3 pt-3 sm:px-4 sm:pt-4">
                    <button type="button" disabled={health === undefined} onClick={() => joinFirst(() => (health ? begin(day, dayTitle) : setAskHealthFor({ day, title: dayTitle })))} className="btn-primary min-h-[52px] w-full gap-2 text-[16px] disabled:opacity-60"><Play className="h-5 w-5" aria-hidden="true" />{going ? 'Continue training' : doneAt ? 'Train again' : 'Start training'}</button>
                    {doneAt && <p className="mt-2 text-center text-[13px] text-[#5E6168]">Last done on {new Date(doneAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}</p>}
                  </div>
                )}
                {open && <ol className={`space-y-2 bg-[#F7F7F2] p-3 sm:p-4 ${mayTrain ? '' : 'border-t border-[#E6E6E0]'}`}>{day.items.map((item, i) => <FitnessPlanLine key={item.id} number={i + 1} item={item} exercise={page.exercises[item.exercise]} locked={locked} />)}</ol>}
              </li>
            );
          })}
        </ol>
      </section>

      <FitnessShopLinks things={page.needs} onOpen={onProduct} />

      {!page.full && !signedIn && (
        <section className={`${cardSurface} p-6 text-center sm:p-8`}>
          <h3 className="text-[20px] font-extrabold">Open all training days</h3>
          <p className="mx-auto mt-1 max-w-md text-[15px] text-[#5E6168]">{page.priceUgx ? `This programme costs ${formatUGX(page.priceUgx)}, paid once. With a free Sportech account you can try the first training day and buy the programme.` : 'With a free Sportech account you see every video, step and safety tip of this programme.'}</p>
          <button type="button" onClick={() => (uid ? setJoinNote(true) : onJoin('signup'))} className="btn-primary mt-4 min-h-[48px] px-7 text-[15px]">Create free account</button>
          {!uid && <button type="button" onClick={() => onJoin('signin')} className="mx-auto mt-2 block min-h-[44px] cursor-pointer px-4 text-[14px] font-semibold text-[#245BFF] hover:underline">I have an account. Sign in</button>}
          {joinNote && <p role="status" className="mt-3 text-[14px] text-[#5E6168]">This is a preview. For visitors, this button opens the sign-up window.</p>}
        </section>
      )}
      {joinDialog}
      {askHealthFor && (
        <FitnessHealthDialog
          onClose={() => setAskHealthFor(null)}
          onDone={(date) => {
            setHealth(date);
            setAskHealthFor(null);
            if (date) begin(askHealthFor.day, askHealthFor.title);
          }}
        />
      )}
      {training && (
        <FitnessTraining
          uid={uid}
          page={page}
          day={training.day}
          title={training.title}
          start={training.start}
          onClose={(isDone) => {
            setTraining(null);
            if (isDone) void loadDone();
          }}
        />
      )}
    </article>
  );
};
