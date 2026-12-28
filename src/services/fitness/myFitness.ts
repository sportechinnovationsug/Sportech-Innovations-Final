import type { ProgrammeCard } from './fitnessListService';

/** Sportech Fitness, piece F11: what the own finished trainings add up to. Pure rules, no screen. */
export interface FinishedTraining {
  id: string;
  programmeId: string | null;
  programmeName: string;
  dayId: string;
  week: number;
  day: number;
  setsDone: number;
  setsTotal: number;
  seconds: number;
  finishedAt: string;
}

/** The Monday of a day, as a day number, in the time of the phone. */
const weekOf = (d: Date) => {
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  return day - ((d.getDay() + 6) % 7);
};

export const progressOf = (all: FinishedTraining[], now: Date) => {
  const thisWeek = weekOf(now);
  const weeks = all.map((t) => weekOf(new Date(t.finishedAt)));
  const trained = new Set(weeks);
  // The week is not over: without a training yet, last week still counts.
  let week = trained.has(thisWeek) ? thisWeek : thisWeek - 7;
  let inARow = 0;
  for (; trained.has(week); week -= 7) inARow += 1;
  return { thisWeek: weeks.filter((w) => w === thisWeek).length, total: all.length, seconds: all.reduce((n, t) => n + t.seconds, 0), inARow };
};

export interface StartedProgramme {
  id: string | null;
  name: string;
  daysDone: number;
  /** null: the programme is not shown now. */
  card: ProgrammeCard | null;
  lastAt: string;
}

/** Programmes with a finished training, the last one first. `all` is newest first. */
export const startedProgrammes = (all: FinishedTraining[], cards: ProgrammeCard[]): StartedProgramme[] => {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const found = new Map<string, { t: FinishedTraining; days: Set<string> }>();
  for (const t of all) {
    const key = t.programmeId ?? `deleted:${t.programmeName}`;
    const entry = found.get(key) ?? { t, days: new Set<string>() };
    entry.days.add(t.dayId);
    found.set(key, entry);
  }
  return [...found.values()].map(({ t, days }) => {
    const card = (t.programmeId && byId.get(t.programmeId)) || null;
    // A day that was taken out of the programme later must not make it more than complete.
    return { id: t.programmeId, name: card?.name ?? t.programmeName, daysDone: card ? Math.min(days.size, card.trainingDays) : days.size, card, lastAt: t.finishedAt };
  });
};
export const isComplete = (p: StartedProgramme) => p.card !== null && p.daysDone >= p.card.trainingDays;

export const longTime = (seconds: number) => {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes / 60} h`;
};
