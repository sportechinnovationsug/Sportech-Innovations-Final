/**
 * Firestore-compatible API that runs on either backend.
 *
 * App code imports `doc`, `getDoc`, `setDoc`, `query`, `onSnapshot`, ... from
 * here instead of 'firebase/firestore'. With VITE_BACKEND_PROVIDER=firebase
 * (the default) every export IS the Firebase function, so behaviour is
 * unchanged. With VITE_BACKEND_PROVIDER=supabase the same calls are served by
 * the Supabase data layer (src/backend/supabase/repository.ts), protected by
 * Row Level Security.
 *
 * Only the subset of the Firestore API that this app uses is implemented.
 */
import type * as fs from 'firebase/firestore';
import { BACKEND_PROVIDER } from '../supabase/client';
import * as repo from '../supabase/repository';
import { resolveCollection } from '../supabase/tables';
import { toAppError } from '../supabase/errors';
import { currentAuthUserId, currentAppUid } from './session';

const IS_SUPABASE = BACKEND_PROVIDER === 'supabase';

// ---------------------------------------------------------------------------
// Supabase-side reference and snapshot objects
// ---------------------------------------------------------------------------
const DB_MARKER = '__sportechSupabaseDb';

export interface SbDb {
  [DB_MARKER]: true;
  type: 'firestore';
}

export function createSupabaseDb(): SbDb {
  return { [DB_MARKER]: true, type: 'firestore' };
}

class SbCollectionRef {
  readonly type = 'collection';
  constructor(readonly segments: string[]) {}
  get id(): string {
    return this.segments[this.segments.length - 1];
  }
  get path(): string {
    return this.segments.join('/');
  }
}

class SbDocRef {
  readonly type = 'document';
  constructor(readonly collectionSegments: string[], readonly id: string) {}
  get parent(): SbCollectionRef {
    return new SbCollectionRef(this.collectionSegments);
  }
  get path(): string {
    return [...this.collectionSegments, this.id].join('/');
  }
}

interface SbQuery {
  type: 'query';
  collection: SbCollectionRef;
  where: repo.WhereClause[];
  orderBy: { field: string; direction?: 'asc' | 'desc' }[];
  limit?: number;
}

type QueryConstraint =
  | { kind: 'where'; clause: repo.WhereClause }
  | { kind: 'orderBy'; field: string; direction?: 'asc' | 'desc' }
  | { kind: 'limit'; count: number };

class SbDocSnapshot {
  constructor(readonly ref: SbDocRef, private readonly payload: Record<string, unknown> | null) {}
  get id(): string {
    return this.ref.id;
  }
  exists(): boolean {
    return this.payload !== null;
  }
  data(): Record<string, unknown> | undefined {
    return this.payload ? { ...this.payload } : undefined;
  }
  get(field: string): unknown {
    return this.payload ? this.payload[field] : undefined;
  }
}

class SbQuerySnapshot {
  constructor(readonly docs: SbDocSnapshot[]) {}
  get empty(): boolean {
    return this.docs.length === 0;
  }
  get size(): number {
    return this.docs.length;
  }
  forEach(cb: (d: SbDocSnapshot) => void): void {
    this.docs.forEach(cb);
  }
}

// Sentinels for arrayUnion / arrayRemove
const SENTINEL = '__sportechFieldValue';
interface ArraySentinel {
  [SENTINEL]: 'arrayUnion' | 'arrayRemove';
  values: unknown[];
}
function isArraySentinel(v: unknown): v is ArraySentinel {
  return Boolean(v && typeof v === 'object' && SENTINEL in (v as object));
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function isDb(v: unknown): v is SbDb {
  return Boolean(v && typeof v === 'object' && DB_MARKER in (v as object));
}

function splitPath(parts: string[]): string[] {
  return parts.flatMap((p) => String(p).split('/')).filter((p) => p.length > 0);
}

function idField(collectionSegments: string[]): string | null {
  return resolveCollection(collectionSegments).spec.idField;
}

function wrapDoc(collectionSegments: string[], item: Record<string, unknown>): SbDocSnapshot {
  const field = idField(collectionSegments);
  const id = String((field && item[field]) ?? item.id ?? '');
  return new SbDocSnapshot(new SbDocRef(collectionSegments, id), item);
}

/**
 * Firestore allowed public reads of single documents in a few collections
 * (certificate verification, educator username lookup) without allowing the
 * collection to be listed. In Postgres these are served by functions.
 */
async function publicDocumentFallback(ref: SbDocRef): Promise<Record<string, unknown> | null> {
  const top = ref.collectionSegments.length === 1 ? ref.collectionSegments[0] : null;
  if (top === 'certificates' || top === 'transcripts') {
    const fn = top === 'certificates' ? 'get_public_certificate' : 'get_public_transcript';
    const rows = await repo.callFunction<Record<string, unknown>[] | null>(fn, { p_id: ref.id }).catch(() => null);
    const row = Array.isArray(rows) ? rows[0] : rows;
    if (!row || (row as Record<string, unknown>).id !== ref.id) return null;
    const { fromRow } = await import('../supabase/mapper');
    return fromRow(resolveCollection([top]).spec, row as Record<string, unknown>);
  }
  if (top === 'educator_usernames') {
    const rows = await repo
      .callFunction<Record<string, unknown>[] | Record<string, unknown> | null>('resolve_educator_username', {
        p_username: ref.id,
      })
      .catch(() => null);
    const row = Array.isArray(rows) ? rows[0] : rows;
    if (!row) return null;
    const { fromRow } = await import('../supabase/mapper');
    return fromRow(resolveCollection([top]).spec, row as Record<string, unknown>);
  }
  return null;
}

async function resolveArraySentinels(ref: SbDocRef, data: Record<string, unknown>): Promise<Record<string, unknown>> {
  const keys = Object.keys(data).filter((k) => isArraySentinel(data[k]));
  if (keys.length === 0) return data;
  const current = (await repo.getDocument<Record<string, unknown>>(ref.collectionSegments, ref.id)) || {};
  const out = { ...data };
  for (const key of keys) {
    const sentinel = data[key] as ArraySentinel;
    const existing = Array.isArray(current[key]) ? (current[key] as unknown[]) : [];
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    out[key] =
      sentinel[SENTINEL] === 'arrayUnion'
        ? [...existing, ...sentinel.values.filter((v) => !existing.some((e) => same(e, v)))]
        : existing.filter((e) => !sentinel.values.some((v) => same(e, v)));
  }
  return out;
}

/** profiles rows must be linked to their Supabase Auth user on first insert. */
function authUserIdFor(ref: SbDocRef): string | undefined {
  if (ref.collectionSegments.length !== 1 || ref.collectionSegments[0] !== 'users') return undefined;
  if (ref.id === currentAppUid()) return currentAuthUserId() || undefined;
  // Accounts created in this app (admin creating an educator) use the auth uuid as uid.
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref.id) ? ref.id : undefined;
}

function toQuery(target: SbCollectionRef | SbQuery): SbQuery {
  return target instanceof SbCollectionRef ? { type: 'query', collection: target, where: [], orderBy: [] } : target;
}

// ---------------------------------------------------------------------------
// Supabase implementations
// ---------------------------------------------------------------------------
function sbCollection(parent: SbDb | SbDocRef | SbCollectionRef, ...rest: string[]): SbCollectionRef {
  const base = isDb(parent) ? [] : parent instanceof SbDocRef ? [...parent.collectionSegments, parent.id] : parent.segments;
  const segments = [...base, ...splitPath(rest)];
  if (segments.length % 2 !== 1) throw new Error(`Invalid collection path "${segments.join('/')}"`);
  return new SbCollectionRef(segments);
}

function sbDoc(parent: SbDb | SbCollectionRef | SbDocRef, ...rest: string[]): SbDocRef {
  const base = isDb(parent) ? [] : parent instanceof SbDocRef ? [...parent.collectionSegments, parent.id] : parent.segments;
  const segments = [...base, ...splitPath(rest)];
  if (segments.length % 2 === 1) segments.push(repo.generateDocumentId()); // doc(collectionRef) -> new id
  return new SbDocRef(segments.slice(0, -1), segments[segments.length - 1]);
}

async function sbGetDoc(ref: SbDocRef): Promise<SbDocSnapshot> {
  try {
    let item = await repo.getDocument<Record<string, unknown>>(ref.collectionSegments, ref.id);
    if (!item) item = await publicDocumentFallback(ref);
    return new SbDocSnapshot(ref, item);
  } catch (err) {
    throw toAppError(err);
  }
}

async function sbGetDocs(target: SbCollectionRef | SbQuery): Promise<SbQuerySnapshot> {
  const q = toQuery(target);
  try {
    const items = await repo.listDocuments<Record<string, unknown>>(q.collection.segments, {
      where: q.where,
      orderBy: q.orderBy,
      limit: q.limit,
    });
    return new SbQuerySnapshot(items.map((item) => wrapDoc(q.collection.segments, item)));
  } catch (err) {
    throw toAppError(err);
  }
}

async function sbSetDoc(ref: SbDocRef, data: Record<string, unknown>, options?: { merge?: boolean }): Promise<void> {
  const resolved = await resolveArraySentinels(ref, data);
  await repo.setDocument(ref.collectionSegments, ref.id, resolved, {
    merge: Boolean(options?.merge),
    authUserId: authUserIdFor(ref),
  });
}

async function sbUpdateDoc(ref: SbDocRef, data: Record<string, unknown>): Promise<void> {
  const resolved = await resolveArraySentinels(ref, data);
  await repo.updateDocument(ref.collectionSegments, ref.id, resolved);
}

async function sbDeleteDoc(ref: SbDocRef): Promise<void> {
  await repo.deleteDocument(ref.collectionSegments, ref.id);
}

async function sbAddDoc(coll: SbCollectionRef, data: Record<string, unknown>): Promise<SbDocRef> {
  const id = await repo.addDocument(coll.segments, data);
  return new SbDocRef(coll.segments, id);
}

function sbQuery(target: SbCollectionRef | SbQuery, ...constraints: QueryConstraint[]): SbQuery {
  const base = toQuery(target);
  const next: SbQuery = { ...base, where: [...base.where], orderBy: [...base.orderBy] };
  for (const c of constraints) {
    if (c.kind === 'where') next.where.push(c.clause);
    else if (c.kind === 'orderBy') next.orderBy.push({ field: c.field, direction: c.direction });
    else next.limit = c.count;
  }
  return next;
}

function sbWhere(field: string, op: repo.WhereOp, value: unknown): QueryConstraint {
  return { kind: 'where', clause: { field, op, value } };
}

function sbOrderBy(field: string, direction?: 'asc' | 'desc'): QueryConstraint {
  return { kind: 'orderBy', field, direction };
}

function sbLimit(count: number): QueryConstraint {
  return { kind: 'limit', count };
}

function sbOnSnapshot(
  target: SbDocRef | SbCollectionRef | SbQuery,
  ...args: unknown[]
): () => void {
  // Accept (target, next, error) and (target, options, next, error).
  const fns = args.filter((a) => typeof a === 'function') as ((v: unknown) => void)[];
  const [onNext, onError] = fns;
  if (target instanceof SbDocRef) {
    return repo.subscribeDocument<Record<string, unknown>>(
      target.collectionSegments,
      target.id,
      (item) => onNext?.(new SbDocSnapshot(target, item)),
      (err) => onError?.(err)
    );
  }
  const q = toQuery(target);
  return repo.subscribeCollection<Record<string, unknown>>(
    q.collection.segments,
    { where: q.where, orderBy: q.orderBy, limit: q.limit },
    (items) => onNext?.(new SbQuerySnapshot(items.map((item) => wrapDoc(q.collection.segments, item)))),
    (err) => onError?.(err)
  );
}

/** Not atomic on Supabase: operations run in order. Multi-row atomic work belongs in a database function. */
function sbWriteBatch(): {
  set: (ref: SbDocRef, data: Record<string, unknown>, options?: { merge?: boolean }) => unknown;
  update: (ref: SbDocRef, data: Record<string, unknown>) => unknown;
  delete: (ref: SbDocRef) => unknown;
  commit: () => Promise<void>;
} {
  const ops: (() => Promise<void>)[] = [];
  const batch = {
    set(ref: SbDocRef, data: Record<string, unknown>, options?: { merge?: boolean }) {
      ops.push(() => sbSetDoc(ref, data, options));
      return batch;
    },
    update(ref: SbDocRef, data: Record<string, unknown>) {
      ops.push(() => sbUpdateDoc(ref, data));
      return batch;
    },
    delete(ref: SbDocRef) {
      ops.push(() => sbDeleteDoc(ref));
      return batch;
    },
    async commit() {
      for (const op of ops) await op();
    },
  };
  return batch;
}

/** Not atomic on Supabase (see sbWriteBatch). The Shop checkout uses the place_order function instead. */
async function sbRunTransaction<T>(_db: unknown, fn: (tx: unknown) => Promise<T>): Promise<T> {
  const tx = {
    get: (ref: SbDocRef) => sbGetDoc(ref),
    set(ref: SbDocRef, data: Record<string, unknown>, options?: { merge?: boolean }) {
      pending.push(() => sbSetDoc(ref, data, options));
      return tx;
    },
    update(ref: SbDocRef, data: Record<string, unknown>) {
      pending.push(() => sbUpdateDoc(ref, data));
      return tx;
    },
    delete(ref: SbDocRef) {
      pending.push(() => sbDeleteDoc(ref));
      return tx;
    },
  };
  const pending: (() => Promise<void>)[] = [];
  const result = await fn(tx);
  for (const op of pending) await op();
  return result;
}

// ---------------------------------------------------------------------------
// Public exports: Firebase functions, or the Supabase versions above.
// Types stay the Firebase ones so the app's type checking is unchanged.
// ---------------------------------------------------------------------------
type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any

export const doc = (sbDoc) as unknown as typeof fs.doc;
export const collection = (sbCollection) as unknown as typeof fs.collection;
export const getDoc = (sbGetDoc) as unknown as typeof fs.getDoc;
export const getDocFromServer = (sbGetDoc) as unknown as typeof fs.getDocFromServer;
export const getDocs = (sbGetDocs) as unknown as typeof fs.getDocs;
export const getDocsFromServer = (sbGetDocs) as unknown as typeof fs.getDocsFromServer;
export const setDoc = (sbSetDoc as Any) as unknown as typeof fs.setDoc;
export const updateDoc = (sbUpdateDoc as Any) as unknown as typeof fs.updateDoc;
export const deleteDoc = (sbDeleteDoc) as unknown as typeof fs.deleteDoc;
export const addDoc = (sbAddDoc) as unknown as typeof fs.addDoc;
export const query = (sbQuery) as unknown as typeof fs.query;
export const where = (sbWhere) as unknown as typeof fs.where;
export const orderBy = (sbOrderBy) as unknown as typeof fs.orderBy;
export const limit = (sbLimit) as unknown as typeof fs.limit;
export const onSnapshot = (sbOnSnapshot) as unknown as typeof fs.onSnapshot;
export const writeBatch = (sbWriteBatch) as unknown as typeof fs.writeBatch;
export const runTransaction = (sbRunTransaction) as unknown as typeof fs.runTransaction;
export const arrayUnion = ((...values: unknown[]): ArraySentinel => ({
  [SENTINEL]: 'arrayUnion',
  values,
})) as unknown as typeof fs.arrayUnion;
export const arrayRemove = ((...values: unknown[]): ArraySentinel => ({
  [SENTINEL]: 'arrayRemove',
  values,
})) as unknown as typeof fs.arrayRemove;

export type {
  Firestore,
  DocumentReference,
  DocumentSnapshot,
  QuerySnapshot,
  QueryDocumentSnapshot,
  CollectionReference,
  Query,
  Unsubscribe,
  WriteBatch,
  Transaction,
  DocumentData,
} from 'firebase/firestore';
