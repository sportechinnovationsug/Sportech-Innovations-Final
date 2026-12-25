/** What the "Featured" card needs to know to put its choices in order. */
export interface FeaturedCandidate {
  slideKind: string;
  talkRef?: { status?: string; featured?: boolean };
  showcaseRef?: { featured?: boolean };
}

export const isUpcomingSlide = (slide: FeaturedCandidate): boolean =>
  slide.slideKind === 'upcoming_poster' || slide.talkRef?.status === 'scheduled';

const rank = (slide: FeaturedCandidate): number => {
  if (slide.talkRef?.status === 'live') return 0;
  if (isUpcomingSlide(slide)) return 3;
  return slide.talkRef?.featured || slide.showcaseRef?.featured ? 1 : 2;
};

/**
 * Order for the Podcast page's "Featured" card, whose first item is what every visitor sees:
 * live now, then episodes marked featured, then others that can be played, then upcoming ones.
 * Items of the same kind keep the order they came in.
 */
export function orderFeaturedSlides<T extends FeaturedCandidate>(slides: T[]): T[] {
  return slides
    .map((slide, index) => ({ slide, index, r: rank(slide) }))
    .sort((a, b) => a.r - b.r || a.index - b.index)
    .map(({ slide }) => slide);
}

/** Soonest first; sessions without a date go last, in the order they came in. */
export function bySoonest(a: { scheduledStart?: string }, b: { scheduledStart?: string }): number {
  const time = (iso?: string) => {
    const ms = iso ? new Date(iso).getTime() : NaN;
    return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
  };
  return time(a.scheduledStart) - time(b.scheduledStart);
}

/** Plain countdown for a card, e.g. "in 14 days". Empty when there is no valid date. */
export function startsInLabel(iso?: string, nowMs: number = Date.now()): string {
  const ms = iso ? new Date(iso).getTime() - nowMs : NaN;
  if (Number.isNaN(ms)) return '';
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 1) return 'starting soon';
  if (hours < 24) return hours === 1 ? 'in 1 hour' : `in ${hours} hours`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'in 1 day' : `in ${days} days`;
}
