/**
 * Firestore-equivalent data operations on Supabase.
 *
 * The service layer (src/services/*, src/context/AuthContext.tsx) was written
 * against Firestore. These helpers reproduce the exact semantics it relies on,
 * so each service can be switched with minimal, low-risk edits:
 *
 *   Firestore                         Supabase helper
 *   getDoc(doc(db, c, id))            getDocument(['c'], id)
 *   getDocs(query(c, where...))       listDocuments(['c'], { where, orderBy, limit })
 *   setDoc(ref, data)                 setDocument(['c'], id, data)               (full replace)
 *   setDoc(ref, data, {merge:true})   setDocument(['c'], id, data, { merge: true })
 *   updateDoc(ref, patch)             updateDocument(['c'], id, patch)          (throws if missing/denied)
 *   deleteDoc(ref)                    deleteDocument(['c'], id)
 *   addDoc(collection, data)          addDocument(['c'], data)
 *   onSnapshot(collection/query)      subscribeCollection(['c'], options, cb)
 *   onSnapshot(doc)                   subscribeDocument(['c'], id, cb)
 *   subcollections                    ['courses', courseId, 'lessons'] etc.
 *
 * Every error is converted to a Firebase-style code (see errors.ts).
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabase } from './client';
import { fromRow, toRow, columnForKey } from './mapper';
import { resolveCollection, type TableSpec } from './tables';
import { notFound, permissionDenied, toAppError } from './errors';

export type CollectionPath = readonly string[];
export type WhereOp = '==' | '!=' | '<' | '<=' | '>' | '>=' | 'in' | 'not-in' | 'array-contains';

export interface WhereClause {
  field: string;
  op: WhereOp;
  value: unknown;
}

export interface ListOptions {
  where?: WhereClause[];
  orderBy?: { field: string; direction?: 'asc' | 'desc' }[];
  limit?: number;
}

export interface SetOptions {
  merge?: boolean;
  /** profiles only: the Supabase Auth user id that owns the row (required on first insert). */
  authUserId?: string;
}

const FIRESTORE_ID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** Firestore-compatible 20 character auto id. */
export function generateDocumentId(): string {
  const bytes = new Uint8Array(20);
  globalThis.crypto.getRandomValues(bytes);
  let id = '';
  for (const b of bytes) id += FIRESTORE_ID_ALPHABET[b % FIRESTORE_ID_ALPHABET.length];
  return id;
}

function columnOrThrow(spec: TableSpec, field: string): string {
  if (field === spec.idField || field === '__name__') return spec.idColumn;
  const column = columnForKey(spec, field);
  if (!column) {
    throw toAppError({ code: '22P02', message: `Cannot query unknown field "${field}" on ${spec.table}.` });
  }
  return column;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyWhere(query: any, spec: TableSpec, clauses: WhereClause[] = []): any {
  let q = query;
  for (const { field, op, value } of clauses) {
    const column = columnOrThrow(spec, field);
    switch (op) {
      case '==':
        q = value === null ? q.is(column, null) : q.eq(column, value);
        break;
      case '!=':
        q = value === null ? q.not(column, 'is', null) : q.neq(column, value);
        break;
      case '<':
        q = q.lt(column, value);
        break;
      case '<=':
        q = q.lte(column, value);
        break;
      case '>':
        q = q.gt(column, value);
        break;
      case '>=':
        q = q.gte(column, value);
        break;
      case 'in':
        q = q.in(column, (value as unknown[]) || []);
        break;
      case 'not-in':
        q = q.not(column, 'in', `(${((value as unknown[]) || []).map((v) => JSON.stringify(v)).join(',')})`);
        break;
      case 'array-contains':
        q = q.contains(column, Array.isArray(value) ? value : [value]);
        break;
      default:
        throw toAppError({ code: '22P02', message: `Unsupported operator ${String(op)}` });
    }
  }
  return q;
}

export async function getDocument<T = Record<string, unknown>>(
  path: CollectionPath,
  id: string
): Promise<T | null> {
  const { spec, parentId } = resolveCollection(path);
  let q = getSupabase().from(spec.table).select('*').eq(spec.idColumn, id);
  if (parentId !== undefined && spec.parentColumn) q = q.eq(spec.parentColumn, parentId);
  const { data, error } = await q.maybeSingle();
  if (error) throw toAppError(error);
  return data ? fromRow<T>(spec, data) : null;
}

export async function listDocuments<T = Record<string, unknown>>(
  path: CollectionPath,
  options: ListOptions = {}
): Promise<T[]> {
  const { spec, parentId } = resolveCollection(path);
  let q = getSupabase().from(spec.table).select('*');
  if (parentId !== undefined && spec.parentColumn) q = q.eq(spec.parentColumn, parentId);
  q = applyWhere(q, spec, options.where);
  for (const order of options.orderBy || []) {
    q = q.order(columnOrThrow(spec, order.field), { ascending: order.direction !== 'desc' });
  }
  if (options.limit) q = q.limit(options.limit);
  const { data, error } = await q;
  if (error) throw toAppError(error);
  return (data || []).map((row) => fromRow<T>(spec, row));
}

function warnDropped(spec: TableSpec, dropped: string[]): void {
  if (dropped.length > 0 && typeof console !== 'undefined') {
    console.warn(`[supabase] ${spec.table}: ignored fields without a column: ${dropped.join(', ')}`);
  }
}

export async function setDocument(
  path: CollectionPath,
  id: string,
  data: Record<string, unknown>,
  options: SetOptions = {}
): Promise<void> {
  const { spec, parentId } = resolveCollection(path);
  const { row, droppedKeys } = toRow(spec, data, { id, parentId, replace: !options.merge });
  warnDropped(spec, droppedKeys);
  if (spec.table === 'profiles') delete row.id;

  // Firestore setDoc = "create, or overwrite/merge if it exists". A Postgres
  // upsert would check the INSERT policy even for existing rows, so update
  // and insert are done explicitly instead.
  const existing = await getRawRow(spec, id, parentId);
  if (existing) {
    if (options.merge && spec.hasExtra && row.extra && existing.extra && typeof existing.extra === 'object') {
      row.extra = { ...(existing.extra as Record<string, unknown>), ...(row.extra as Record<string, unknown>) };
    }
    delete row[spec.idColumn];
    if (spec.parentColumn) delete row[spec.parentColumn];
    if (Object.keys(row).length === 0) return;
    let q = getSupabase().from(spec.table).update(row).eq(spec.idColumn, id);
    if (parentId !== undefined && spec.parentColumn) q = q.eq(spec.parentColumn, parentId);
    const { data: updated, error } = await q.select(spec.idColumn);
    if (error) throw toAppError(error);
    if (!updated || updated.length === 0) throw permissionDenied();
    return;
  }

  if (spec.table === 'profiles') {
    if (!options.authUserId) throw permissionDenied();
    row.id = options.authUserId;
  }
  const { error } = await getSupabase().from(spec.table).insert(row);
  if (error) {
    // The row exists but this user cannot see it: Firestore reports permission-denied.
    if (error.code === '23505') throw permissionDenied();
    throw toAppError(error);
  }
}

async function getRawRow(spec: TableSpec, id: string, parentId?: string): Promise<Record<string, unknown> | null> {
  let q = getSupabase().from(spec.table).select('*').eq(spec.idColumn, id);
  if (parentId !== undefined && spec.parentColumn) q = q.eq(spec.parentColumn, parentId);
  const { data, error } = await q.maybeSingle();
  if (error) throw toAppError(error);
  return data;
}

export async function updateDocument(
  path: CollectionPath,
  id: string,
  patch: Record<string, unknown>
): Promise<void> {
  const { spec, parentId } = resolveCollection(path);
  const { row, droppedKeys } = toRow(spec, patch);
  warnDropped(spec, droppedKeys);
  delete row[spec.idColumn];
  if (spec.table === 'profiles') delete row.id;

  if (row.extra) {
    const existing = await getRawRow(spec, id, parentId);
    if (existing?.extra && typeof existing.extra === 'object') {
      row.extra = { ...(existing.extra as Record<string, unknown>), ...(row.extra as Record<string, unknown>) };
    }
  }

  let q = getSupabase().from(spec.table).update(row).eq(spec.idColumn, id);
  if (parentId !== undefined && spec.parentColumn) q = q.eq(spec.parentColumn, parentId);
  const { data, error } = await q.select(spec.idColumn);
  if (error) throw toAppError(error);
  if (!data || data.length === 0) {
    // Firestore: updateDoc on a missing doc -> not-found; denied -> permission-denied.
    const visible = await getRawRow(spec, id, parentId).catch(() => null);
    throw visible ? permissionDenied() : notFound(`No document to update: ${spec.table}/${id}`);
  }
}

export async function deleteDocument(path: CollectionPath, id: string): Promise<void> {
  const { spec, parentId } = resolveCollection(path);
  let q = getSupabase().from(spec.table).delete().eq(spec.idColumn, id);
  if (parentId !== undefined && spec.parentColumn) q = q.eq(spec.parentColumn, parentId);
  const { data, error } = await q.select(spec.idColumn);
  if (error) throw toAppError(error);
  if (!data || data.length === 0) {
    // Firestore deletes of missing docs succeed; denied deletes throw.
    const stillVisible = await getRawRow(spec, id, parentId).catch(() => null);
    if (stillVisible) throw permissionDenied();
  }
}

export async function addDocument(path: CollectionPath, data: Record<string, unknown>): Promise<string> {
  const id = generateDocumentId();
  const { spec, parentId } = resolveCollection(path);
  const { row, droppedKeys } = toRow(spec, data, { id, parentId });
  warnDropped(spec, droppedKeys);
  const { error } = await getSupabase().from(spec.table).insert(row);
  if (error) throw toAppError(error);
  return id;
}

/** Call a Postgres function exposed through the API (e.g. place_order). */
export async function callFunction<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await getSupabase().rpc(name, args);
  if (error) throw toAppError(error);
  return data as T;
}

// ---------------------------------------------------------------------
// Realtime (replaces onSnapshot). Strategy: load, then reload whenever
// the table changes. Row Level Security applies to both the reload and
// the change feed, so listeners only ever see what the user may read.
// ---------------------------------------------------------------------
export type Unsubscribe = () => void;

let channelCounter = 0;

function watchTable(
  spec: TableSpec,
  parentId: string | undefined,
  onChange: () => void
): RealtimeChannel {
  const filter = parentId !== undefined && spec.parentColumn ? `${spec.parentColumn}=eq.${parentId}` : undefined;
  channelCounter += 1;
  return getSupabase()
    .channel(`sportech-${spec.table}-${channelCounter}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: spec.table, ...(filter ? { filter } : {}) }, () =>
      onChange()
    )
    .subscribe();
}

export function subscribeCollection<T = Record<string, unknown>>(
  path: CollectionPath,
  options: ListOptions,
  onNext: (items: T[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const { spec, parentId } = resolveCollection(path);
  let active = true;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const load = () => {
    listDocuments<T>(path, options)
      .then((items) => active && onNext(items))
      .catch((err) => active && onError?.(toAppError(err)));
  };
  const scheduleLoad = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(load, 150);
  };

  load();
  const channel = watchTable(spec, parentId, scheduleLoad);
  return () => {
    active = false;
    if (timer) clearTimeout(timer);
    void getSupabase().removeChannel(channel);
  };
}

export function subscribeDocument<T = Record<string, unknown>>(
  path: CollectionPath,
  id: string,
  onNext: (item: T | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const { spec, parentId } = resolveCollection(path);
  let active = true;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const load = () => {
    getDocument<T>(path, id)
      .then((item) => active && onNext(item))
      .catch((err) => active && onError?.(toAppError(err)));
  };
  const scheduleLoad = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(load, 100);
  };

  load();
  const channel = watchTable(spec, parentId, scheduleLoad);
  return () => {
    active = false;
    if (timer) clearTimeout(timer);
    void getSupabase().removeChannel(channel);
  };
}
