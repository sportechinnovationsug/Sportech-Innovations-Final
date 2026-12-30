import { doc, getDocs, deleteDoc, collection, writeBatch } from '../backend/compat/firestore';
import { db } from '../backend/compat/instances';
import { Service, Sport, Course, CourseCategory, Lesson, LearningMaterial, Submission, EducatorAccount } from '../types';
import { handleFirestoreError, OperationType } from './errors';
import { clearAllSportechContentCaches } from '../utils/safeHelpers';

// Core structural platform academy definitions (no pre-seeded courses, sports, categories, or demo accounts)
export const INITIAL_SERVICES: Service[] = [
  {
    id: 'code-academy',
    name: 'Sportech Code Academy',
    slug: 'code-academy',
    tagline: 'Technology & software curriculum academy',
    description: 'Courses, learning materials, and modules added by the Admin Panel appear here.',
    image: '',
    icon: 'Code2',
    publicationStatus: 'published',
    sortOrder: 1,
    features: [],
  },
  {
    id: 'athlete-education',
    name: 'Sportech Athlete Academy',
    slug: 'athlete-education',
    tagline: 'Athlete education & development academy',
    description: 'Courses, learning materials, and modules added by the Admin Panel appear here.',
    image: '',
    icon: 'GraduationCap',
    publicationStatus: 'published',
    sortOrder: 2,
    features: [],
  },
  {
    id: 'coach-education',
    name: 'Sportech Coaches Academy',
    slug: 'coach-education',
    tagline: 'Coaching curriculum & sports education academy',
    description: 'Sports tracks, courses, and coaching modules added by the Admin Panel appear here.',
    image: '',
    icon: 'Trophy',
    publicationStatus: 'published',
    sortOrder: 3,
    features: [],
  },
  {
    id: 'referees-academy',
    name: 'Sportech Referees Academy',
    slug: 'referees-academy',
    tagline: 'Match officiating & referee education academy',
    description: 'Officiating courses, modules, and exams added by the Admin Panel appear here.',
    image: '',
    icon: 'Scale',
    publicationStatus: 'published',
    sortOrder: 4,
    features: [],
  },
];

// Clean slate: No sample sports, categories, courses, lessons, materials, submissions, or demo educators are pre-loaded.
export const INITIAL_SPORTS: Sport[] = [];

export const CORE_CATEGORY_IDS: string[] = [];

export const OBSOLETE_SEED_CATEGORY_IDS = [
  'cat-physics',
  'cat-chemistry',
  'cat-financial-literacy',
  'cat-biology',
  'cat-software-engineering',
  'cat-data-analytics',
  'cat-graphics',
  'cat-laws-of-the-game',
  'cat-var-video-officiating',
  'cat-match-management-fitness',
  'cat-math',
  'cat-technology-and-engineering',
  'cat-sports',
  'cat-science',
  'cat-business',
  'cat-management',
  'cat-humanities-and-arts',
];

export const INITIAL_CATEGORIES: CourseCategory[] = [];

export const INITIAL_COURSES: Course[] = [];

export const INITIAL_LESSONS: Record<string, Lesson[]> = {};

export const INITIAL_MATERIALS: LearningMaterial[] = [];

export const INITIAL_SUBMISSIONS: Submission[] = [];

export const INITIAL_EDUCATORS: EducatorAccount[] = [];

const LEGACY_SEEDED_SPORT_IDS = [
  'football',
  'athletics',
  'netball',
  'basketball',
  'volleyball',
  'rugby',
  'cricket',
  'boxing',
  'handball',
  'swimming',
];

const LEGACY_SEEDED_EDUCATOR_IDS = ['edu_arthur_curriculum', 'edu_grace_coaching'];

const LEGACY_SEEDED_NEWS_IDS = [
  'news-art-2026-admissions',
  'news-art-qr-registry',
  'news-art-code-telemetry',
  'news-art-var-clinic',
  'news-art-podcast-dual-career',
  'news-art-athlete-dual-career',
  'news-art-coaches-10-sports',
  'news-art-school-partnerships',
];

const LEGACY_SEEDED_COMPANY_ENTRY_IDS = [
  'cmp-ent-about-origin',
  'cmp-ent-about-pillars',
  'cmp-ent-lead-founder',
  'cmp-ent-lead-brains-research',
  'cmp-ent-lead-exec-director',
  'cmp-ent-lead-exec-growth',
  'cmp-ent-lead-academics',
  'cmp-ent-lead-media-director',
  'cmp-ent-lead-inst-schools',
  'cmp-ent-lead-inst-federations',
  'cmp-ent-lead-engineering',
  'cmp-ent-lead-tech-systems',
  'cmp-ent-job-engineer',
  'cmp-ent-job-curriculum',
  'cmp-ent-intern-software',
  'cmp-ent-intern-media',
  'cmp-ent-volunteer-clinic',
  'cmp-ent-volunteer-mentor',
  'cmp-ent-press-kit',
  'cmp-ent-press-broadcast',
  'cmp-ent-partner-federations',
  'cmp-ent-partner-investors',
  'cmp-ent-contact-hq',
  'cmp-ent-contact-clinics',
];

const LEGACY_SEEDED_NAV_IDS = [
  'nav-company',
  'nav-our-services',
  'nav-news',
  'nav-membership',
  'nav-join-our-team',
  'nav-events',
  'nav-support-us',
];

const LEGACY_SEEDED_SERVICE_IDS = [
  'svc-sportech-education',
  'svc-sportech-podcast',
  'svc-sportech-shop',
];

const LEGACY_MOCK_PRODUCT_PREFIXES = [
  'prod-fb-',
  'prod-run-',
  'prod-bb-',
  'prod-gym-',
  'prod-box-',
  'prod-rugby-',
  'prod-tennis-',
  'prod-cycling-',
  'prod-multi-',
  'prod-rec-',
];

// Ensures core academy routing documents exist without creating any sample content, categories, sports, or demo educators
export async function seedFirestoreDatabase(force: boolean = false): Promise<{ success: boolean; message: string }> {
  try {
    const servicesSnapshot = await getDocs(collection(db, 'services'));
    if (!servicesSnapshot.empty && !force) {
      return {
        success: true,
        message: 'Core academy routes are verified. Add real sports, categories, courses, educators, and CMS content directly from your Admin Panels.',
      };
    }

    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();

    for (const service of INITIAL_SERVICES) {
      const ref = doc(db, 'services', service.id);
      batch.set(ref, {
        ...service,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    await batch.commit();

    return {
      success: true,
      message: 'Synchronized the 4 structural academy routes with zero pre-seeded sample content.',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed');
    return { success: false, message: 'Structural initialization failed due to permissions or connection.' };
  }
}

/**
 * Purges previously seeded sample/AI-generated documents from Cloud Firestore
 * and resets local content caches so Admins can test with 100% real Admin-created content.
 */
export async function purgeAllSeededDataFromFirestore(): Promise<{
  success: boolean;
  deletedCount: number;
  message: string;
}> {
  let deletedCount = 0;

  const deleteDocSafe = async (colName: string, docId: string) => {
    try {
      await deleteDoc(doc(db, colName, docId));
      deletedCount++;
    } catch {
      // Document may not exist or rule prevents deletion; continue cleanly
    }
  };

  try {
    const targets: Array<[string, string]> = [
      ...LEGACY_SEEDED_EDUCATOR_IDS.flatMap((id): Array<[string, string]> => [
        ['educators', id],
        ['users', id],
      ]),
      ...OBSOLETE_SEED_CATEGORY_IDS.map((id): [string, string] => ['categories', id]),
      ['categories', '__catalog_meta__'],
      ...LEGACY_SEEDED_SPORT_IDS.map((id): [string, string] => ['sports', id]),
      ...LEGACY_SEEDED_NEWS_IDS.map((id): [string, string] => ['news_articles', id]),
      ...LEGACY_SEEDED_COMPANY_ENTRY_IDS.map((id): [string, string] => ['company_entries', id]),
      ...LEGACY_SEEDED_NAV_IDS.map((id): [string, string] => ['innovations_nav', id]),
      ...LEGACY_SEEDED_SERVICE_IDS.map((id): [string, string] => ['innovations_services', id]),
      ['site_content', 'home'],
      ['site_content', 'about'],
      ['site_content', 'contact'],
      ['site_content', 'innovations'],
      ['site_content', 'podcast'],
      ['site_content', 'shop'],
    ];

    await Promise.all(targets.map(([col, id]) => deleteDocSafe(col, id)));

    // Remove legacy mock products by prefix if any exist in Firestore
    try {
      const productsSnap = await getDocs(collection(db, 'products'));
      const mockProducts = productsSnap.docs.filter((d) =>
        LEGACY_MOCK_PRODUCT_PREFIXES.some((prefix) => d.id.startsWith(prefix))
      );
      await Promise.all(mockProducts.map((d) => deleteDocSafe('products', d.id)));
    } catch {
      // Ignore if products collection cannot be listed
    }

    // Re-ensure clean structural services
    await seedFirestoreDatabase(true).catch(() => {});

    // Clear all local non-auth content caches
    clearAllSportechContentCaches();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
      window.dispatchEvent(new Event('sportech_site_content_changed'));
      window.dispatchEvent(new Event('sportech_shop_site_content_updated'));
      window.dispatchEvent(new Event('sportech_catalog_updated'));
      window.dispatchEvent(new Event('sportech_pickup_locations_updated'));
    }

    return {
      success: true,
      deletedCount,
      message: 'Purged legacy pre-seeded sample data and cleared local caches. Your platform is ready for real Admin-created content.',
    };
  } catch (err) {
    console.error('Purge seeded data error:', err);
    return {
      success: false,
      deletedCount,
      message: 'Unable to complete cloud purge. Please verify Super Admin permissions and network connection.',
    };
  }
}
