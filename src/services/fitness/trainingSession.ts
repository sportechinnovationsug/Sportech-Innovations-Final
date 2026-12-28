import type { PlanDay, PlanItem } from './fitnessProgrammesService';

/**
 * Sportech Fitness, piece F10: where someone is in a training. Pure rules, no screen: every function
 * takes the session and the time, and gives the next session. Timers are end times, so they stay right
 * when the phone was locked.
 *
 * ready  > the set can start (repetitions: do them and press "Set done")
 * prep   > 5 seconds to get into position before a set in seconds
 * work   > a set in seconds is running
 * rest   > rest before the next set; `item` and `set` already point to the next one
 * finished
 */
export type TrainingPhase = 'ready' | 'prep' | 'work' | 'rest' | 'finished';
export interface TrainingSession {
  v: 1;
  /** Sent with the result, so it counts only once. */
  id: string;
  programme: string;
  day: string;
  /** The exercises it was started with; after a change of the programme it cannot be continued. */
  shape: string;
  item: number;
  set: number;
  phase: TrainingPhase;
  endsAt: number | null;
  /** Milliseconds left while paused. */
  left: number | null;
  setsDone: number;
  seconds: number;
  lastAt: number;
}

export const PREP_SECONDS = 5;
/** A longer gap (phone away, app closed) is not training time. */
const LONGEST_GAP = 11 * 60_000;
const KEEP_FOR = 24 * 60 * 60_000;

export const dayShape = (day: PlanDay) => day.items.map((i) => `${i.exercise}:${i.sets}:${i.kind}:${i.amount}:${i.pause}`).join('|');
export const totalSets = (items: PlanItem[]) => items.reduce((n, i) => n + i.sets, 0);

export const startTraining = (programme: string, day: PlanDay, now: number, id: string = crypto.randomUUID()): TrainingSession => ({
  v: 1, id, programme, day: day.id, shape: dayShape(day), item: 0, set: 1, phase: 'ready', endsAt: null, left: null, setsDone: 0, seconds: 0, lastAt: now,
});

const spend = (s: TrainingSession, now: number): TrainingSession => {
  const gap = now - s.lastAt;
  return { ...s, lastAt: now, seconds: s.left !== null || gap <= 0 || gap > LONGEST_GAP ? s.seconds : s.seconds + gap / 1000 };
};

/** The set is done: rest, then the next set or exercise. `at`: when it ended. */
const setDone = (s: TrainingSession, items: PlanItem[], at: number): TrainingSession => {
  const current = items[s.item];
  const lastSet = s.set >= current.sets;
  const next = { ...s, setsDone: s.setsDone + 1, left: null };
  if (lastSet && s.item >= items.length - 1) return { ...next, phase: 'finished', endsAt: null };
  const place = lastSet ? { item: s.item + 1, set: 1 } : { set: s.set + 1 };
  return current.pause > 0 ? { ...next, ...place, phase: 'rest', endsAt: at + current.pause * 1000 } : { ...next, ...place, phase: 'ready', endsAt: null };
};

/** Lets time pass: ends every timer that is over. */
export const tick = (session: TrainingSession, items: PlanItem[], now: number): TrainingSession => {
  let s = spend(session, now);
  while (s.endsAt !== null && s.endsAt <= now) {
    if (s.phase === 'prep') s = { ...s, phase: 'work', endsAt: s.endsAt + items[s.item].amount * 1000 };
    else if (s.phase === 'work') s = setDone(s, items, s.endsAt);
    else s = { ...s, phase: 'ready', endsAt: null };
  }
  return s;
};

/** The big button of the "ready" screen. */
export const doSet = (session: TrainingSession, items: PlanItem[], now: number): TrainingSession => {
  const s = spend(session, now);
  if (s.phase !== 'ready') return s;
  return items[s.item].kind === 'seconds' ? { ...s, phase: 'prep', endsAt: now + PREP_SECONDS * 1000 } : setDone(s, items, now);
};
export const skipRest = (session: TrainingSession, now: number): TrainingSession => (session.phase === 'rest' ? { ...spend(session, now), phase: 'ready', endsAt: null, left: null } : session);
export const moreRest = (s: TrainingSession, seconds: number): TrainingSession =>
  s.phase !== 'rest' ? s : s.left !== null ? { ...s, left: s.left + seconds * 1000 } : { ...s, endsAt: (s.endsAt ?? 0) + seconds * 1000 };
export const skipExercise = (session: TrainingSession, items: PlanItem[], now: number): TrainingSession => {
  const s = { ...spend(session, now), endsAt: null, left: null };
  return s.phase === 'finished' ? s : s.item >= items.length - 1 ? { ...s, phase: 'finished' } : { ...s, item: s.item + 1, set: 1, phase: 'ready' };
};
export const pause = (session: TrainingSession, now: number): TrainingSession => {
  const s = spend(session, now);
  return s.endsAt === null ? s : { ...s, endsAt: null, left: Math.max(0, s.endsAt - now) };
};
export const resume = (s: TrainingSession, now: number): TrainingSession => (s.left === null ? { ...s, lastAt: now } : { ...s, endsAt: now + s.left, left: null, lastAt: now });
export const finishNow = (session: TrainingSession, now: number): TrainingSession => ({ ...spend(session, now), phase: 'finished', endsAt: null, left: null });

export const secondsLeft = (s: TrainingSession, now: number): number => Math.max(0, Math.ceil((s.left ?? (s.endsAt === null ? 0 : s.endsAt - now)) / 1000));
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// Kept on this phone only, for a day, so a closed app is no problem.
const key = (uid: string) => `sportech_fitness_training_${uid}`;
export const keepTraining = (uid: string, s: TrainingSession | null) => {
  try {
    if (s) localStorage.setItem(key(uid), JSON.stringify(s));
    else localStorage.removeItem(key(uid));
  } catch {
    // Private window or full storage: training still works, only "continue" does not.
  }
};
export const keptTraining = (uid: string, now: number): TrainingSession | null => {
  try {
    const s = JSON.parse(localStorage.getItem(key(uid)) || 'null') as TrainingSession | null;
    return s && s.v === 1 && now - s.lastAt < KEEP_FOR && now >= s.lastAt - 60_000 ? s : null;
  } catch {
    return null;
  }
};
export const canContinue = (s: TrainingSession | null, programme: string, day: PlanDay): s is TrainingSession =>
  s !== null && s.programme === programme && s.day === day.id && s.shape === dayShape(day);
