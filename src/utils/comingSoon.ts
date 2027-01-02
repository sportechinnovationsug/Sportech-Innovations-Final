import type { Course } from '../types';

/** A published course without lesson content: everybody sees it, and nobody can start it yet (migration 91). */
export const isComingSoon = (course?: Pick<Course, 'lessonsReady'> | null): boolean => course?.lessonsReady === false;

/** The courses that can be studied now come first; inside both parts the order stays. */
export const readyFirst = <T extends Pick<Course, 'lessonsReady'>>(courses: T[]): T[] => [
  ...courses.filter((c) => !isComingSoon(c)),
  ...courses.filter(isComingSoon),
];
