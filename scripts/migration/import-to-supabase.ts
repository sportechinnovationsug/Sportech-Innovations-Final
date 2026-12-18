#!/usr/bin/env -S npx tsx
/**
 * Step 2 of the data migration: load a Firebase export into Supabase.
 *
 *   npx tsx scripts/migration/import-to-supabase.ts [--in ./migration-data] [--dry-run] [--only platform]
 *
 *   --only platform   load ONLY the public Sportech Innovations content (page text,
 *                     branding, menu, services, newsroom, company pages, logos).
 *                     No accounts, no Education/Podcast/Shop data, no enquiries.
 *
 * Server-only environment (never VITE_ variables, never committed):
 *   SUPABASE_URL                  https://<project-ref>.supabase.co
 *   SUPABASE_SECRET_KEY           secret key (sb_secret_...) or legacy service_role key
 *   FIREBASE_HASH_SIGNER_KEY      \
 *   FIREBASE_HASH_SALT_SEPARATOR   | Firebase Console > Authentication > Users > (⋮) Password hash parameters
 *   FIREBASE_HASH_ROUNDS           |  (lets users keep their current passwords)
 *   FIREBASE_HASH_MEM_COST        /
 *
 * Behaviour:
 *   * Safe to re-run: auth users are matched by email, rows are upserted by id.
 *   * Every Firebase uid is kept as profiles.app_uid, so enrolments, orders,
 *     certificates (and their signed fingerprints) still point at the same person.
 *   * Email/password users keep their password (Firebase scrypt hash import).
 *     Google users sign in with Google as before; Supabase links them by email.
 *   * TOTP authenticator secrets cannot be exported from Firebase: those users
 *     re-enrol two-step verification after their first sign-in.
 *   * Writes uid-map.json and import-report.json next to the export.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { createClient } from '@supabase/supabase-js';
import { resolveCollection, type TableSpec } from '../../src/backend/supabase/tables';
import { toRow } from '../../src/backend/supabase/mapper';

interface ExportedDoc {
  path: string[];
  id: string;
  data: Record<string, unknown>;
}

interface ExportedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL: string | null;
  disabled: boolean;
  providers: string[];
  passwordHash: string | null;
  passwordSalt: string | null;
  mfaFactors: string[];
}

const args = process.argv.slice(2);
const inIndex = args.indexOf('--in');
const inDir = path.resolve(inIndex >= 0 && args[inIndex + 1] ? args[inIndex + 1] : 'migration-data');
const dryRun = args.includes('--dry-run');
const onlyIndex = args.indexOf('--only');
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : '';
/** Public parent-platform content: safe to move on its own (no accounts involved). */
const PLATFORM_COLLECTIONS = new Set([
  'site_content',
  'site_branding',
  'partner_logos',
  'sport_logos',
  'innovations_nav',
  'innovations_services',
  'news_categories',
  'news_articles',
  'company_categories',
  'company_entries',
]);
if (only && only !== 'platform') {
  console.error('--only accepts: platform');
  process.exit(1);
}

const url = process.env.SUPABASE_URL || '';
const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!url || !secret) {
  console.error('Set SUPABASE_URL and SUPABASE_SECRET_KEY (server-only). See docs/SUPABASE_MIGRATION.md.');
  process.exit(1);
}
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

const hash = {
  signerKey: process.env.FIREBASE_HASH_SIGNER_KEY || '',
  saltSeparator: process.env.FIREBASE_HASH_SALT_SEPARATOR || '',
  rounds: process.env.FIREBASE_HASH_ROUNDS || '',
  memCost: process.env.FIREBASE_HASH_MEM_COST || '',
};
const canImportPasswords = Boolean(hash.signerKey && hash.rounds && hash.memCost);

/** Supabase Auth's Firebase scrypt format (verified against GoTrue in this repo's tests). */
function firebaseScryptHash(user: ExportedUser): string | undefined {
  if (!canImportPasswords || !user.passwordHash || !user.passwordSalt) return undefined;
  const ss = hash.saltSeparator ? `,ss=${hash.saltSeparator}` : '';
  return `$fbscrypt$v=1,n=${hash.memCost},r=${hash.rounds},p=1${ss},sk=${hash.signerKey}$${user.passwordSalt}$${user.passwordHash}`;
}

const report = {
  startedAt: new Date().toISOString(),
  dryRun,
  users: { created: 0, existing: 0, withPassword: 0, skippedNoEmail: [] as string[], mfaReenrol: [] as string[] },
  tables: {} as Record<string, { rows: number; failed: number }>,
  errors: [] as string[],
  droppedFields: {} as Record<string, string[]>,
};

// ---------------------------------------------------------------- users
async function existingUsersByEmail(): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (let page = 1; ; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) if (u.email) map.set(u.email.toLowerCase(), u.id);
    if (data.users.length < 1000) break;
  }
  return map;
}

async function importUsers(users: ExportedUser[]): Promise<Map<string, string>> {
  const mapFile = path.join(inDir, 'uid-map.json');
  const uidMap = new Map<string, string>(
    fs.existsSync(mapFile) ? Object.entries(JSON.parse(fs.readFileSync(mapFile, 'utf8'))) : []
  );
  const byEmail = dryRun ? new Map<string, string>() : await existingUsersByEmail();

  for (const user of users) {
    if (user.mfaFactors.length) report.users.mfaReenrol.push(user.uid);
    if (!user.email) {
      report.users.skippedNoEmail.push(user.uid);
      continue;
    }
    const known = uidMap.get(user.uid) || byEmail.get(user.email.toLowerCase());
    if (known) {
      uidMap.set(user.uid, known);
      report.users.existing += 1;
      continue;
    }
    const passwordHash = firebaseScryptHash(user);
    if (passwordHash) report.users.withPassword += 1;
    if (dryRun) {
      uidMap.set(user.uid, `dry-run-${user.uid}`);
      report.users.created += 1;
      continue;
    }
    const { data, error } = await admin.auth.admin.createUser({
      email: user.email,
      email_confirm: user.emailVerified,
      ...(passwordHash ? { password_hash: passwordHash } : {}),
      user_metadata: { display_name: user.displayName, avatar_url: user.photoURL },
      app_metadata: { legacy_firebase_uid: user.uid, legacy_providers: user.providers },
      ...(user.disabled ? { ban_duration: '876000h' } : {}),
    } as Parameters<typeof admin.auth.admin.createUser>[0]);
    if (error || !data.user) {
      report.errors.push(`auth user ${user.uid}: ${error?.message}`);
      continue;
    }
    uidMap.set(user.uid, data.user.id);
    report.users.created += 1;
  }
  if (!dryRun) fs.writeFileSync(mapFile, JSON.stringify(Object.fromEntries(uidMap), null, 2));
  return uidMap;
}

// ---------------------------------------------------------------- documents
async function* readDocs(): AsyncGenerator<ExportedDoc> {
  const rl = readline.createInterface({ input: fs.createReadStream(path.join(inDir, 'firestore.ndjson')) });
  for await (const line of rl) if (line.trim()) yield JSON.parse(line) as ExportedDoc;
}

function conflictTarget(spec: TableSpec): string {
  return spec.parentColumn ? `${spec.parentColumn},${spec.idColumn}` : spec.idColumn;
}

async function flush(spec: TableSpec, rows: Record<string, unknown>[]): Promise<void> {
  const stats = (report.tables[spec.table] ||= { rows: 0, failed: 0 });
  if (!rows.length) return;
  if (dryRun) {
    stats.rows += rows.length;
    return;
  }
  const { error } = await admin.from(spec.table).upsert(rows, { onConflict: conflictTarget(spec) });
  if (!error) {
    stats.rows += rows.length;
    return;
  }
  // Retry one by one so a single bad document does not block the rest.
  for (const row of rows) {
    const { error: rowError } = await admin.from(spec.table).upsert(row, { onConflict: conflictTarget(spec) });
    if (rowError) {
      stats.failed += 1;
      report.errors.push(`${spec.table}/${String(row[spec.idColumn])}: ${rowError.message}`);
    } else {
      stats.rows += 1;
    }
  }
}

async function importDocuments(uidMap: Map<string, string>): Promise<void> {
  // Parents first (top-level), then subcollections, because of foreign keys.
  for (const pass of [1, 3]) {
    const buffers = new Map<string, { spec: TableSpec; rows: Record<string, unknown>[] }>();
    for await (const doc of readDocs()) {
      if (doc.path.length !== pass) continue;
      if (only === 'platform' && !PLATFORM_COLLECTIONS.has(doc.path[0])) continue;
      let resolved;
      try {
        resolved = resolveCollection(doc.path);
      } catch (err) {
        report.errors.push(`skipped ${doc.path.join('/')}/${doc.id}: ${(err as Error).message}`);
        continue;
      }
      const { spec, parentId } = resolved;
      const { row, droppedKeys } = toRow(spec, doc.data, { id: doc.id, parentId });
      if (droppedKeys.length) {
        const list = (report.droppedFields[spec.table] ||= []);
        for (const k of droppedKeys) if (!list.includes(k)) list.push(k);
      }
      if (spec.table === 'profiles') {
        const authId = uidMap.get(doc.id);
        if (!authId) {
          report.errors.push(`profile ${doc.id}: no matching auth user (no email?) - skipped`);
          continue;
        }
        row.id = authId;
        row.app_uid = doc.id;
        row.legacy_firebase_uid = doc.id;
      }
      const bucket = buffers.get(spec.table) || { spec, rows: [] };
      bucket.rows.push(row);
      buffers.set(spec.table, bucket);
      if (bucket.rows.length >= 500) {
        await flush(spec, bucket.rows);
        bucket.rows = [];
      }
    }
    for (const { spec, rows } of buffers.values()) await flush(spec, rows);
  }
}

// ---------------------------------------------------------------- main
let uidMap = new Map<string, string>();
if (only === 'platform') {
  console.log(`${dryRun ? '[dry run] ' : ''}Importing platform content only into ${url} (no accounts) ...`);
} else {
  const users: ExportedUser[] = JSON.parse(fs.readFileSync(path.join(inDir, 'auth-users.json'), 'utf8'));
  console.log(`${dryRun ? '[dry run] ' : ''}Importing ${users.length} users into ${url} ...`);
  if (!canImportPasswords) {
    console.warn('Password hash parameters not set: email/password users will need "Forgot password".');
  }
  uidMap = await importUsers(users);
}
console.log('Importing documents ...');
await importDocuments(uidMap);

fs.writeFileSync(path.join(inDir, 'import-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ users: { ...report.users, skippedNoEmail: report.users.skippedNoEmail.length, mfaReenrol: report.users.mfaReenrol.length }, tables: report.tables, errors: report.errors.length }, null, 2));
if (report.errors.length) {
  console.error(`\n${report.errors.length} problem(s); see ${path.join(inDir, 'import-report.json')}`);
  process.exitCode = 2;
}
