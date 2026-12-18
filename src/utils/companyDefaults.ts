import { CompanyCategory, CompanyEntry } from '../types';

export const COMPANY_CATEGORIES_STORAGE_KEY = 'sportech_company_categories_v1';
export const COMPANY_ENTRIES_STORAGE_KEY = 'sportech_company_entries_v1';

export function slugifyCompanyText(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export const DEFAULT_COMPANY_CATEGORIES: CompanyCategory[] = [
  {
    id: 'cmp-cat-about-story',
    name: 'About Us / Our Story',
    slug: 'about-us-our-story',
    eyebrow: 'Company',
    headline: 'About Us / Our Story',
    description: 'Company overview, mission, and milestones published by Admin.',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'cmp-cat-leadership-team',
    name: 'Leadership / Team',
    slug: 'leadership-team',
    eyebrow: 'Leadership',
    headline: 'Leadership / Team',
    description: 'Leadership and technical team profiles published by Admin.',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'cmp-cat-careers-jobs',
    name: 'Careers / Jobs',
    slug: 'careers-jobs',
    eyebrow: 'Careers',
    headline: 'Careers / Jobs',
    description: 'Open roles, internships, and volunteering opportunities published by Admin.',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'cmp-cat-press-newsroom',
    name: 'Press / Newsroom',
    slug: 'press-newsroom',
    eyebrow: 'Press',
    headline: 'Press / Newsroom',
    description: 'Press statements and media resources published by Admin.',
    sortOrder: 4,
    isActive: true,
  },
  {
    id: 'cmp-cat-partners-investors',
    name: 'Partners / Investors',
    slug: 'partners-investors',
    eyebrow: 'Partners',
    headline: 'Partners / Investors',
    description: 'Institutional partners and investor updates published by Admin.',
    sortOrder: 5,
    isActive: true,
  },
  {
    id: 'cmp-cat-contact-locations',
    name: 'Contact / Locations',
    slug: 'contact-locations',
    eyebrow: 'Locations',
    headline: 'Contact / Locations',
    description: 'Offices, venues, and contact details published by Admin.',
    sortOrder: 6,
    isActive: true,
  },
];

export const DEFAULT_COMPANY_ENTRIES: CompanyEntry[] = [];

export function sanitizeCompanyCategories(list: CompanyCategory[]): CompanyCategory[] {
  return (Array.isArray(list) ? list : [])
    .filter((cat) => Boolean(cat && cat.id && cat.name))
    .map((cat, idx) => ({
      ...cat,
      slug: (cat.slug || slugifyCompanyText(cat.name) || cat.id).slice(0, 64),
      sortOrder: Number.isFinite(Number(cat.sortOrder)) ? Number(cat.sortOrder) : idx + 1,
      isActive: cat.isActive !== false,
    }))
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export function sanitizeCompanyEntries(list: CompanyEntry[]): CompanyEntry[] {
  return (Array.isArray(list) ? list : [])
    .filter((item) => Boolean(item && item.id && item.title))
    .map((item, idx) => ({
      ...item,
      publicationStatus: (item.publicationStatus === 'draft' ? 'draft' : 'published') as
        | 'draft'
        | 'published',
      isFeatured: Boolean(item.isFeatured),
      highlights: Array.isArray(item.highlights)
        ? item.highlights.filter((h) => typeof h === 'string' && h.trim().length > 0).slice(0, 12)
        : [],
      sortOrder: Number.isFinite(Number(item.sortOrder)) ? Number(item.sortOrder) : idx + 1,
    }))
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export type CareerTrackType = 'jobs' | 'internship' | 'volunteering';

export const CAREER_TRACK_SECTIONS: {
  id: CareerTrackType;
  label: string;
  eyebrow: string;
  description: string;
}[] = [
  {
    id: 'jobs',
    label: 'Jobs',
    eyebrow: 'Full-Time, Part-Time & Faculty Roles',
    description:
      'Core engineering, accredited coaching faculty, broadcast production, and operational positions.',
  },
  {
    id: 'internship',
    label: 'Internship',
    eyebrow: 'Mentored Studio & Academy Tracks',
    description:
      'Structured 3–6 month apprenticeships for emerging software developers, sports analysts, educators, and media talent.',
  },
  {
    id: 'volunteering',
    label: 'Volunteering',
    eyebrow: 'Field Clinics & Community Impact',
    description:
      'Flexible community volunteering across weekend coaching clinics, youth sports events, and peer athlete mentorship.',
  },
];

export function classifyCareerTrack(entry: CompanyEntry): CareerTrackType {
  const hay = `${entry.badgeLabel || ''} ${entry.subtitle || ''} ${entry.metaText || ''} ${entry.title}`.toLowerCase();
  if (hay.includes('intern')) return 'internship';
  if (hay.includes('volunteer')) return 'volunteering';
  return 'jobs';
}

export type LeadershipGroupType =
  | 'sportech-brains'
  | 'executive-directors'
  | 'directors'
  | 'institutions-managers'
  | 'technical-team';

export const LEADERSHIP_GROUP_SECTIONS: {
  id: LeadershipGroupType;
  label: string;
  eyebrow: string;
  description: string;
}[] = [
  {
    id: 'sportech-brains',
    label: 'Sportech Brains',
    eyebrow: 'Founders & Core Visionaries',
    description:
      'Originators, chief architects, and founding strategists shaping Sportech Innovations’ long-term mission and product direction.',
  },
  {
    id: 'executive-directors',
    label: 'Executive Directors',
    eyebrow: 'Executive Board & Group Leadership',
    description:
      'Executive directors guiding corporate governance, regional alliances, and cross-platform operations.',
  },
  {
    id: 'directors',
    label: 'Directors',
    eyebrow: 'Division & Functional Directors',
    description:
      'Department and academy directors overseeing coaching standards, curriculum accreditation, and broadcast studio media.',
  },
  {
    id: 'institutions-managers',
    label: 'Institutions Managers',
    eyebrow: 'Schools, Clubs & Federation Accounts',
    description:
      'Dedicated managers coordinating institutional cohorts, partner schools, sports clubs, and credential verification compliance.',
  },
  {
    id: 'technical-team',
    label: 'Technical Team',
    eyebrow: 'Engineering, Data & Studio Systems',
    description:
      'Software engineers, cloud infrastructure builders, telemetry specialists, and security architects powering every Sportech platform.',
  },
];

export function classifyLeadershipGroup(entry: CompanyEntry): LeadershipGroupType {
  const hay = `${entry.badgeLabel || ''} ${entry.subtitle || ''} ${entry.metaText || ''} ${entry.title}`.toLowerCase();
  if (hay.includes('sportech brain') || hay.includes('brain') || hay.includes('founder')) {
    return 'sportech-brains';
  }
  if (hay.includes('executive director') || hay.includes('executive')) {
    return 'executive-directors';
  }
  if (hay.includes('institutions manager') || hay.includes('institution manager') || hay.includes('institutional')) {
    return 'institutions-managers';
  }
  if (
    hay.includes('technical team') ||
    hay.includes('technical') ||
    hay.includes('engineer') ||
    hay.includes('developer') ||
    hay.includes('telemetry') ||
    hay.includes('architect')
  ) {
    return 'technical-team';
  }
  return 'directors';
}

