/** Age rule for accounts (task 10.5a). The database repeats the same check. */
export const ADULT_AGE = 18;

/** Today's date in Uganda, as YYYY-MM-DD. */
function todayInUganda(now: Date): string {
  return new Date(now.getTime() + 3 * 3_600_000).toISOString().slice(0, 10);
}

/** YYYY-MM-DD for a real calendar day that is not in the future or over 120 years ago; otherwise null. */
export function toBirthDate(day: string, month: string, year: string, now = new Date()): string | null {
  const [d, m, y] = [Number(day), Number(month), Number(year)];
  if (!d || !m || !y) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  const iso = date.toISOString().slice(0, 10);
  const today = todayInUganda(now);
  return iso > today || y < Number(today.slice(0, 4)) - 120 ? null : iso;
}

/** True from the 18th birthday on. Someone born on 29 February turns 18 on 1 March. */
export function isAdult(birthDate: string, now = new Date()): boolean {
  const [y, m, d] = birthDate.split('-').map(Number);
  const [ty, tm, td] = todayInUganda(now).split('-').map(Number);
  const hadBirthday = tm > m || (tm === m && td >= d);
  return ty - y - (hadBirthday ? 0 : 1) >= ADULT_AGE;
}

const KEY = 'sportech-age-answer';

/** Remembers an under-18 answer until the browser tab is closed, so the form is not simply answered again. */
export function rememberUnderAge(): void {
  try {
    sessionStorage.setItem(KEY, 'under');
  } catch {
    // Private mode: the message is still shown now.
  }
}
export function answeredUnderAge(): boolean {
  try {
    return sessionStorage.getItem(KEY) === 'under';
  } catch {
    return false;
  }
}
