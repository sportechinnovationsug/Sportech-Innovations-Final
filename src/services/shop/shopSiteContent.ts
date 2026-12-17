import { doc, getDoc, setDoc } from '../../backend/compat/firestore';
import { db, auth } from '../../backend/compat/instances';

export interface DisciplineItem {
  id: string;
  name: string;
  shortName: string;
  icon: string;
  description: string;
  badge?: string;
  isActive: boolean;
}

export interface HomeTrustBadge {
  title: string;
  subtitle: string;
}

export interface HomeValuePillar {
  title: string;
  description: string;
}

export interface TopBannerDeal {
  id: string;
  kicker: string;
  headline: string;
  percentageCut: string;
  actionText: string;
}

export interface TopBannerContent {
  isActive: boolean;
  deals: TopBannerDeal[];
  hotlineNumber: string;
  hotlineDisplay: string;
  actionButtonText: string;
  partnerTag: string;
}

export type AdvertTheme = 'vivid_blue' | 'black_blue' | 'athletic_red' | 'monochrome_dark';

export interface HeroAdvertSlide {
  id: string;
  theme: AdvertTheme;
  badgePrefix: string;
  badgeTag: string;
  headlineTitle: string;
  headlineSubtitle: string;
  scheduleDate: string;
  scheduleTime: string;
  productPillText: string;
  tcsText: string;
  discoverLinkText: string;
  sportCategory: string;
  visualImage: string;
  visualBadge: string;
  visualBadgeSubtitle?: string;
  isActive: boolean;
}

export interface HeroAdvertsContent {
  isActive: boolean;
  autoplaySpeedMs: number;
  slides: HeroAdvertSlide[];
}

export interface HomePageContent {
  topBanner?: TopBannerContent;
  heroAdverts?: HeroAdvertsContent;
  hero: {
    kicker: string;
    kickerLocation: string;
    title: string;
    titleGradient: string;
    subtitle: string;
    heroBackdropUrl?: string;
    primaryButtonText: string;
    secondaryButtonText: string;
    trackOrderButtonText: string;
    badge1: HomeTrustBadge;
    badge2: HomeTrustBadge;
    badge3: HomeTrustBadge;
    testingBayTitle: string;
    testingBayLocation: string;
    coachPrompt: string;
    coachButtonText: string;
  };
  disciplinesSection: {
    title: string;
    subtitle: string;
    viewAllButtonText: string;
    disciplines: DisciplineItem[];
  };
  sampleGearSection: {
    badge: string;
    title: string;
    subtitle: string;
    exploreButtonText: string;
  };
  whyChooseSection: {
    kicker: string;
    title: string;
    subtitle: string;
    pillars: HomeValuePillar[];
  };
  supportCallout: {
    kicker: string;
    title: string;
    description: string;
    trackButtonText: string;
    whatsappButtonText: string;
  };
}

export interface AboutUsContent {
  heroTitle: string;
  heroSubtitle: string;
  story: string;
  mission: string;
  vision: string;
  facilityLocation: string;
  facilityDescription: string;
  stats: {
    disciplines: string;
    athletesEquipped: string;
    fulfillmentRate: string;
    genuineGuarantee: string;
  };
  pillars: Array<{
    title: string;
    description: string;
  }>;
}

export interface ContactUsContent {
  phone: string;
  secondaryPhone: string;
  whatsappNumber: string;
  whatsappDisplay: string;
  supportEmail: string;
  ordersEmail: string;
  physicalAddress: string;
  city: string;
  country: string;
  openingHoursWeekdays: string;
  openingHoursSaturdays: string;
  openingHoursSundays: string;
  pickupInstructions: string;
}

export interface HelpMenuItem {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  iconName?: string;
  isActive: boolean;
  sortOrder: number;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
  isActive: boolean;
}

export interface HelpCenterContent {
  bannerTitle: string;
  bannerSubtitle: string;
  hotlineDisplay: string;
  whatsappDisplay: string;
  whatsappNumber: string;
  supportEmail: string;
  menuItems: HelpMenuItem[];
  faqs: FaqItem[];
  returnsPolicyDays: string;
  returnsPolicySummary: string;
  warrantyPeriod: string;
  warrantySummary: string;
  liveHelpGreeting: string;
}

export interface ShopSiteContent {
  home: HomePageContent;
  about: AboutUsContent;
  contact: ContactUsContent;
  help: HelpCenterContent;
  lastUpdated?: string;
}

export const DEFAULT_TOP_BANNER: TopBannerContent = {
  isActive: false,
  hotlineNumber: '',
  hotlineDisplay: '',
  actionButtonText: 'Shop',
  partnerTag: '',
  deals: [],
};

export const DEFAULT_HERO_ADVERTS: HeroAdvertsContent = {
  isActive: false,
  autoplaySpeedMs: 4000,
  slides: [],
};

export const DEFAULT_HOME_CONTENT: HomePageContent = {
  topBanner: DEFAULT_TOP_BANNER,
  heroAdverts: DEFAULT_HERO_ADVERTS,
  hero: {
    kicker: 'SPORTECH SHOP',
    kickerLocation: 'Official Equipment Storefront',
    title: 'Sportech Shop',
    titleGradient: '',
    subtitle:
      'Competition match equipment, performance footwear, strength apparatus, and teamwear curated for athletes, coaches, and clubs.',
    heroBackdropUrl: '',
    primaryButtonText: 'Browse Catalog',
    secondaryButtonText: 'Disciplines & Standards',
    trackOrderButtonText: 'Track Order',
    badge1: {
      title: 'Verified Performance Gear',
      subtitle: 'Match balls, boots, training apparatus, and apparel vetted for competitive play.',
    },
    badge2: {
      title: 'Nationwide Delivery & Pickup',
      subtitle: 'Courier dispatch across Uganda plus scheduled station collection.',
    },
    badge3: {
      title: 'Club & Academy Outfitting',
      subtitle: 'Direct support for schools, teams, coaches, and bulk kit sizing.',
    },
    testingBayTitle: 'Equipment Sizing & Verification',
    testingBayLocation: 'Kampala Dispatch Hub',
    coachPrompt: 'Outfitting a squad, school, or training academy?',
    coachButtonText: 'Contact Us',
  },
  disciplinesSection: {
    title: 'Shop by Sport Discipline',
    subtitle:
      'Select a discipline to browse match equipment, footwear, and conditioning essentials.',
    viewAllButtonText: 'Full Catalog',
    disciplines: [
      {
        id: 'football',
        name: 'Football / Soccer',
        shortName: 'Football',
        icon: 'football',
        description:
          'Matchday cleats, competition match balls, agility ladders, cones, and travel tracksuits.',
        badge: 'Matchday',
        isActive: true,
      },
      {
        id: 'running',
        name: 'Running & Athletics',
        shortName: 'Running',
        icon: 'running',
        description:
          'Distance footwear, lightweight hydration vests, training layers, and pacing accessories.',
        badge: 'Track & Road',
        isActive: true,
      },
      {
        id: 'basketball',
        name: 'Basketball & Court',
        shortName: 'Basketball',
        icon: 'basketball',
        description:
          'Composite match basketballs, high-traction court shoes, sleeves, and warmup gear.',
        badge: 'Court Gear',
        isActive: true,
      },
      {
        id: 'gym',
        name: 'Gym & Powerlifting',
        shortName: 'Strength',
        icon: 'gym',
        description:
          '10mm lever belts, adjustable weights, high-density mats, knee sleeves, and resistance bands.',
        badge: 'Strength',
        isActive: true,
      },
      {
        id: 'combat',
        name: 'Boxing & Combat',
        shortName: 'Combat',
        icon: 'combat',
        description:
          'Leather sparring gloves, speed jump ropes, hand wraps, mouthguards, and corner equipment.',
        badge: 'Combat',
        isActive: true,
      },
      {
        id: 'rugby',
        name: 'Rugby & Field Sports',
        shortName: 'Rugby',
        icon: 'rugby',
        description:
          'Impact headguards, match tackle gear, molded mouthguards, and heavy-pitch boots.',
        badge: 'Field Sports',
        isActive: true,
      },
      {
        id: 'tennis',
        name: 'Tennis & Racquet',
        shortName: 'Tennis',
        icon: 'tennis',
        description:
          'Graphite tournament racquets, championship tennis balls, grips, and court apparel.',
        badge: 'Racquet',
        isActive: true,
      },
      {
        id: 'cycling',
        name: 'Cycling & Outdoor',
        shortName: 'Cycling',
        icon: 'cycling',
        description:
          'Ventilated road helmets, UV sleeves, insulated bottles, and saddle tool kits.',
        badge: 'Endurance',
        isActive: true,
      },
    ],
  },
  sampleGearSection: {
    badge: 'Storefront Catalog',
    title: 'Featured Athletic Equipment',
    subtitle: 'Transparent UGX pricing with nationwide courier delivery and scheduled station pickup.',
    exploreButtonText: 'View All Products',
  },
  whyChooseSection: {
    kicker: 'Store Standards',
    title: 'Built for Athletes, Coaches & Academies',
    subtitle:
      'Every product listed in Sportech Shop meets practical durability, sizing, and fulfillment standards.',
    pillars: [
      {
        title: 'Verified Competition Quality',
        description:
          'Footwear, match balls, strength hardware, and technical apparel curated for matchday and daily training.',
      },
      {
        title: 'Direct Courier & Pickup',
        description:
          'Reliable dispatch rates across Kampala, Wakiso, Entebbe, Jinja, Mbarara, Gulu, and regional collection depots.',
      },
      {
        title: 'Team & Academy Support',
        description:
          'Responsive order tracking, equipment guidance, and coordinated team supply from checkout to delivery.',
      },
    ],
  },
  supportCallout: {
    kicker: 'Order Desk & Support',
    title: 'Need help with sizing, bulk kits, or order tracking?',
    description:
      'Track your dispatch milestone live or message our fulfillment team directly for assistance with equipment orders.',
    trackButtonText: 'Track Order',
    whatsappButtonText: 'Contact Support',
  },
};

export const DEFAULT_ABOUT_CONTENT: AboutUsContent = {
  heroTitle: 'About Sportech Shop',
  heroSubtitle: '',
  story: '',
  mission: '',
  vision: '',
  facilityLocation: '',
  facilityDescription: '',
  stats: {
    disciplines: '',
    athletesEquipped: '',
    fulfillmentRate: '',
    genuineGuarantee: '',
  },
  pillars: [],
};

export const DEFAULT_CONTACT_CONTENT: ContactUsContent = {
  phone: '',
  secondaryPhone: '',
  whatsappNumber: '',
  whatsappDisplay: '',
  supportEmail: 'sportechinnovationsug@gmail.com',
  ordersEmail: '',
  physicalAddress: '',
  city: '',
  country: '',
  openingHoursWeekdays: '',
  openingHoursSaturdays: '',
  openingHoursSundays: '',
  pickupInstructions: '',
};

export const DEFAULT_HELP_CONTENT: HelpCenterContent = {
  bannerTitle: 'Sportech Shop Help Center',
  bannerSubtitle: '',
  hotlineDisplay: '',
  whatsappDisplay: '',
  whatsappNumber: '',
  supportEmail: 'sportechinnovationsug@gmail.com',
  menuItems: [
    {
      id: 'order',
      title: 'Place an Order',
      subtitle: 'Ordering & checkout',
      badge: '',
      iconName: 'ShoppingBag',
      isActive: true,
      sortOrder: 1,
    },
    {
      id: 'track',
      title: 'Track Your Order',
      subtitle: 'Order fulfillment status',
      badge: '',
      iconName: 'Truck',
      isActive: true,
      sortOrder: 2,
    },
    {
      id: 'returns',
      title: 'Returns & Refunds',
      subtitle: 'Returns policy details',
      badge: '',
      iconName: 'RotateCcw',
      isActive: true,
      sortOrder: 4,
    },
    {
      id: 'warranty',
      title: 'Warranty',
      subtitle: 'Warranty information',
      badge: '',
      iconName: 'ShieldCheck',
      isActive: true,
      sortOrder: 5,
    },
    {
      id: 'faqs',
      title: 'FAQs',
      subtitle: 'Questions & answers',
      badge: '',
      iconName: 'HelpCircle',
      isActive: true,
      sortOrder: 6,
    },
    {
      id: 'live_help',
      title: 'Live Help',
      subtitle: 'Support options',
      badge: '',
      iconName: 'Headphones',
      isActive: true,
      sortOrder: 7,
    },
    {
      id: 'whatsapp',
      title: 'WhatsApp',
      subtitle: 'WhatsApp support',
      badge: '',
      iconName: 'MessageCircle',
      isActive: true,
      sortOrder: 8,
    },
    {
      id: 'message',
      title: 'Send a Message',
      subtitle: 'Email support desk',
      badge: '',
      iconName: 'Mail',
      isActive: true,
      sortOrder: 9,
    },
  ],
  faqs: [],
  returnsPolicyDays: '',
  returnsPolicySummary: '',
  warrantyPeriod: '',
  warrantySummary: '',
  liveHelpGreeting: '',
};

const STORAGE_KEY = 'sportech_shop_site_content_v2';
const FIRESTORE_DOC_PATH = 'site_content';
const FIRESTORE_DOC_ID = 'shop';

function sanitizeSlides(slides?: HeroAdvertSlide[]): HeroAdvertSlide[] {
  if (!Array.isArray(slides) || slides.length === 0) return [];
  return slides.map((s) => ({
    ...s,
    visualImage: s.visualImage || '',
  }));
}

export const shopSiteContentService = {
  getSiteContent(): ShopSiteContent {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<ShopSiteContent>;
        return {
          home: {
            ...DEFAULT_HOME_CONTENT,
            ...(parsed.home || {}),
            topBanner: {
              ...DEFAULT_TOP_BANNER,
              ...(parsed.home?.topBanner || {}),
              deals: Array.isArray(parsed.home?.topBanner?.deals)
                ? parsed.home!.topBanner!.deals
                : DEFAULT_TOP_BANNER.deals,
            },
            heroAdverts: {
              ...DEFAULT_HERO_ADVERTS,
              ...(parsed.home?.heroAdverts || {}),
              slides: sanitizeSlides(parsed.home?.heroAdverts?.slides),
            },
            hero: { ...DEFAULT_HOME_CONTENT.hero, ...(parsed.home?.hero || {}) },
            disciplinesSection: {
              ...DEFAULT_HOME_CONTENT.disciplinesSection,
              ...(parsed.home?.disciplinesSection || {}),
              disciplines: Array.isArray(parsed.home?.disciplinesSection?.disciplines)
                ? parsed.home!.disciplinesSection!.disciplines
                : DEFAULT_HOME_CONTENT.disciplinesSection.disciplines,
            },
            sampleGearSection: {
              ...DEFAULT_HOME_CONTENT.sampleGearSection,
              ...(parsed.home?.sampleGearSection || {}),
            },
            whyChooseSection: {
              ...DEFAULT_HOME_CONTENT.whyChooseSection,
              ...(parsed.home?.whyChooseSection || {}),
              pillars: Array.isArray(parsed.home?.whyChooseSection?.pillars)
                ? parsed.home!.whyChooseSection!.pillars
                : DEFAULT_HOME_CONTENT.whyChooseSection.pillars,
            },
            supportCallout: {
              ...DEFAULT_HOME_CONTENT.supportCallout,
              ...(parsed.home?.supportCallout || {}),
            },
          },
          about: {
            ...DEFAULT_ABOUT_CONTENT,
            ...(parsed.about || {}),
            pillars: Array.isArray(parsed.about?.pillars)
              ? parsed.about!.pillars
              : DEFAULT_ABOUT_CONTENT.pillars,
          },
          contact: { ...DEFAULT_CONTACT_CONTENT, ...(parsed.contact || {}) },
          help: {
            ...DEFAULT_HELP_CONTENT,
            ...(parsed.help || {}),
            menuItems: Array.isArray(parsed.help?.menuItems)
              ? parsed.help!.menuItems.filter((it) => it.id !== 'payment')
              : DEFAULT_HELP_CONTENT.menuItems,
            faqs: Array.isArray(parsed.help?.faqs)
              ? parsed.help!.faqs.filter((f) => f.id !== 'faq-3' && f.category !== 'Payments')
              : DEFAULT_HELP_CONTENT.faqs,
          },
          lastUpdated: parsed.lastUpdated,
        };
      }
    } catch (e) {
      console.warn('Failed to load stored shop site content, using defaults', e);
    }
    return {
      home: DEFAULT_HOME_CONTENT,
      about: DEFAULT_ABOUT_CONTENT,
      contact: DEFAULT_CONTACT_CONTENT,
      help: DEFAULT_HELP_CONTENT,
    };
  },

  async syncFromFirestore(): Promise<ShopSiteContent> {
    try {
      const docRef = doc(db, FIRESTORE_DOC_PATH, FIRESTORE_DOC_ID);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const envelope = snap.data() as { pageId?: string; data?: Partial<ShopSiteContent> } & Partial<ShopSiteContent>;
        const remote = (envelope?.data && typeof envelope.data === 'object' ? envelope.data : envelope) as Partial<ShopSiteContent>;
        const current = this.getSiteContent();
        const merged: ShopSiteContent = {
          home: {
            ...DEFAULT_HOME_CONTENT,
            ...current.home,
            ...(remote.home || {}),
            topBanner: {
              ...DEFAULT_TOP_BANNER,
              ...(current.home?.topBanner || {}),
              ...(remote.home?.topBanner || {}),
              deals: Array.isArray(remote.home?.topBanner?.deals)
                ? remote.home!.topBanner!.deals
                : current.home?.topBanner?.deals || DEFAULT_TOP_BANNER.deals,
            },
            heroAdverts: {
              ...DEFAULT_HERO_ADVERTS,
              ...(current.home?.heroAdverts || {}),
              ...(remote.home?.heroAdverts || {}),
              slides: sanitizeSlides(
                Array.isArray(remote.home?.heroAdverts?.slides)
                  ? remote.home!.heroAdverts!.slides
                  : current.home?.heroAdverts?.slides
              ),
            },
            hero: { ...DEFAULT_HOME_CONTENT.hero, ...(current.home?.hero || {}), ...(remote.home?.hero || {}) },
            disciplinesSection: {
              ...DEFAULT_HOME_CONTENT.disciplinesSection,
              ...(current.home?.disciplinesSection || {}),
              ...(remote.home?.disciplinesSection || {}),
              disciplines: Array.isArray(remote.home?.disciplinesSection?.disciplines)
                ? remote.home!.disciplinesSection!.disciplines
                : current.home?.disciplinesSection?.disciplines || DEFAULT_HOME_CONTENT.disciplinesSection.disciplines,
            },
            sampleGearSection: {
              ...DEFAULT_HOME_CONTENT.sampleGearSection,
              ...(current.home?.sampleGearSection || {}),
              ...(remote.home?.sampleGearSection || {}),
            },
            whyChooseSection: {
              ...DEFAULT_HOME_CONTENT.whyChooseSection,
              ...(current.home?.whyChooseSection || {}),
              ...(remote.home?.whyChooseSection || {}),
              pillars: Array.isArray(remote.home?.whyChooseSection?.pillars)
                ? remote.home!.whyChooseSection!.pillars
                : current.home?.whyChooseSection?.pillars || DEFAULT_HOME_CONTENT.whyChooseSection.pillars,
            },
            supportCallout: {
              ...DEFAULT_HOME_CONTENT.supportCallout,
              ...(current.home?.supportCallout || {}),
              ...(remote.home?.supportCallout || {}),
            },
          },
          about: {
            ...DEFAULT_ABOUT_CONTENT,
            ...current.about,
            ...(remote.about || {}),
            pillars: Array.isArray(remote.about?.pillars)
              ? remote.about!.pillars
              : current.about?.pillars || DEFAULT_ABOUT_CONTENT.pillars,
          },
          contact: { ...DEFAULT_CONTACT_CONTENT, ...current.contact, ...(remote.contact || {}) },
          help: {
            ...DEFAULT_HELP_CONTENT,
            ...(current.help || {}),
            ...(remote.help || {}),
            menuItems: (
              Array.isArray(remote.help?.menuItems)
                ? remote.help!.menuItems
                : current.help?.menuItems || DEFAULT_HELP_CONTENT.menuItems
            ).filter((it) => it.id !== 'payment'),
            faqs: (
              Array.isArray(remote.help?.faqs)
                ? remote.help!.faqs
                : current.help?.faqs || DEFAULT_HELP_CONTENT.faqs
            ).filter((f) => f.id !== 'faq-3' && f.category !== 'Payments'),
          },
          lastUpdated: remote.lastUpdated || current.lastUpdated,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('sportech_shop_site_content_updated'));
        }
        return merged;
      }
    } catch (e) {
      console.warn('Firestore shop site content sync notice (using local):', e);
    }
    return this.getSiteContent();
  },

  saveSiteContent(content: Partial<ShopSiteContent>): ShopSiteContent {
    try {
      const current = this.getSiteContent();
      const now = new Date().toISOString();
      const updated: ShopSiteContent = {
        home: content.home ? { ...current.home, ...content.home } : current.home,
        about: content.about ? { ...current.about, ...content.about } : current.about,
        contact: content.contact ? { ...current.contact, ...content.contact } : current.contact,
        help: content.help ? { ...current.help, ...content.help } : current.help,
        lastUpdated: now,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('sportech_shop_site_content_updated'));
      }

      if (auth.currentUser) {
        setDoc(doc(db, FIRESTORE_DOC_PATH, FIRESTORE_DOC_ID), {
          pageId: FIRESTORE_DOC_ID,
          data: updated,
          updatedAt: now,
          updatedBy: auth.currentUser.uid,
        }).catch((err) => {
          console.warn('Firestore shop site content set notice:', err);
        });
      }

      return updated;
    } catch (e) {
      console.error('Failed to save shop site content', e);
      return this.getSiteContent();
    }
  },

  resetToDefaults(): ShopSiteContent {
    localStorage.removeItem(STORAGE_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('sportech_shop_site_content_updated'));
    }
    return {
      home: DEFAULT_HOME_CONTENT,
      about: DEFAULT_ABOUT_CONTENT,
      contact: DEFAULT_CONTACT_CONTENT,
      help: DEFAULT_HELP_CONTENT,
    };
  },
};
