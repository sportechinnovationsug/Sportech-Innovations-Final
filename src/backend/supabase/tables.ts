/**
 * Firestore collection path -> Supabase table registry.
 *
 * A collection path is the list of segments the Firestore code used:
 *   ['courses']                                  -> courses
 *   ['courses', courseId, 'lessons']             -> lessons (parent column course_id)
 *   ['live_sessions', sessionId, 'participants'] -> live_session_participants
 *
 * `idColumn` is the column that holds the Firestore document id.
 * `idField` is the object key that carries that id inside app objects.
 */
export interface TableSpec {
  table: string;
  /** Column holding the document id (default `id`). */
  idColumn: string;
  /** App object key mirrored from the id column (default `id`). Null = not mirrored. */
  idField: string | null;
  /** For subcollections: column referencing the parent document id. */
  parentColumn?: string;
  /** App object key that also carries the parent id (e.g. lessons.courseId). */
  parentField?: string;
  /** Columns never returned to the app (internal bookkeeping). */
  hiddenColumns?: readonly string[];
  /** App keys renamed to a differently named column. */
  keyAliases?: Readonly<Record<string, string>>;
  /** Whether unknown keys may be kept in the `extra` jsonb column. */
  hasExtra: boolean;
}

const spec = (table: string, overrides: Partial<TableSpec> = {}): TableSpec => ({
  table,
  idColumn: 'id',
  idField: 'id',
  hasExtra: true,
  ...overrides,
});

/** Top-level collections. */
export const COLLECTIONS: Readonly<Record<string, TableSpec>> = {
  users: spec('profiles', {
    idColumn: 'app_uid',
    idField: 'uid',
    hiddenColumns: ['id', 'legacy_firebase_uid'],
    keyAliases: { uid: 'app_uid' },
  }),
  admins: spec('admins'),
  educators: spec('educators'),
  educator_usernames: spec('educator_usernames', { idColumn: 'username', idField: 'username', hasExtra: false }),
  services: spec('services'),
  sports: spec('sports'),
  categories: spec('categories'),
  courses: spec('courses'),
  learning_materials: spec('learning_materials'),
  submissions: spec('submissions'),
  enrolments: spec('enrolments'),
  progress: spec('progress'),
  course_interactions: spec('course_interactions'),
  course_suggestions: spec('course_suggestions'),
  live_sessions: spec('live_sessions'),
  certificates: spec('certificates'),
  transcripts: spec('transcripts'),
  sportech_talks: spec('sportech_talks'),
  sportech_talk_showcase: spec('sportech_talk_showcase'),
  products: spec('products'),
  orders: spec('orders'),
  pickup_locations: spec('pickup_locations'),
  enquiries: spec('enquiries', { hasExtra: false }),
  error_reports: spec('error_reports', { hasExtra: false }),
  site_content: spec('site_content', { idColumn: 'page_id', idField: 'pageId', hasExtra: false }),
  site_branding: spec('site_branding', { hasExtra: false }),
  partner_logos: spec('partner_logos', { hasExtra: false }),
  sport_logos: spec('sport_logos', { hasExtra: false }),
  innovations_nav: spec('innovations_nav', { hasExtra: false }),
  innovations_services: spec('innovations_services', { hasExtra: false }),
  news_categories: spec('news_categories', { hasExtra: false }),
  news_articles: spec('news_articles', { hasExtra: false }),
  company_categories: spec('company_categories', { hasExtra: false }),
  company_entries: spec('company_entries', { hasExtra: false }),
};

/** Subcollections, keyed by `${parentCollection}/${subcollection}`. */
export const SUBCOLLECTIONS: Readonly<Record<string, TableSpec>> = {
  'courses/lessons': spec('lessons', { parentColumn: 'course_id', parentField: 'courseId' }),
  'live_sessions/messages': spec('live_session_messages', { parentColumn: 'session_id', parentField: 'sessionId' }),
  'live_sessions/participants': spec('live_session_participants', {
    idColumn: 'user_id',
    idField: 'userId',
    parentColumn: 'session_id',
  }),
  'live_sessions/rtc_peers': spec('live_session_rtc_peers', {
    idColumn: 'viewer_id',
    idField: 'viewerId',
    parentColumn: 'session_id',
  }),
  'sportech_talks/messages': spec('sportech_talk_messages', {
    parentColumn: 'talk_id',
    parentField: 'talkId',
    hasExtra: false,
  }),
  'certificates/verifications': spec('certificate_verifications', {
    parentColumn: 'cert_id',
    parentField: 'certId',
    hasExtra: false,
  }),
  'transcripts/verifications': spec('transcript_verifications', {
    parentColumn: 'transcript_id',
    parentField: 'transcriptId',
    hasExtra: false,
  }),
};

export interface ResolvedPath {
  spec: TableSpec;
  parentId?: string;
}

/**
 * Resolve a Firestore-style collection path (odd number of segments).
 * Throws for unknown collections so mistakes surface immediately.
 */
export function resolveCollection(segments: readonly string[]): ResolvedPath {
  if (segments.length === 1) {
    const found = COLLECTIONS[segments[0]];
    if (!found) throw new Error(`Unknown collection "${segments[0]}" (no Supabase table mapped).`);
    return { spec: found };
  }
  if (segments.length === 3) {
    const key = `${segments[0]}/${segments[2]}`;
    const found = SUBCOLLECTIONS[key];
    if (!found) throw new Error(`Unknown subcollection "${key}" (no Supabase table mapped).`);
    return { spec: found, parentId: segments[1] };
  }
  throw new Error(`Unsupported collection path "${segments.join('/')}".`);
}
