/**
 * The `auth` and `db` objects for whichever backend is selected.
 * Import these instead of `auth` / `db` from '../firebase/config'.
 */
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { auth as firebaseAuth, db as firebaseDb } from '../../firebase/config';
import { BACKEND_PROVIDER } from '../supabase/client';
import { getSupabaseAuth } from './auth';
import { createSupabaseDb } from './firestore';

const IS_SUPABASE = BACKEND_PROVIDER === 'supabase';

export const auth: Auth = IS_SUPABASE ? (getSupabaseAuth() as unknown as Auth) : firebaseAuth;
export const db: Firestore = IS_SUPABASE ? (createSupabaseDb() as unknown as Firestore) : firebaseDb;
export { BACKEND_PROVIDER };
