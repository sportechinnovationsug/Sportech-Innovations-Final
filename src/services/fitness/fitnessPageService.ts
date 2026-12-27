import { deleteDoc, doc, getDoc, setDoc } from '../../backend/compat/firestore';
import { db } from '../../backend/compat/instances';

/** Sportech Fitness, piece F2: what the Fitness home page says. */
export const FITNESS_OFFER_ICONS = ['programme', 'test', 'live', 'coach', 'team', 'health'] as const;
export type FitnessOfferIcon = (typeof FITNESS_OFFER_ICONS)[number];

export interface FitnessOffer { id: string; icon: FitnessOfferIcon; title: string; text: string }

export interface FitnessPageContent {
  heroImageUrl: string;
  headline: string;
  subtitle: string;
  noticeTitle: string;
  noticeText: string;
  offersTitle: string;
  offers: FitnessOffer[];
}

export const FITNESS_MAX_OFFERS = 8;
export const FITNESS_LIMITS = { headline: 80, subtitle: 200, noticeTitle: 80, noticeText: 400, offersTitle: 80, offerTitle: 60, offerText: 200 } as const;

export const DEFAULT_FITNESS_PAGE: FitnessPageContent = {
  heroImageUrl: '/assets/shop/hero_sportech_athlete_1792492061127.jpg',
  headline: 'Sportech Fitness',
  subtitle: 'Training for everyday people, athletes and teams.',
  noticeTitle: 'Coming soon',
  noticeText: 'We are preparing training with clear videos and few words, for home and the sports field.',
  offersTitle: 'What is coming',
  offers: [
    { id: 'programmes', icon: 'programme', title: 'Training programmes', text: 'Follow a plan week by week, with a video for every exercise.' },
    { id: 'tests', icon: 'test', title: 'Fitness tests', text: 'Test yourself and see how you improve.' },
    { id: 'live', icon: 'live', title: 'Live classes', text: 'Train together with a trainer online.' },
    { id: 'coaching', icon: 'coach', title: 'Personal coaching', text: 'A trainer makes a plan for you and follows your progress.' },
    { id: 'teams', icon: 'team', title: 'Teams, schools and clubs', text: 'One place to train a whole group.' },
  ],
};

const text = (value: unknown, fallback: string, max: number) => (typeof value === 'string' ? value.slice(0, max) : fallback);

/** Only pictures: an uploaded one, a secure web address or one of our own files. */
export const isFitnessPicture = (url: string): boolean => /^(data:image\/(png|jpe?g|webp);base64,|https:\/\/|\/assets\/)/i.test(url);

export function normalizeFitnessPage(raw: unknown): FitnessPageContent {
  const d = DEFAULT_FITNESS_PAGE;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<FitnessPageContent>;
  const picture = typeof r.heroImageUrl === 'string' ? r.heroImageUrl.trim() : d.heroImageUrl;
  return {
    heroImageUrl: picture === '' || isFitnessPicture(picture) ? picture : d.heroImageUrl,
    headline: text(r.headline, d.headline, FITNESS_LIMITS.headline).trim() || d.headline,
    subtitle: text(r.subtitle, d.subtitle, FITNESS_LIMITS.subtitle),
    noticeTitle: text(r.noticeTitle, d.noticeTitle, FITNESS_LIMITS.noticeTitle),
    noticeText: text(r.noticeText, d.noticeText, FITNESS_LIMITS.noticeText),
    offersTitle: text(r.offersTitle, d.offersTitle, FITNESS_LIMITS.offersTitle),
    offers: (Array.isArray(r.offers) ? r.offers : d.offers)
      .filter((o) => o && typeof o === 'object' && typeof o.title === 'string' && o.title.trim() !== '')
      .slice(0, FITNESS_MAX_OFFERS)
      .map((o, i) => ({
        id: text(o.id, `offer-${i}`, 60) || `offer-${i}`,
        icon: FITNESS_OFFER_ICONS.includes(o.icon) ? o.icon : 'programme',
        title: text(o.title, '', FITNESS_LIMITS.offerTitle),
        text: text(o.text, '', FITNESS_LIMITS.offerText),
      })),
  };
}

const page = () => doc(db, 'site_content', 'fitness');

export const fitnessPageService = {
  /** `isOwn` is false while the standard texts are in use. */
  async load(): Promise<{ content: FitnessPageContent; isOwn: boolean }> {
    const snap = await getDoc(page());
    return snap.exists()
      ? { content: normalizeFitnessPage(snap.data()?.data), isOwn: true }
      : { content: DEFAULT_FITNESS_PAGE, isOwn: false };
  },
  async save(content: FitnessPageContent, uid: string): Promise<FitnessPageContent> {
    const data = normalizeFitnessPage(content);
    await setDoc(page(), { pageId: 'fitness', data, updatedAt: new Date().toISOString(), updatedBy: uid });
    return data;
  },
  /** Deletes the own texts and picture; the standard ones come back. */
  async remove(): Promise<void> {
    await deleteDoc(page());
  },
};
