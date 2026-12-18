import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { COLLECTIONS, SUBCOLLECTIONS, resolveCollection } from '../src/backend/supabase/tables';
import { columnForKey, fromRow, toCamelCase, toRow, toSnakeCase } from '../src/backend/supabase/mapper';
import { TABLE_COLUMNS } from '../src/backend/supabase/columns.generated';

const ROOT = process.cwd();
const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const types = fs.readFileSync(path.join(ROOT, 'src/types/index.ts'), 'utf8');

/** Firestore validator function -> collection path it protects. */
const RULE_VALIDATORS: Record<string, string[]> = {
  isValidAdminRecord: ['admins'],
  isValidEducatorUsernameRecord: ['educator_usernames'],
  isValidPartnerLogo: ['partner_logos'],
  isValidSportLogo: ['sport_logos'],
  isValidSiteContent: ['site_content'],
  isValidSiteBranding: ['site_branding'],
  isValidErrorReport: ['error_reports'],
  isValidSportechTalk: ['sportech_talks'],
  isValidTalkMessage: ['sportech_talks', 'x', 'messages'],
  isValidTalkShowcaseItem: ['sportech_talk_showcase'],
  isValidCertificate: ['certificates'],
  isValidCertificateVerificationLog: ['certificates', 'x', 'verifications'],
  isValidTranscript: ['transcripts'],
  isValidTranscriptVerificationLog: ['transcripts', 'x', 'verifications'],
  isValidInnovationsNavItem: ['innovations_nav'],
  isValidInnovationsServiceItem: ['innovations_services'],
  isValidNewsCategory: ['news_categories'],
  isValidNewsArticle: ['news_articles'],
  isValidCompanyCategory: ['company_categories'],
  isValidCompanyEntry: ['company_entries'],
  isValidShopProduct: ['products'],
  isValidShopOrder: ['orders'],
  isValidPickupLocation: ['pickup_locations'],
};

function hasOnlyFields(fnName: string): string[] {
  const match = rules.match(new RegExp(`function ${fnName}\\([^)]*\\)\\s*\\{([\\s\\S]*?)\\n    \\}`));
  assert.ok(match, `validator ${fnName} not found in firestore.rules`);
  const list = match![1].match(/hasOnly\(\[([\s\S]*?)\]\)/);
  assert.ok(list, `validator ${fnName} has no hasOnly list`);
  return [...list![1].matchAll(/'([A-Za-z0-9_]+)'/g)].map((m) => m[1]);
}

/** Field names of an interface in src/types/index.ts, following `extends`. */
function interfaceFields(name: string, seen = new Set<string>()): string[] {
  if (seen.has(name)) return [];
  seen.add(name);
  const match = types.match(new RegExp(`export interface ${name}(?:<[^>]*>)?(?: extends ([^{]+))?\\s*\\{([\\s\\S]*?)\\n\\}`));
  assert.ok(match, `interface ${name} not found`);
  const own: string[] = [];
  let depth = 0;
  for (const line of match![2].split('\n')) {
    if (depth === 0) {
      const field = line.match(/^\s{2}([A-Za-z0-9_]+)\??:/);
      if (field) own.push(field[1]);
    }
    depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
  }
  const parents = (match![1] || '')
    .split(',')
    .map((p) => p.trim().match(/^(?:Omit<)?([A-Za-z0-9_]+)/)?.[1])
    .filter((p): p is string => Boolean(p));
  return [...own, ...parents.flatMap((p) => interfaceFields(p, seen))];
}

/** Interfaces for collections whose Firestore rules had no hasOnly list. */
const TYPE_COLLECTIONS: Record<string, string[]> = {
  UserProfile: ['users'],
  EducatorAccount: ['educators'],
  Service: ['services'],
  Sport: ['sports'],
  CourseCategory: ['categories'],
  Course: ['courses'],
  Lesson: ['courses', 'x', 'lessons'],
  LearningMaterial: ['learning_materials'],
  Submission: ['submissions'],
  Enrolment: ['enrolments'],
  Progress: ['progress'],
  Enquiry: ['enquiries'],
  CourseInteraction: ['course_interactions'],
  CourseSuggestion: ['course_suggestions'],
  LiveLectureSession: ['live_sessions'],
  LiveLectureMessage: ['live_sessions', 'x', 'messages'],
  LiveLectureParticipant: ['live_sessions', 'x', 'participants'],
  WebRtcPeerSignal: ['live_sessions', 'x', 'rtc_peers'],
  ShopProduct: ['products'],
  ShopOrder: ['orders'],
  PickupLocation: ['pickup_locations'],
};

test('every table in the registry exists in the generated schema', () => {
  for (const spec of [...Object.values(COLLECTIONS), ...Object.values(SUBCOLLECTIONS)]) {
    assert.ok(TABLE_COLUMNS[spec.table], `table ${spec.table} missing from columns.generated.ts`);
    assert.ok(TABLE_COLUMNS[spec.table].includes(spec.idColumn), `${spec.table}.${spec.idColumn} missing`);
    if (spec.parentColumn) {
      assert.ok(TABLE_COLUMNS[spec.table].includes(spec.parentColumn), `${spec.table}.${spec.parentColumn} missing`);
    }
  }
});

test('every field allowed by firestore.rules has a Supabase column', () => {
  const missing: string[] = [];
  for (const [fn, collectionPath] of Object.entries(RULE_VALIDATORS)) {
    const { spec } = resolveCollection(collectionPath);
    for (const field of hasOnlyFields(fn)) {
      if (field === spec.idField || field === spec.parentField) continue;
      if (!columnForKey(spec, field)) missing.push(`${spec.table}.${field}`);
    }
  }
  assert.deepEqual(missing, [], `fields without a column: ${missing.join(', ')}`);
});

test('every field of the app data types has a Supabase column', () => {
  const missing: string[] = [];
  for (const [iface, collectionPath] of Object.entries(TYPE_COLLECTIONS)) {
    const { spec } = resolveCollection(collectionPath);
    for (const field of interfaceFields(iface)) {
      if (field === spec.idField || field === spec.parentField || field === 'id') continue;
      if (!columnForKey(spec, field)) missing.push(`${spec.table}.${field} (${iface})`);
    }
  }
  assert.deepEqual(missing, [], `fields without a column: ${missing.join(', ')}`);
});

test('camelCase <-> snake_case is lossless for every column', () => {
  for (const [table, cols] of Object.entries(TABLE_COLUMNS)) {
    for (const col of cols) {
      assert.equal(toSnakeCase(toCamelCase(col)), col, `${table}.${col} does not round-trip`);
    }
  }
  assert.equal(toSnakeCase('photoURL'), 'photo_url');
  assert.equal(toCamelCase('photo_url'), 'photoURL');
});

test('profiles map uid <-> app_uid and hide the auth uuid', () => {
  const { spec } = resolveCollection(['users']);
  const { row } = toRow(spec, { uid: 'FbUid1', id: 'ignored', displayName: 'A', photoURL: 'x', custom: 1 });
  assert.equal(row.app_uid, 'FbUid1');
  assert.equal(row.id, undefined);
  assert.equal(row.photo_url, 'x');
  assert.deepEqual(row.extra, { custom: 1 });
  const back = fromRow<Record<string, unknown>>(spec, {
    id: '00000000-0000-0000-0000-000000000001',
    app_uid: 'FbUid1',
    legacy_firebase_uid: 'FbUid1',
    display_name: 'A',
    photo_url: 'x',
    created_at: '2026-01-02T03:04:05.678+00:00',
    extra: { custom: 1 },
  });
  assert.deepEqual(back, {
    custom: 1,
    uid: 'FbUid1',
    displayName: 'A',
    photoURL: 'x',
    createdAt: '2026-01-02T03:04:05.678Z',
  });
});

test('subcollection rows carry the parent id back to the app', () => {
  const { spec, parentId } = resolveCollection(['courses', 'course-1', 'lessons']);
  const { row } = toRow(spec, { title: 'Unit 1', topics: [{ id: 't1' }] }, { id: 'l1', parentId });
  assert.equal(row.course_id, 'course-1');
  assert.deepEqual(row.topics, [{ id: 't1' }]);
  const back = fromRow<Record<string, unknown>>(spec, row);
  assert.equal(back.courseId, 'course-1');
  assert.equal(back.id, 'l1');
});

test('setDoc without merge nulls the columns that were not provided', () => {
  const { spec } = resolveCollection(['courses']);
  const { row } = toRow(spec, { title: 'T', serviceId: 'code-academy' }, { id: 'c1', replace: true });
  assert.equal(row.description, null);
  assert.equal('created_at' in row, false, 'created_at keeps its stored value');
  assert.deepEqual(row.extra, {});
});
