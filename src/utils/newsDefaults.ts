import {
  NewsArticle,
  NewsCategory,
  NewsTargetPlatform,
  NewsTemplateId,
} from '../types';

export const NEWS_CATEGORIES_STORAGE_KEY = 'sportech_news_categories_v3';
export const NEWS_ARTICLES_STORAGE_KEY = 'sportech_news_articles_v3';

export interface NewsTemplatePreset {
  id: NewsTemplateId;
  label: string;
  shortDesc: string;
  recommendedCategoryId: string;
  eyebrow: string;
  titleScaffold: string;
  summaryScaffold: string;
  bodyScaffold: string;
  pullQuoteScaffold: string;
  highlightsScaffold: string[];
  defaultAuthorRole: string;
  defaultCoverToken: string;
  defaultTargetPlatform: NewsTargetPlatform;
  defaultCtaLabel: string;
}

export const NEWS_TEMPLATES: NewsTemplatePreset[] = [
  {
    id: 'press_release',
    label: 'Press Release & Launch',
    shortDesc: 'Announcement for new platform updates and launches.',
    recommendedCategoryId: 'news-cat-new-features',
    eyebrow: 'New Feature Release',
    titleScaffold: '',
    summaryScaffold: '',
    bodyScaffold: '',
    pullQuoteScaffold: '',
    highlightsScaffold: [],
    defaultAuthorRole: '',
    defaultCoverToken: '',
    defaultTargetPlatform: 'education',
    defaultCtaLabel: 'Open',
  },
  {
    id: 'admissions_brief',
    label: 'Admissions Brief',
    shortDesc: 'Admissions windows, intake notices, and registration details.',
    recommendedCategoryId: 'news-cat-announcements',
    eyebrow: 'Announcement',
    titleScaffold: '',
    summaryScaffold: '',
    bodyScaffold: '',
    pullQuoteScaffold: '',
    highlightsScaffold: [],
    defaultAuthorRole: '',
    defaultCoverToken: '',
    defaultTargetPlatform: 'education',
    defaultCtaLabel: 'Open',
  },
  {
    id: 'sports_tech_feature',
    label: 'Product & Tech Feature',
    shortDesc: 'Technical release notes and product features.',
    recommendedCategoryId: 'news-cat-new-features',
    eyebrow: 'Product Update',
    titleScaffold: '',
    summaryScaffold: '',
    bodyScaffold: '',
    pullQuoteScaffold: '',
    highlightsScaffold: [],
    defaultAuthorRole: '',
    defaultCoverToken: '',
    defaultTargetPlatform: 'code-academy',
    defaultCtaLabel: 'Open',
  },
  {
    id: 'event_clinic_recap',
    label: 'Event Dispatch',
    shortDesc: 'Upcoming clinics, tournaments, and event schedules.',
    recommendedCategoryId: 'news-cat-events',
    eyebrow: 'Events',
    titleScaffold: '',
    summaryScaffold: '',
    bodyScaffold: '',
    pullQuoteScaffold: '',
    highlightsScaffold: [],
    defaultAuthorRole: '',
    defaultCoverToken: '',
    defaultTargetPlatform: 'referees-academy',
    defaultCtaLabel: 'Open',
  },
  {
    id: 'podcast_spotlight',
    label: 'Latest Story',
    shortDesc: 'Stories, guest spotlights, and community updates.',
    recommendedCategoryId: 'news-cat-latest',
    eyebrow: 'Latest',
    titleScaffold: '',
    summaryScaffold: '',
    bodyScaffold: '',
    pullQuoteScaffold: '',
    highlightsScaffold: [],
    defaultAuthorRole: '',
    defaultCoverToken: '',
    defaultTargetPlatform: 'podcast',
    defaultCtaLabel: 'Open',
  },
  {
    id: 'partnership_announcement',
    label: 'Partnership Notice',
    shortDesc: 'Formal notices with schools, clubs, and partners.',
    recommendedCategoryId: 'news-cat-announcements',
    eyebrow: 'Announcement',
    titleScaffold: '',
    summaryScaffold: '',
    bodyScaffold: '',
    pullQuoteScaffold: '',
    highlightsScaffold: [],
    defaultAuthorRole: '',
    defaultCoverToken: '',
    defaultTargetPlatform: 'enquiry',
    defaultCtaLabel: 'Contact Us',
  },
];

export const LEGACY_NEWS_CATEGORY_IDS = new Set([
  'news-cat-innovations',
  'news-cat-education',
  'news-cat-code-academy',
  'news-cat-athlete-education',
  'news-cat-coach-education',
  'news-cat-referees-academy',
  'news-cat-podcast',
]);

export const DEFAULT_NEWS_CATEGORIES: NewsCategory[] = [
  {
    id: 'news-cat-latest',
    name: 'Latest',
    slug: 'latest',
    description: 'Latest newsroom stories published by Admin.',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'news-cat-new-features',
    name: 'New Sportech Features',
    slug: 'new-sportech-features',
    description: 'Platform features and updates published by Admin.',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'news-cat-announcements',
    name: 'Announcements',
    slug: 'announcements',
    description: 'Official notices and announcements published by Admin.',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'news-cat-events',
    name: 'Events',
    slug: 'events',
    description: 'Upcoming events and schedules published by Admin.',
    sortOrder: 4,
    isActive: true,
  },
];

export const DEFAULT_NEWS_ARTICLES: NewsArticle[] = [];

export function slugifyNewsText(value: string): string {
  return (value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function estimateReadTimeMinutes(body: string, summary = ''): number {
  const words = `${summary} ${body}`
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.min(30, Math.round(words / 180) || 1));
}

export function getNewsTemplateMeta(templateId?: NewsTemplateId): NewsTemplatePreset {
  return NEWS_TEMPLATES.find((t) => t.id === templateId) || NEWS_TEMPLATES[0];
}

export function getTargetPlatformLabel(target?: NewsTargetPlatform): string {
  switch (target) {
    case 'code-academy':
      return 'Code Academy';
    case 'athlete-education':
      return 'Athlete Academy';
    case 'coach-education':
      return 'Coaches Academy';
    case 'referees-academy':
      return 'Referees Academy';
    case 'podcast':
      return 'Sportech Podcast';
    case 'verify-certificate':
      return 'Verify Credential';
    case 'enquiry':
      return 'Direct Enquiry';
    case 'education':
      return 'Sportech Education';
    default:
      return 'Sportech Innovations';
  }
}

export function isLegacySeededNewsCategories(
  categories: Pick<NewsCategory, 'id'>[]
): boolean {
  return (
    Array.isArray(categories) &&
    categories.length > 0 &&
    categories.every((cat) => LEGACY_NEWS_CATEGORY_IDS.has(cat.id))
  );
}

export function resolveNewsSectionCategory(
  categoryId?: string,
  categoryName?: string,
  templateType?: NewsTemplateId
): { categoryId: string; categoryName: string } {
  const cleanId = (categoryId || '').trim();
  const cleanName = (categoryName || '').trim();

  if (!cleanId || LEGACY_NEWS_CATEGORY_IDS.has(cleanId)) {
    if (templateType === 'event_clinic_recap' || cleanId === 'news-cat-referees-academy') {
      return { categoryId: 'news-cat-events', categoryName: 'Events' };
    }
    if (
      templateType === 'admissions_brief' ||
      templateType === 'partnership_announcement' ||
      cleanId === 'news-cat-education'
    ) {
      return { categoryId: 'news-cat-announcements', categoryName: 'Announcements' };
    }
    if (
      templateType === 'press_release' ||
      templateType === 'sports_tech_feature' ||
      cleanId === 'news-cat-code-academy' ||
      cleanId === 'news-cat-coach-education' ||
      cleanId === 'news-cat-innovations'
    ) {
      return { categoryId: 'news-cat-new-features', categoryName: 'New Sportech Features' };
    }
    return { categoryId: 'news-cat-latest', categoryName: 'Latest' };
  }

  return {
    categoryId: cleanId.slice(0, 64),
    categoryName: (cleanName || 'Latest').slice(0, 60),
  };
}

export function sanitizeNewsCategories(raw: NewsCategory[]): NewsCategory[] {
  const map = new Map<string, NewsCategory>();
  raw.forEach((item, idx) => {
    if (!item || !item.id) return;
    const name = (item.name || 'Latest').trim().slice(0, 60);
    map.set(item.id, {
      id: item.id.trim().slice(0, 64),
      name,
      slug: (item.slug || slugifyNewsText(name) || item.id).trim().slice(0, 64),
      description: item.description ? item.description.trim().slice(0, 260) : '',
      sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : idx + 1,
      isActive: item.isActive !== false,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  });
  return Array.from(map.values()).sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export function sanitizeNewsArticles(raw: NewsArticle[]): NewsArticle[] {
  const validTemplates = new Set<NewsTemplateId>([
    'press_release',
    'admissions_brief',
    'sports_tech_feature',
    'event_clinic_recap',
    'podcast_spotlight',
    'partnership_announcement',
  ]);
  const validPlatforms = new Set<NewsTargetPlatform>([
    'innovations',
    'education',
    'code-academy',
    'athlete-education',
    'coach-education',
    'referees-academy',
    'podcast',
    'verify-certificate',
    'enquiry',
  ]);

  const map = new Map<string, NewsArticle>();
  raw.forEach((item, idx) => {
    if (!item || !item.id || !item.title) return;
    const title = item.title.trim().slice(0, 180);
    const body = (item.body || '').trim().slice(0, 12000);
    const summary = (item.summary || '').trim().slice(0, 500);
    const resolvedTemplate = validTemplates.has(item.templateType)
      ? item.templateType
      : 'press_release';
    const resolvedCategory = resolveNewsSectionCategory(
      item.categoryId,
      item.categoryName,
      resolvedTemplate
    );
    const highlights = Array.isArray(item.highlights)
      ? item.highlights
          .map((h) => String(h || '').trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 8)
      : undefined;

    map.set(item.id, {
      id: item.id.trim().slice(0, 64),
      title,
      slug: (item.slug || slugifyNewsText(title) || item.id).trim().slice(0, 80),
      templateType: resolvedTemplate,
      categoryId: resolvedCategory.categoryId,
      categoryName: resolvedCategory.categoryName,
      eyebrow: item.eyebrow ? item.eyebrow.trim().slice(0, 80) : undefined,
      summary,
      body,
      pullQuote: item.pullQuote ? item.pullQuote.trim().slice(0, 400) : undefined,
      highlights: highlights && highlights.length > 0 ? highlights : undefined,
      coverImageUrl: item.coverImageUrl
        ? String(item.coverImageUrl).slice(0, 450000)
        : undefined,
      imageCaption: item.imageCaption ? item.imageCaption.trim().slice(0, 240) : undefined,
      authorName: (item.authorName || '').trim().slice(0, 80),
      authorRole: item.authorRole ? item.authorRole.trim().slice(0, 100) : undefined,
      readTimeMinutes:
        Number.isFinite(Number(item.readTimeMinutes)) && Number(item.readTimeMinutes) >= 1
          ? Math.min(30, Math.round(Number(item.readTimeMinutes)))
          : estimateReadTimeMinutes(body, summary),
      publishedAtLabel: (item.publishedAtLabel || '').trim().slice(0, 40),
      targetPlatform:
        item.targetPlatform && validPlatforms.has(item.targetPlatform)
          ? item.targetPlatform
          : 'education',
      ctaLabel: item.ctaLabel ? item.ctaLabel.trim().slice(0, 60) : undefined,
      externalUrl: item.externalUrl ? item.externalUrl.trim().slice(0, 400) : undefined,
      isFeatured: Boolean(item.isFeatured),
      isBreaking: Boolean(item.isBreaking),
      publicationStatus: item.publicationStatus === 'draft' ? 'draft' : 'published',
      sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : idx + 1,
      createdBy: item.createdBy ? String(item.createdBy).slice(0, 128) : undefined,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  });

  return Array.from(map.values()).sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}
