// Task 9.12: the site runs on Supabase, so messages people see must not mention
// Firebase or Firestore. The owner also asked for plain words without "database". Code names (functions, files, import paths) may keep the old
// names; this test only looks at text inside quotes and text between JSX tags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', 'src');

// Folders and files that are allowed to mention the old names:
// generated files, the Firebase-style compatibility layer, and the archived prototype audit PDF.
const ALLOWED = ['generated/', 'backend/compat/', 'utils/securityReadinessPdf.ts'];

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

const OLD_NAME = /\b(Firebase|Firestore|[Dd]atabases?)\b/;
const QUOTED = /(['"`])((?:\\.|(?!\1).)*?)\1/g;
const JSX_TEXT = />([^<>{}]+)</g;

/** Returns the visible-text problems found in one file's source. */
export function findOldWording(source: string): string[] {
  const found: string[] = [];
  source.split('\n').forEach((rawLine, index) => {
    // Drop an end-of-line comment ("code; // note"), but not "//" inside an address like https://.
    const line = rawLine.replace(/(^|[^:'"`])\s\/\/ .*$/, '$1');
    const trimmed = line.trim();
    if (!OLD_NAME.test(line)) return;
    if (/^(import |export \{|\/\/|\*|\/\*|\{\/\*)/.test(trimmed)) return; // imports and comments
    const pieces: string[] = [];
    for (const m of line.matchAll(QUOTED)) pieces.push(m[2]);
    for (const m of line.matchAll(JSX_TEXT)) pieces.push(m[1]);
    // A JSX line of plain text (no tags on the line) is visible text too.
    if (!/[<>{}=;()]/.test(trimmed) && !/^['"`]/.test(trimmed)) pieces.push(trimmed);
    for (const piece of pieces) {
      if (!OLD_NAME.test(piece)) continue;
      if (/^[./@\w-]+$/.test(piece)) continue; // import path or identifier such as 'firebase/app'
      if (/^(\w+:\s*)?\w+,?$/.test(piece)) continue; // code such as "Database," or "icon: Database,"
      found.push(`line ${index + 1}: ${piece.slice(0, 120)}`);
    }
  });
  return found;
}

test('no visible message in src mentions Firebase, Firestore or database', () => {
  const problems: string[] = [];
  for (const file of sourceFiles(ROOT)) {
    const relative = file.slice(ROOT.length + 1).replace(/\\/g, '/');
    if (ALLOWED.some((allowed) => relative.startsWith(allowed))) continue;
    for (const problem of findOldWording(readFileSync(file, 'utf8'))) {
      problems.push(`${relative} ${problem}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('the checker catches old wording and ignores code names', () => {
  const sample = [
    "import { handleFirestoreError } from '../firebase/errors';",
    "// Firestore used to store this",
    "setError('Failed to save to Cloud Firestore.');",
    '<span>Loading from Firestore...</span>',
    '          Secured with Firebase Auth',
    "const ok = 'Saved.';",
    "toast('Course saved to the database!');",
    'compressImageForFirestore(file, 1000);',
    '  icon: Database,',
    '  audio: 390 * 1024, // inline Firestore audio',
  ].join('\n');
  const found = findOldWording(sample);
  assert.equal(found.length, 4);
  assert.match(found[0], /line 3/);
  assert.match(found[1], /line 4/);
  assert.match(found[2], /line 5/);
  assert.match(found[3], /line 7/);
});

test('admin help links point to Supabase, not the old Firebase console', () => {
  const errors = readFileSync(join(ROOT, 'firebase', 'errors.ts'), 'utf8');
  assert.doesNotMatch(errors, /console\.firebase\.google\.com/);
  assert.doesNotMatch(errors, /ai-studio-applet-webapp/);
  assert.match(errors, /supabase\.com\/dashboard/);
});
