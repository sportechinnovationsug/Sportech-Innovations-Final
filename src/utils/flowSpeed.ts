/**
 * One speed for everything that flows sideways (owner's wish, 2 Jan 2027): the logos of "Our Sports Offer" and the
 * partners, and the card rows of `cardRow.tsx`. To change the speed of all of them, change SECONDS_PER_LOGO.
 */

/** The time in which one logo, with the space behind it, passes. */
export const SECONDS_PER_LOGO = 3.2;

/** The width of one logo and its space in PartnerLogosMarquee: w-40 gap-6, and sm:w-44 sm:gap-10. */
const LOGO_STEP = { phone: 160 + 24, wide: 176 + 40 };

/** Pixels a second, for a screen of this width. */
export const flowSpeed = (screenWidth: number): number => (screenWidth >= 640 ? LOGO_STEP.wide : LOGO_STEP.phone) / SECONDS_PER_LOGO;
