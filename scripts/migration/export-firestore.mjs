#!/usr/bin/env node
/**
 * Step 1 of the data migration: READ-ONLY export from Firebase.
 *
 * Writes, into the output folder (default ./migration-data, git-ignored):
 *   firestore.ndjson   one line per document: {"path":[...collection path],"id":"...","data":{...}}
 *   auth-users.json    Firebase Auth users, including password hashes when available
 *   export-summary.json counts per collection
 *
 * Nothing in Firebase is changed. Run it as often as you like.
 *
 * Requirements:
 *   GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/service-account.json   (keep OUTSIDE the repo)
 *   FIREBASE_PROJECT_ID=<project id>                                          (optional; read from the key)
 *   FIRESTORE_DATABASE_ID=<database id>                                       (optional; default from firebase-applet-config.json)
 *
 *   node scripts/migration/export-firestore.mjs [--out ./migration-data]
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore, Timestamp, DocumentReference, GeoPoint } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const outDir = path.resolve(outIndex >= 0 && args[outIndex + 1] ? args[outIndex + 1] : 'migration-data');

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('Set GOOGLE_APPLICATION_CREDENTIALS to the service-account JSON file (see docs/SUPABASE_MIGRATION.md).');
  process.exit(1);
}

function defaultDatabaseId() {
  if (process.env.FIRESTORE_DATABASE_ID) return process.env.FIRESTORE_DATABASE_ID;
  try {
    const cfg = JSON.parse(fs.readFileSync('firebase-applet-config.json', 'utf8'));
    return cfg.firestoreDatabaseId || '(default)';
  } catch {
    return '(default)';
  }
}

const app = initializeApp({ credential: applicationDefault(), projectId: process.env.FIREBASE_PROJECT_ID || undefined });
const databaseId = defaultDatabaseId();
const db = databaseId === '(default)' ? getFirestore(app) : getFirestore(app, databaseId);

/** Convert Firestore values into plain JSON (Timestamps -> ISO strings). */
function plain(value) {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (value instanceof DocumentReference) return value.path;
  if (value instanceof GeoPoint) return { latitude: value.latitude, longitude: value.longitude };
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return Buffer.from(value).toString('base64');
  if (Array.isArray(value)) return value.map(plain);
  if (typeof value === 'object') {
    if (typeof value.toBase64 === 'function') return value.toBase64(); // Firestore Bytes
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  }
  return value;
}

fs.mkdirSync(outDir, { recursive: true });
const docsFile = fs.createWriteStream(path.join(outDir, 'firestore.ndjson'));
const counts = {};

async function exportCollection(ref, segments) {
  const key = segments.filter((_, i) => i % 2 === 0).join('/');
  const snap = await ref.get();
  for (const doc of snap.docs) {
    docsFile.write(JSON.stringify({ path: segments, id: doc.id, data: plain(doc.data()) }) + '\n');
    counts[key] = (counts[key] || 0) + 1;
    for (const sub of await doc.ref.listCollections()) {
      await exportCollection(sub, [...segments, doc.id, sub.id]);
    }
  }
}

console.log(`Exporting Firestore database "${databaseId}" ...`);
for (const col of await db.listCollections()) {
  await exportCollection(col, [col.id]);
  console.log(`  ${col.id}: ${counts[col.id] || 0}`);
}
await new Promise((resolve) => docsFile.end(resolve));

console.log('Exporting Firebase Auth users ...');
const users = [];
let pageToken;
do {
  const page = await getAuth(app).listUsers(1000, pageToken);
  for (const u of page.users) {
    users.push({
      uid: u.uid,
      email: u.email || null,
      emailVerified: u.emailVerified,
      displayName: u.displayName || null,
      photoURL: u.photoURL || null,
      phoneNumber: u.phoneNumber || null,
      disabled: u.disabled,
      providers: u.providerData.map((p) => p.providerId),
      passwordHash: u.passwordHash || null,
      passwordSalt: u.passwordSalt || null,
      mfaFactors: (u.multiFactor?.enrolledFactors || []).map((f) => f.factorId),
      createdAt: u.metadata.creationTime ? new Date(u.metadata.creationTime).toISOString() : null,
      lastSignInAt: u.metadata.lastSignInTime ? new Date(u.metadata.lastSignInTime).toISOString() : null,
    });
  }
  pageToken = page.pageToken;
} while (pageToken);
fs.writeFileSync(path.join(outDir, 'auth-users.json'), JSON.stringify(users, null, 2));

const withHash = users.filter((u) => u.passwordHash).length;
const summary = { exportedAt: new Date().toISOString(), databaseId, collections: counts, authUsers: users.length, usersWithPasswordHash: withHash };
fs.writeFileSync(path.join(outDir, 'export-summary.json'), JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (users.some((u) => u.providers.includes('password')) && withHash === 0) {
  console.warn('\nNo password hashes were returned. The service account needs the "Firebase Authentication Admin" role;'
    + ' otherwise email/password users will have to use "Forgot password" after the move.');
}
console.log(`\nDone. Files are in ${outDir} — this folder contains personal data: keep it private and delete it after the import.`);
