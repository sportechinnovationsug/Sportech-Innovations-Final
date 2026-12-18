/**
 * Converts between app objects (camelCase, Firestore-shaped) and table rows
 * (snake_case columns + `extra` jsonb for keys that are not columns yet).
 *
 * Only top-level keys are renamed. Nested objects/arrays (lesson topics,
 * page content, quiz data, ...) are stored as jsonb exactly as the app
 * builds them, so their shape never changes.
 */
import { TABLE_COLUMNS, TIMESTAMP_COLUMNS } from './columns.generated';
import type { TableSpec } from './tables';

/** Top-level keys whose snake_case form cannot be derived mechanically. */
const CAMEL_EXCEPTIONS: Readonly<Record<string, string>> = {
  photo_url: 'photoURL',
};

export function toSnakeCase(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

export function toCamelCase(column: string): string {
  const exception = CAMEL_EXCEPTIONS[column];
  if (exception) return exception;
  return column.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
}

const columnSetCache = new Map<string, Set<string>>();
function columnSet(table: string): Set<string> {
  let set = columnSetCache.get(table);
  if (!set) {
    const cols = TABLE_COLUMNS[table];
    if (!cols) throw new Error(`Table "${table}" is missing from columns.generated.ts.`);
    set = new Set(cols);
    columnSetCache.set(table, set);
  }
  return set;
}

export function columnsOf(table: string): readonly string[] {
  return TABLE_COLUMNS[table] || [];
}

export function columnForKey(spec: TableSpec, key: string): string | null {
  const alias = spec.keyAliases?.[key];
  const column = alias || toSnakeCase(key);
  return columnSet(spec.table).has(column) ? column : null;
}

function isPlainValue(value: unknown): boolean {
  return value !== undefined && typeof value !== 'function';
}

export interface ToRowOptions {
  /** Document id (Firestore doc id). */
  id?: string;
  /** Parent document id for subcollections. */
  parentId?: string;
  /** For a full replace (setDoc without merge): null every column not provided. */
  replace?: boolean;
}

export interface MappedRow {
  row: Record<string, unknown>;
  /** Keys that had no column and no `extra` to fall back on. */
  droppedKeys: string[];
}

export function toRow(spec: TableSpec, data: Record<string, unknown>, opts: ToRowOptions = {}): MappedRow {
  const cols = columnSet(spec.table);
  const row: Record<string, unknown> = {};
  const extra: Record<string, unknown> = {};
  const droppedKeys: string[] = [];
  const hidden = new Set(spec.hiddenColumns || []);

  for (const [key, value] of Object.entries(data || {})) {
    if (!isPlainValue(value)) continue;
    const column = columnForKey(spec, key);
    if (column && !hidden.has(column)) {
      row[column] = value;
    } else if (column === 'id' && spec.idColumn !== 'id') {
      // e.g. profiles.id is the auth uuid; never taken from app objects
      continue;
    } else if (spec.hasExtra) {
      extra[key] = value;
    } else {
      droppedKeys.push(key);
    }
  }

  if (opts.id !== undefined) row[spec.idColumn] = opts.id;
  if (opts.parentId !== undefined && spec.parentColumn) row[spec.parentColumn] = opts.parentId;

  if (spec.hasExtra && cols.has('extra') && (Object.keys(extra).length > 0 || opts.replace)) {
    row.extra = extra;
  }

  if (opts.replace) {
    for (const column of cols) {
      if (column in row || hidden.has(column)) continue;
      if (column === 'created_at') continue; // keep server default
      row[column] = null;
    }
  }

  return { row, droppedKeys };
}

function normaliseTimestamp(value: unknown): unknown {
  if (typeof value !== 'string' || !value) return value;
  const time = Date.parse(value);
  return Number.isNaN(time) ? value : new Date(time).toISOString();
}

/**
 * Row -> app object. Null columns are omitted (Firestore documents simply
 * did not have those fields), `extra` keys are spread back on top level,
 * and timestamptz columns become `toISOString()` strings again.
 */
export function fromRow<T = Record<string, unknown>>(spec: TableSpec, row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  const hidden = new Set(spec.hiddenColumns || []);
  const timestampCols = new Set(TIMESTAMP_COLUMNS[spec.table] || []);
  const extra = (row.extra && typeof row.extra === 'object' ? row.extra : {}) as Record<string, unknown>;

  for (const [key, value] of Object.entries(extra)) {
    if (value !== null && value !== undefined) out[key] = value;
  }

  for (const [column, value] of Object.entries(row)) {
    if (column === 'extra' || hidden.has(column)) continue;
    if (value === null || value === undefined) continue;
    const aliasKey = spec.keyAliases
      ? Object.keys(spec.keyAliases).find((k) => spec.keyAliases![k] === column)
      : undefined;
    const key = aliasKey || toCamelCase(column);
    out[key] = timestampCols.has(column) ? normaliseTimestamp(value) : value;
  }

  if (spec.idField && row[spec.idColumn] !== undefined && out[spec.idField] === undefined) {
    out[spec.idField] = row[spec.idColumn];
  }
  if (spec.parentField && spec.parentColumn && row[spec.parentColumn] !== undefined && out[spec.parentField] === undefined) {
    out[spec.parentField] = row[spec.parentColumn];
  }
  return out as T;
}
