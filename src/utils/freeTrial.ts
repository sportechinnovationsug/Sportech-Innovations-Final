import type { Enrolment } from '../types';

/** The signed-in learner's 7-day free trial, as the database reports it. */
export interface FreeTrialInfo {
  endsAt: string | null;
  active: boolean;
  courseIds: string[];
}

/** Set in the app only (never stored): studying through the trial, payment still awaited. */
type TrialMarked = Enrolment & { isTrial?: boolean };

export function isTrialEnrolment(e: Enrolment | null | undefined): boolean {
  return Boolean(e && (e as TrialMarked).isTrial);
}

export const NO_FREE_TRIAL: FreeTrialInfo = { endsAt: null, active: false, courseIds: [] };

/** Whole days left in the trial (at least 1 while it is running). */
export function freeTrialDaysLeft(trial: FreeTrialInfo, now: Date = new Date()): number {
  if (!trial.active || !trial.endsAt) return 0;
  const ms = new Date(trial.endsAt).getTime() - now.getTime();
  return ms > 0 ? Math.max(1, Math.ceil(ms / 86_400_000)) : 0;
}

export function isTrialCourse(trial: FreeTrialInfo, courseId: string | undefined): boolean {
  return Boolean(courseId && trial.active && trial.courseIds.includes(courseId));
}

/**
 * The database lets a learner study a trial course while their enrolment
 * request awaits payment. Show such enrolments as active (full course),
 * marked isTrial, so the study room opens. Nothing here is ever saved.
 */
export function applyFreeTrial(enrolments: Enrolment[], trial: FreeTrialInfo): Enrolment[] {
  if (!trial.active) return enrolments;
  return enrolments.map((e) =>
    e.status === 'pending_payment' && isTrialCourse(trial, e.courseId)
      ? ({ ...e, status: 'active', accessScope: 'full', isTrial: true } as TrialMarked)
      : e,
  );
}
