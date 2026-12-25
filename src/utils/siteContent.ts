import {
  AboutUsPageContent,
  BillboardSlideContent,
  ContactUsPageContent,
  HomePageContent,
  InnovationsGallerySlide,
  InnovationsNavItem,
  InnovationsServiceCarouselGroup,
  InnovationsServiceItem,
  ServiceCarouselCardItem,
  SitePageContentMap,
  SitePageId,
  SportechInnovationsPageContent,
  SportechPodcastPageContent,
} from '../types';
export const SITE_CONTENT_STORAGE_KEY = 'sportech_site_pages_content_v1';
export const SITE_CONTENT_CHANGE_EVENT = 'sportech_site_content_changed';
export const INNOVATIONS_NAV_STORAGE_KEY = 'sportech_innovations_nav_v1';
export const INNOVATIONS_SERVICES_STORAGE_KEY = 'sportech_innovations_services_v1';
export const DEFAULT_HERO_BACKDROP_TOKEN = '__DEFAULT_INNOVATIONS_HERO__';
export const DEFAULT_DEVICES_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_DEVICES__';
export const DEFAULT_EDU_SERVICE_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_EDU_SERVICE__';
export const DEFAULT_COMPANY_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_COMPANY__';
export const DEFAULT_EVENTS_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_EVENTS__';
export const DEFAULT_TEAM_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_TEAM__';
export const DEFAULT_COMMUNITY_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_COMMUNITY__';
export const DEFAULT_TECH_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_TECH__';
export const DEFAULT_COACH_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_COACH__';
export const DEFAULT_COLLAB_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_COLLAB__';
export const DEFAULT_ATHLETES_IMAGE_TOKEN = '__DEFAULT_INNOVATIONS_ATHLETES__';

export const INNOVATIONS_IMAGE_TOKEN_MAP: Record<string, string> = {};

export const INNOVATIONS_IMAGE_PRESETS: { token: string; label: string }[] = [];

export function resolveInnovationsImage(
  src?: string,
  _fallbackKind: 'hero' | 'devices' | 'education' | 'company' | 'events' | 'team' | 'community' = 'education'
): string {
  const trimmed = (src || '').trim();
  if (!trimmed) return '';

  // Block legacy generated asset tokens and bundled AI placeholder images
  if (
    trimmed.startsWith('__DEFAULT_INNOVATIONS_') ||
    trimmed.includes('/src/assets/images/') ||
    trimmed.includes('assets/images/')
  ) {
    return '';
  }

  // Allow safe HTTPS/HTTP URLs, same-origin absolute paths, and raster image Data URLs
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed;
  }
  if (/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,/i.test(trimmed)) {
    return trimmed;
  }
  if (/^data:image\/svg\+xml[,;]/i.test(trimmed)) {
    const decoded = (() => {
      try {
        return decodeURIComponent(trimmed);
      } catch {
        return trimmed;
      }
    })();
    if (/(?:<script|<foreignObject|\bon\w+\s*=|javascript:)/i.test(decoded)) {
      return '';
    }
    return trimmed;
  }

  return '';
}

export const DEFAULT_BILLBOARD_SLIDES: BillboardSlideContent[] = [];

export const DEFAULT_HOME_PAGE_CONTENT: HomePageContent = {
  heroEyebrow: 'SPORTECH EDUCATION',
  heroTitle: 'Sportech Education',
  heroSubtitle: '',
  heroBackdropUrl: '',
  academyHeroes: {
    'code-academy': {
      eyebrow: 'SPORTECH EDUCATION',
      title: 'Sportech Code Academy',
      subtitle: '',
      imageUrl: '',
    },
    'athlete-education': {
      eyebrow: 'SPORTECH EDUCATION',
      title: 'Sportech Athlete Academy',
      subtitle: '',
      imageUrl: '',
    },
    'coach-education': {
      eyebrow: 'SPORTECH EDUCATION',
      title: 'Sportech Coaches Academy',
      subtitle: '',
      imageUrl: '',
    },
    'referees-academy': {
      eyebrow: 'SPORTECH EDUCATION',
      title: 'Sportech Referees Academy',
      subtitle: '',
      imageUrl: '',
    },
  },
  billboardSlides: DEFAULT_BILLBOARD_SLIDES,
  guestSectionKicker: '',
  guestSectionTitle: 'Courses Across Academies',
  guestSectionDescription: '',
  academyCarousels: {
    'code-academy': {
      title: 'Sportech Code Academy',
      subtitle: '',
      badgeText: '',
    },
    'athlete-education': {
      title: 'Sportech Athlete Academy',
      subtitle: '',
      badgeText: '',
    },
    'coach-education': {
      title: 'Sportech Coaches Academy',
      subtitle: '',
      badgeText: '',
    },
    'referees-academy': {
      title: 'Sportech Referees Academy',
      subtitle: '',
      badgeText: '',
    },
  },
  learnerSectionKicker: 'Your Academy Curricula',
  learnerSectionDescription: '',
  signInSectionTitle: 'Start learning with Sportech',
  signInSectionSubtitle: 'Pick your academy, then create an account or sign in.',
  signInQuickDemoHeading: '',
  sportsOfferTitle: 'Sports Offer',
  sportsOfferEmptyMessage: 'No sports have been added yet. Add sports in the Admin Panel.',
  sportsOfferAddButtonLabel: 'Add Sports',
  partnerMarqueeTitle: '',
  partnerMarqueeEmptyMessage: 'No partner logos have been added yet. Add partner logos in the Admin Panel.',
  partnerMarqueeAddButtonLabel: 'Add Partner Logos',
};

export const DEFAULT_ABOUT_PAGE_CONTENT: AboutUsPageContent = {
  heroImageUrl: '',
  heroBadge: 'About Sportech Education',
  heroTitle: 'Sportech Education',
  heroSubtitle: '',
  heroPrimaryButtonText: 'Explore Courses',
  heroSecondaryButtonText: 'Contact Us',
  pillars: [],
  academiesKicker: '',
  academiesTitle: 'The Four Academies',
  academiesSubtitle: '',
  academyCards: [],
  stats: [],
  ctaTitle: 'Get Started',
  ctaDescription: '',
  ctaPrimaryButtonText: 'Sign In',
  ctaSecondaryButtonText: 'Contact Us',
};

export const DEFAULT_CONTACT_PAGE_CONTENT: ContactUsPageContent = {
  heroImageUrl: '',
  heroBadge: 'Contact',
  heroTitle: 'Contact Sportech Education',
  heroSubtitle: '',
  campusHubTitle: 'Contact Details',
  locationTitle: 'Location',
  locationAddress: '',
  phoneTitle: 'Telephone',
  phoneNumbers: '',
  phoneSublabel: '',
  emailTitle: 'Email',
  primaryEmail: 'sportechinnovationsug@gmail.com',
  secondaryEmail: '',
  hoursTitle: 'Office Hours',
  weekdayHours: '',
  weekendHours: '',
  socialCardTitle: 'Official Social Networks',
  socialCardStatus: 'Online',
  socialCardDescription: '',
  trackGuidanceTitle: 'Academy Tracks',
  trackGuidanceItems: [],
  formTitle: 'Send a Message',
  formSubtitle: 'Fill in your details and our team will respond.',
  formMessagePlaceholder: 'Write your message or enquiry...',
  formSubmitButtonText: 'Send Message',
  formSuccessNote: 'Your message has been received. We will respond shortly.',
  userTypeLabels: {
    learner: 'Learner / Student',
    coach: 'Sports Coach',
    parent: 'Parent / Guardian',
    institution: 'School / Federation',
  },
  communityBannerBadge: 'Communities',
  communityBannerTitle: 'Follow Sportech Education',
  communityBannerDescription: '',
};

export const DEFAULT_INNOVATIONS_PAGE_CONTENT: SportechInnovationsPageContent = {
  logoTitle: 'SPORTECH',
  logoSubtitle: 'INNOVATIONS',
  loginLinkText: 'Log in',
  signupButtonText: 'Get started',
  heroEyebrow: 'SPORTECH INNOVATIONS',
  heroTitle: 'Sportech Innovations',
  heroSubtitle: '',
  heroPrimaryCtaText: 'Open Sportech Education',
  heroSecondaryCtaText: 'Create Account',
  heroBackdropUrl: '',
  heroSlides: [],
  servicesSectionKicker: 'Platforms',
  servicesSectionTitle: 'Our Services',
  servicesSectionSubtitle: '',
  serviceCarousels: [],
  stepsSectionKicker: '',
  stepsSectionTitle: '',
  steps: [],
  devicesSectionKicker: '',
  devicesSectionTitle: '',
  devicesSectionSubtitle: '',
  devicesSectionHighlights: [],
  devicesImageUrl: '',
  showcaseSlides: [],
  devicesCtaText: 'Get Started',
  sectionsHubKicker: 'Explore',
  sectionsHubTitle: 'Inside Sportech Innovations',
  sectionsHubSubtitle: '',
  faqTitle: '',
  faqs: [],
  bottomCtaTitle: 'Sportech Innovations',
  bottomCtaSubtitle: '',
  bottomCtaButtonText: 'Get Started',
  footerTagline: '',
  footerContactEmail: 'sportechinnovationsug@gmail.com',
  footerLocation: '',
  footerCopyright: `© ${new Date().getFullYear()} Sportech Innovations. All rights reserved.`,
};

export const DEFAULT_PODCAST_PAGE_CONTENT: SportechPodcastPageContent = {
  heroBackdropUrl: '',
  logoTitle: 'SPORTECH',
  logoSubtitle: 'PODCAST',
  eyebrow: 'SPORTECH PODCAST',
  headline: 'Sportech Podcast',
  subtitle: '',
  primaryCtaLabel: 'Open Episodes',
  highlightsBadge: 'Highlights',
  highlightsTitle: 'Video Highlights',
  upcomingBadge: 'Upcoming',
  upcomingTitle: 'Upcoming Sessions',
  directoryBadge: 'Episodes',
  directoryTitle: 'All Podcast Episodes',
  footerTagline: '',
  footerContactEmail: 'sportechinnovationsug@gmail.com',
  footerLocation: '',
  footerCopyright: `© ${new Date().getFullYear()} Sportech Podcast · Sportech Innovations.`,
};

export const DEFAULT_INNOVATIONS_NAV_ITEMS: InnovationsNavItem[] = [
  {
    id: 'nav-company',
    label: 'Company',
    slug: 'company',
    eyebrow: 'Company',
    headline: 'Company',
    summary: '',
    body: '',
    heroImageUrl: '',
    subItems: [
      {
        id: 'sub-company-about',
        label: 'About Us / Our Story',
        actionType: 'nav_page',
        targetValue: 'company:about-us-our-story',
        sortOrder: 1,
      },
      {
        id: 'sub-company-leadership',
        label: 'Leadership / Team',
        actionType: 'nav_page',
        targetValue: 'company:leadership-team',
        sortOrder: 2,
      },
      {
        id: 'sub-company-careers',
        label: 'Careers / Jobs',
        actionType: 'nav_page',
        targetValue: 'company:careers-jobs',
        sortOrder: 3,
      },
      {
        id: 'sub-company-press',
        label: 'Press / Newsroom',
        actionType: 'nav_page',
        targetValue: 'company:press-newsroom',
        sortOrder: 4,
      },
      {
        id: 'sub-company-partners',
        label: 'Partners / Investors',
        actionType: 'nav_page',
        targetValue: 'company:partners-investors',
        sortOrder: 5,
      },
      {
        id: 'sub-company-contact',
        label: 'Contact / Locations',
        actionType: 'nav_page',
        targetValue: 'company:contact-locations',
        sortOrder: 6,
      },
    ],
    gallerySlides: [],
    visualCards: [],
    ctaLabel: 'Open Sportech Education',
    actionType: 'section',
    targetValue: 'company',
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'nav-news',
    label: 'News',
    slug: 'news',
    eyebrow: 'Newsroom',
    headline: 'News',
    summary: '',
    body: '',
    heroImageUrl: '',
    subItems: [
      {
        id: 'sub-news-all',
        label: 'All News',
        actionType: 'nav_page',
        targetValue: 'news:all',
        sortOrder: 1,
      },
      {
        id: 'sub-news-latest',
        label: 'Latest',
        actionType: 'nav_page',
        targetValue: 'news:latest',
        sortOrder: 2,
      },
      {
        id: 'sub-news-features',
        label: 'New Sportech Features',
        actionType: 'nav_page',
        targetValue: 'news:new-sportech-features',
        sortOrder: 3,
      },
      {
        id: 'sub-news-announcements',
        label: 'Announcements',
        actionType: 'nav_page',
        targetValue: 'news:announcements',
        sortOrder: 4,
      },
      {
        id: 'sub-news-events',
        label: 'Events',
        actionType: 'nav_page',
        targetValue: 'news:events',
        sortOrder: 5,
      },
    ],
    gallerySlides: [],
    visualCards: [],
    ctaLabel: 'Open Sportech Education',
    actionType: 'section',
    targetValue: 'news',
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'nav-membership',
    label: 'Membership',
    slug: 'membership',
    eyebrow: 'Membership',
    headline: 'App Membership',
    summary: '',
    body: '',
    heroImageUrl: '',
    subItems: [
      {
        id: 'sub-membership-all',
        label: 'All Existing Apps',
        actionType: 'nav_page',
        targetValue: 'membership:all',
        sortOrder: 1,
      },
      {
        id: 'sub-membership-education',
        label: 'Sportech Education',
        actionType: 'nav_page',
        targetValue: 'membership:education',
        sortOrder: 2,
      },
      {
        id: 'sub-membership-podcast',
        label: 'Sportech Podcasts',
        actionType: 'nav_page',
        targetValue: 'membership:podcast',
        sortOrder: 3,
      },
      {
        id: 'sub-membership-shop',
        label: 'Sportech Shop',
        actionType: 'nav_page',
        targetValue: 'membership:shop',
        sortOrder: 4,
      },
    ],
    gallerySlides: [],
    visualCards: [],
    ctaLabel: 'Join an App',
    actionType: 'section',
    targetValue: 'membership',
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'nav-join-our-team',
    label: 'Join Our Team',
    slug: 'join-our-team',
    eyebrow: 'Careers',
    headline: 'Join Our Team',
    summary: '',
    body: '',
    heroImageUrl: '',
    subItems: [
      {
        id: 'sub-team-open-roles',
        label: 'Open Roles',
        actionType: 'nav_page',
        targetValue: 'join-our-team:roles',
        sortOrder: 1,
      },
      {
        id: 'sub-team-org-structure',
        label: 'Org Structure',
        actionType: 'nav_page',
        targetValue: 'join-our-team:structure',
        sortOrder: 2,
      },
      {
        id: 'sub-team-hiring-culture',
        label: 'Hiring & Culture',
        actionType: 'nav_page',
        targetValue: 'join-our-team:process',
        sortOrder: 3,
      },
    ],
    gallerySlides: [],
    visualCards: [],
    ctaLabel: 'Contact Us',
    actionType: 'section',
    targetValue: 'join-our-team',
    sortOrder: 4,
    isActive: true,
  },
];

// Core structural platform destinations used strictly for AuthModal / PlatformChooserModal routing
export const CORE_PLATFORM_DESTINATIONS: InnovationsServiceItem[] = [
  {
    id: 'svc-sportech-education',
    title: 'Sportech Education',
    tagline: 'Learning Portal',
    description: '',
    badgeText: 'PLATFORM',
    status: 'live',
    imageUrl: '',
    ctaLabel: 'Open Sportech Education',
    actionType: 'enter_education',
    isFeatured: true,
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'svc-sportech-podcast',
    title: 'Sportech Podcast',
    tagline: 'Media Studio',
    description: '',
    badgeText: 'PLATFORM',
    status: 'live',
    imageUrl: '',
    ctaLabel: 'Open Sportech Podcast',
    actionType: 'enter_podcast',
    isFeatured: true,
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'svc-sportech-shop',
    title: 'Sportech Shop',
    tagline: 'Athletic Store',
    description: '',
    badgeText: 'PLATFORM',
    status: 'live',
    imageUrl: '',
    ctaLabel: 'Open Sportech Shop',
    actionType: 'enter_shop',
    isFeatured: true,
    sortOrder: 3,
    isActive: true,
  },
];

export function isOurServicesNavItem(item: Pick<InnovationsNavItem, 'id' | 'slug'>): boolean {
  return (
    item.id === 'nav-our-services' ||
    (item.slug || '').trim().toLowerCase() === 'our-services'
  );
}

export function filterExploreNavItems(items: InnovationsNavItem[]): InnovationsNavItem[] {
  return (Array.isArray(items) ? items : []).filter((item) => !isOurServicesNavItem(item));
}

export function buildGetStartedServiceChecklist(
  services: InnovationsServiceItem[],
  navItems: InnovationsNavItem[] = []
): InnovationsServiceItem[] {
  const result: InnovationsServiceItem[] = CORE_PLATFORM_DESTINATIONS.map((svc) => ({ ...svc }));

  const findExistingIndex = (candidate: {
    id?: string;
    title?: string;
    actionType?: string;
  }): number => {
    const action = candidate.actionType;
    const isCorePortalAction =
      action === 'enter_education' || action === 'enter_podcast' || action === 'enter_shop';
    const normalizedTitle = (candidate.title || '').trim().toLowerCase();

    return result.findIndex(
      (existing) =>
        (isCorePortalAction && existing.actionType === action) ||
        (candidate.id && existing.id === candidate.id) ||
        (normalizedTitle && existing.title.trim().toLowerCase() === normalizedTitle)
    );
  };

  const liveOrCoreServices = (Array.isArray(services) ? services : []).filter(
    (svc) =>
      svc &&
      svc.isActive !== false &&
      (svc.status === 'live' ||
        svc.actionType === 'enter_education' ||
        svc.actionType === 'enter_podcast' ||
        svc.actionType === 'enter_shop')
  );

  for (const svc of liveOrCoreServices) {
    const idx = findExistingIndex(svc);
    if (idx >= 0) {
      result[idx] = { ...result[idx], ...svc };
    } else {
      result.push({ ...svc });
    }
  }

  const ourServicesNav = (Array.isArray(navItems) ? navItems : []).find(isOurServicesNavItem);
  if (ourServicesNav && Array.isArray(ourServicesNav.subItems)) {
    for (const sub of ourServicesNav.subItems) {
      if (!sub || !sub.label?.trim()) continue;
      const mappedAction: InnovationsServiceItem['actionType'] =
        sub.actionType === 'enter_education' ||
        sub.actionType === 'enter_podcast' ||
        sub.actionType === 'enter_shop' ||
        sub.actionType === 'external_url'
          ? sub.actionType
          : 'open_details';

      const candidate: InnovationsServiceItem = {
        id: sub.id || `svc-nav-${sub.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        title: sub.label.trim(),
        tagline:
          mappedAction === 'enter_education'
            ? 'Learning Portal'
            : mappedAction === 'enter_podcast'
            ? 'Media Studio'
            : mappedAction === 'enter_shop'
            ? 'Athletic Store'
            : 'Sportech Service',
        description: '',
        badgeText: 'PLATFORM',
        status: 'live',
        imageUrl: '',
        ctaLabel: `Open ${sub.label.trim()}`,
        actionType: mappedAction,
        targetUrl: sub.targetValue,
        isFeatured: true,
        sortOrder: typeof sub.sortOrder === 'number' ? sub.sortOrder : result.length + 1,
        isActive: true,
      };

      if (findExistingIndex(candidate) < 0) {
        result.push(candidate);
      }
    }
  }

  return result.sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export const DEFAULT_INNOVATIONS_SERVICES: InnovationsServiceItem[] = [];

const REMOVED_LEGACY_SERVICE_IDS = new Set([
  'svc-sportech-telemetry',
  'svc-sportech-events-live',
]);

const REMOVED_LEGACY_SERVICE_TITLES = new Set([
  'sportech match & telemetry',
  'match & tactical telemetry',
  'sportech live & events',
]);

export function sanitizeInnovationsServicesList(
  list: InnovationsServiceItem[]
): InnovationsServiceItem[] {
  return (Array.isArray(list) ? list : [])
    .filter((svc) => {
      if (!svc) return false;
      if (REMOVED_LEGACY_SERVICE_IDS.has(svc.id)) return false;
      const lowerTitle = (svc.title || '').trim().toLowerCase();
      if (REMOVED_LEGACY_SERVICE_TITLES.has(lowerTitle)) return false;
      return true;
    })
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export function sanitizeInnovationsNavList(
  items: InnovationsNavItem[]
): InnovationsNavItem[] {
  return (Array.isArray(items) ? items : [])
    .map((item) => hydrateInnovationsNavItemVisuals(item))
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export function hydrateInnovationsNavItemVisuals(item: InnovationsNavItem): InnovationsNavItem {
  const rawSubItems = Array.isArray(item.subItems) ? item.subItems : [];
  return {
    ...item,
    heroImageUrl: item.heroImageUrl || '',
    subItems: [...rawSubItems].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    gallerySlides: Array.isArray(item.gallerySlides) ? item.gallerySlides : [],
    visualCards: Array.isArray(item.visualCards) ? item.visualCards : [],
  };
}

export const DEFAULT_SITE_CONTENT: SitePageContentMap = {
  home: DEFAULT_HOME_PAGE_CONTENT,
  about: DEFAULT_ABOUT_PAGE_CONTENT,
  contact: DEFAULT_CONTACT_PAGE_CONTENT,
  innovations: DEFAULT_INNOVATIONS_PAGE_CONTENT,
  podcast: DEFAULT_PODCAST_PAGE_CONTENT,
};

export function mergeHomeContent(partial?: Partial<HomePageContent> | null): HomePageContent {
  if (!partial || typeof partial !== 'object') return DEFAULT_HOME_PAGE_CONTENT;
  return {
    ...DEFAULT_HOME_PAGE_CONTENT,
    ...partial,
    heroBackdropUrl: partial.heroBackdropUrl ?? DEFAULT_HOME_PAGE_CONTENT.heroBackdropUrl,
    academyHeroes: {
      'code-academy': {
        ...DEFAULT_HOME_PAGE_CONTENT.academyHeroes!['code-academy'],
        ...(partial.academyHeroes?.['code-academy'] || {}),
      },
      'athlete-education': {
        ...DEFAULT_HOME_PAGE_CONTENT.academyHeroes!['athlete-education'],
        ...(partial.academyHeroes?.['athlete-education'] || {}),
      },
      'coach-education': {
        ...DEFAULT_HOME_PAGE_CONTENT.academyHeroes!['coach-education'],
        ...(partial.academyHeroes?.['coach-education'] || {}),
      },
      'referees-academy': {
        ...DEFAULT_HOME_PAGE_CONTENT.academyHeroes!['referees-academy'],
        ...(partial.academyHeroes?.['referees-academy'] || {}),
      },
    },
    billboardSlides: Array.isArray(partial.billboardSlides)
      ? partial.billboardSlides.map((slide) => {
          const rawImg = slide.imageSrc || '';
          const safeImg = rawImg.includes('images.unsplash.com') ? '' : rawImg;
          return {
            ...slide,
            imageSrc: safeImg,
            certificationBadge: {
              icon: slide.certificationBadge?.icon || 'trophy',
              title: slide.certificationBadge?.title || '',
              subtitle: slide.certificationBadge?.subtitle || '',
            },
          };
        })
      : DEFAULT_HOME_PAGE_CONTENT.billboardSlides,
    academyCarousels: {
      'code-academy': {
        ...DEFAULT_HOME_PAGE_CONTENT.academyCarousels['code-academy'],
        ...(partial.academyCarousels?.['code-academy'] || {}),
      },
      'athlete-education': {
        ...DEFAULT_HOME_PAGE_CONTENT.academyCarousels['athlete-education'],
        ...(partial.academyCarousels?.['athlete-education'] || {}),
      },
      'coach-education': {
        ...DEFAULT_HOME_PAGE_CONTENT.academyCarousels['coach-education'],
        ...(partial.academyCarousels?.['coach-education'] || {}),
      },
      'referees-academy': {
        ...DEFAULT_HOME_PAGE_CONTENT.academyCarousels['referees-academy'],
        ...(partial.academyCarousels?.['referees-academy'] || {}),
      },
    },
  };
}

export function mergeAboutContent(partial?: Partial<AboutUsPageContent> | null): AboutUsPageContent {
  if (!partial || typeof partial !== 'object') return DEFAULT_ABOUT_PAGE_CONTENT;
  return {
    ...DEFAULT_ABOUT_PAGE_CONTENT,
    ...partial,
    heroImageUrl: partial.heroImageUrl ?? DEFAULT_ABOUT_PAGE_CONTENT.heroImageUrl,
    pillars: Array.isArray(partial.pillars)
      ? partial.pillars
      : DEFAULT_ABOUT_PAGE_CONTENT.pillars,
    academyCards: Array.isArray(partial.academyCards)
      ? partial.academyCards.map((card) => ({
          ...card,
          bullets: Array.isArray(card.bullets) ? card.bullets : [],
        }))
      : DEFAULT_ABOUT_PAGE_CONTENT.academyCards,
    stats: Array.isArray(partial.stats)
      ? partial.stats
      : DEFAULT_ABOUT_PAGE_CONTENT.stats,
  };
}

export function mergeContactContent(partial?: Partial<ContactUsPageContent> | null): ContactUsPageContent {
  if (!partial || typeof partial !== 'object') return DEFAULT_CONTACT_PAGE_CONTENT;
  return {
    ...DEFAULT_CONTACT_PAGE_CONTENT,
    ...partial,
    heroImageUrl: partial.heroImageUrl ?? DEFAULT_CONTACT_PAGE_CONTENT.heroImageUrl,
    trackGuidanceItems: Array.isArray(partial.trackGuidanceItems)
      ? partial.trackGuidanceItems
      : DEFAULT_CONTACT_PAGE_CONTENT.trackGuidanceItems,
    userTypeLabels: {
      ...DEFAULT_CONTACT_PAGE_CONTENT.userTypeLabels,
      ...(partial.userTypeLabels || {}),
    },
  };
}

export function sanitizeServiceCarouselCards(
  cards: ServiceCarouselCardItem[] | undefined
): ServiceCarouselCardItem[] {
  if (!Array.isArray(cards)) return [];
  return cards
    .filter((card) => Boolean(card && card.title && card.title.trim()))
    .map((card, idx) => ({
      id: card.id || `svc-card-${idx + 1}`,
      title: card.title.trim(),
      badgeText: (card.badgeText || '').trim(),
      metaText: (card.metaText || '').trim(),
      description: (card.description || '').trim(),
      imageUrl: card.imageUrl || '',
      ctaLabel: (card.ctaLabel || 'Explore').trim(),
      actionType: card.actionType || 'enter_education',
      targetUrl: card.targetUrl || '',
      sortOrder: typeof card.sortOrder === 'number' ? card.sortOrder : idx + 1,
      isActive: card.isActive !== false,
    }))
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export function sanitizeServiceCarousels(
  groups: InnovationsServiceCarouselGroup[] | undefined
): InnovationsServiceCarouselGroup[] {
  if (!Array.isArray(groups) || groups.length === 0) {
    return [];
  }
  return groups
    .filter((group) => Boolean(group && group.title && group.title.trim()))
    .map<InnovationsServiceCarouselGroup>((group, idx) => ({
      id: group.id || `srv-carousel-${idx + 1}`,
      serviceKey: (group.serviceKey || group.title).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      title: group.title.trim(),
      subtitle: (group.subtitle || '').trim(),
      badgeText: (group.badgeText || '').trim(),
      ctaLabel: (group.ctaLabel || `Open ${group.title}`).trim(),
      ctaAction:
        group.ctaAction ||
        (group.serviceKey?.includes('shop')
          ? 'enter_shop'
          : group.serviceKey?.includes('podcast')
          ? 'enter_podcast'
          : 'enter_education'),
      targetUrl: group.targetUrl || '',
      direction: group.direction === 'ltr' ? 'ltr' : 'rtl',
      containerBgClass: group.containerBgClass || (group.direction === 'ltr' ? 'bg-indigo-600' : 'bg-blue-600'),
      sortOrder: typeof group.sortOrder === 'number' ? group.sortOrder : idx + 1,
      isActive: group.isActive !== false,
      cards: sanitizeServiceCarouselCards(group.cards),
    }))
    .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
}

export const DEFAULT_INNOVATIONS_SERVICE_CAROUSELS: InnovationsServiceCarouselGroup[] = [];

export function mergeInnovationsContent(
  partial?: Partial<SportechInnovationsPageContent> | null
): SportechInnovationsPageContent {
  if (!partial || typeof partial !== 'object') return DEFAULT_INNOVATIONS_PAGE_CONTENT;
  return {
    ...DEFAULT_INNOVATIONS_PAGE_CONTENT,
    ...partial,
    heroBackdropUrl: partial.heroBackdropUrl ?? DEFAULT_INNOVATIONS_PAGE_CONTENT.heroBackdropUrl,
    devicesImageUrl: partial.devicesImageUrl ?? DEFAULT_INNOVATIONS_PAGE_CONTENT.devicesImageUrl,
    heroSlides: Array.isArray(partial.heroSlides)
      ? partial.heroSlides
      : DEFAULT_INNOVATIONS_PAGE_CONTENT.heroSlides,
    serviceCarousels: Array.isArray(partial.serviceCarousels)
      ? sanitizeServiceCarousels(partial.serviceCarousels)
      : DEFAULT_INNOVATIONS_SERVICE_CAROUSELS,
    showcaseSlides: Array.isArray(partial.showcaseSlides)
      ? partial.showcaseSlides
      : DEFAULT_INNOVATIONS_PAGE_CONTENT.showcaseSlides,
    steps: Array.isArray(partial.steps)
      ? partial.steps
      : DEFAULT_INNOVATIONS_PAGE_CONTENT.steps,
    devicesSectionHighlights: Array.isArray(partial.devicesSectionHighlights)
      ? partial.devicesSectionHighlights
      : DEFAULT_INNOVATIONS_PAGE_CONTENT.devicesSectionHighlights,
    faqs: Array.isArray(partial.faqs)
      ? partial.faqs
      : DEFAULT_INNOVATIONS_PAGE_CONTENT.faqs,
  };
}

export function mergePodcastContent(
  partial?: Partial<SportechPodcastPageContent> | null
): SportechPodcastPageContent {
  if (!partial || typeof partial !== 'object') return DEFAULT_PODCAST_PAGE_CONTENT;
  return {
    ...DEFAULT_PODCAST_PAGE_CONTENT,
    ...partial,
    heroBackdropUrl: partial.heroBackdropUrl ?? DEFAULT_PODCAST_PAGE_CONTENT.heroBackdropUrl,
  };
}

export function getCachedSiteContent(): SitePageContentMap {
  try {
    const raw = localStorage.getItem(SITE_CONTENT_STORAGE_KEY);
    if (!raw) return DEFAULT_SITE_CONTENT;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SITE_CONTENT;
    return {
      home: mergeHomeContent(parsed.home),
      about: mergeAboutContent(parsed.about),
      contact: mergeContactContent(parsed.contact),
      innovations: mergeInnovationsContent(parsed.innovations),
      podcast: mergePodcastContent(parsed.podcast),
    };
  } catch {
    return DEFAULT_SITE_CONTENT;
  }
}

export function saveCachedSitePage<K extends SitePageId>(pageId: K, data: SitePageContentMap[K]): SitePageContentMap {
  const current = getCachedSiteContent();
  const next: SitePageContentMap = {
    ...current,
    [pageId]:
      pageId === 'home'
        ? mergeHomeContent(data as HomePageContent)
        : pageId === 'about'
        ? mergeAboutContent(data as AboutUsPageContent)
        : pageId === 'contact'
        ? mergeContactContent(data as ContactUsPageContent)
        : pageId === 'podcast'
        ? mergePodcastContent(data as SportechPodcastPageContent)
        : mergeInnovationsContent(data as SportechInnovationsPageContent),
  };
  try {
    localStorage.setItem(SITE_CONTENT_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SITE_CONTENT_CHANGE_EVENT, { detail: next }));
  } catch (err) {
    console.warn('Could not persist site content cache locally:', err);
  }
  return next;
}

export function saveAllCachedSiteContent(map: Partial<SitePageContentMap>): SitePageContentMap {
  const current = getCachedSiteContent();
  const next: SitePageContentMap = {
    home: map.home ? mergeHomeContent(map.home) : current.home,
    about: map.about ? mergeAboutContent(map.about) : current.about,
    contact: map.contact ? mergeContactContent(map.contact) : current.contact,
    innovations: map.innovations ? mergeInnovationsContent(map.innovations) : current.innovations,
    podcast: map.podcast ? mergePodcastContent(map.podcast) : current.podcast,
  };
  try {
    localStorage.setItem(SITE_CONTENT_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SITE_CONTENT_CHANGE_EVENT, { detail: next }));
  } catch {}
  return next;
}

export function subscribeToSiteContentChanges(
  callback: (content: SitePageContentMap) => void
): () => void {
  const handler = (e: Event) => {
    const customEvent = e as CustomEvent<SitePageContentMap>;
    callback(customEvent.detail || getCachedSiteContent());
  };
  window.addEventListener(SITE_CONTENT_CHANGE_EVENT, handler);
  return () => window.removeEventListener(SITE_CONTENT_CHANGE_EVENT, handler);
}
