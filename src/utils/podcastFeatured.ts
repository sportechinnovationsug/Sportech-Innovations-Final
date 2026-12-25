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
