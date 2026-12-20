/**
 * The `auth` and `db` objects for whichever backend is selected.
 * Supabase only (Firebase types are kept so older code type-checks).
 */
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { BACKEND_PROVIDER } from '../supabase/client';
import { getSupabaseAuth } from './auth';
import { createSupabaseDb } from './firestore';

// The site runs on Supabase only; Firebase was removed in task 9.6b.
// Built on first use, so modules can be imported (e.g. by unit tests) before Supabase is configured.
function lazy<T extends object>(make: () => T): T {
  let real: T | null = null;
  const target = () => (real ??= make());
  return new Proxy({} as T, {
    get(_t, prop) {
      const r = target();
      const v = Reflect.get(r, prop, r);
      return typeof v === 'function' ? v.bind(r) : v;
    },
    set(_t, prop, value) {
      return Reflect.set(target(), prop, value);
    },
    has(_t, prop) {
      return Reflect.has(target(), prop);
    },
    getPrototypeOf() {
      return Reflect.getPrototypeOf(target());
    },
  });
}

export const auth: Auth = lazy(() => getSupabaseAuth() as unknown as object) as unknown as Auth;
export const db: Firestore = createSupabaseDb() as unknown as Firestore;
export { BACKEND_PROVIDER };
