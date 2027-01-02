/**
 * Shared card styles in the approved Sportech design (task 3.5c).
 *
 * White card, light border, 16px corners, a soft lift on hover, and a clear
 * keyboard focus ring. Black titles, grey details, Sportech Blue for the main
 * action, Pitch Green only for "free"/success. Sizes are in px because the
 * app's root font size is 14.5px.
 */

/** The card surface. */
export const cardSurface =
  'bg-white text-black border border-[#E6E6E0] rounded-[16px] shadow-[0_1px_2px_rgba(0,0,0,0.05)]';

/**
 * Hover lift and keyboard focus ring for a card that opens something.
 * `onColor`: the card sits on a blue or dark background, so the focus ring
 * is white instead of blue.
 */
export const cardInteractive = (onColor = false) =>
  [
    'group cursor-pointer transition-[transform,box-shadow,border-color] duration-200',
    'hover:-translate-y-1 hover:border-[#C9CAC4] hover:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.35)]',
    'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
    'focus:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2',
    onColor
      ? 'focus-visible:ring-white focus-visible:ring-offset-[#245BFF]'
      : 'focus-visible:ring-[#245BFF] focus-visible:ring-offset-white',
  ].join(' ');

/**
 * Accessible "whole card opens something" pattern (task 9.8d).
 *
 * The card itself is not a button. Its title is a real <button> whose invisible
 * ::after layer stretches over the whole card, so a click or tap anywhere still
 * opens it, while screen readers hear a normal button named by the visible title.
 * Small buttons inside the card (e.g. "+") add `cardOverlayAbove` so they sit on
 * top of that layer and stay separate buttons.
 *
 * Use `cardInteractiveWithin` on the card (it needs `relative`) and
 * `cardStretchedButton` on the title's button.
 */
export const cardInteractiveWithin = (onColor = false) =>
  [
    'relative group cursor-pointer transition-[transform,box-shadow,border-color] duration-200',
    'hover:-translate-y-1 hover:border-[#C9CAC4] hover:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.35)]',
    'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
    'has-[[data-card-target]:focus-visible]:ring-[3px] has-[[data-card-target]:focus-visible]:ring-offset-2',
    onColor
      ? 'has-[[data-card-target]:focus-visible]:ring-white has-[[data-card-target]:focus-visible]:ring-offset-[#245BFF]'
      : 'has-[[data-card-target]:focus-visible]:ring-[#245BFF] has-[[data-card-target]:focus-visible]:ring-offset-white',
  ].join(' ');

/** The title's button: inherits the title's look and covers the whole card. */
export const cardStretchedButton =
  'text-left [font:inherit] [letter-spacing:inherit] text-inherit bg-transparent border-0 p-0 m-0 cursor-pointer focus:outline-none after:absolute after:inset-0 after:z-[1] after:content-[""]';

/** Put on small buttons inside a card so they stay clickable above the card's layer. */
export const cardOverlayAbove = 'relative z-[2]';

/** Picture area at the top of a card (give it a height). */
export const cardMedia = 'relative w-full overflow-hidden rounded-[12px] bg-black';

/** Shown in `cardMedia` when there is no picture: black panel, grey icon. */
export const cardMediaFallback =
  'w-full h-full flex items-center justify-center bg-[radial-gradient(circle_at_30%_20%,#2E2F33_0%,#000_70%)] text-[#9A9DA4]';

/** Zoom on the picture when the card is hovered. */
export const cardMediaImage =
  'w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100';

/** Small label on top of a picture (category, level…). */
export const cardChip =
  'inline-flex items-center gap-1 max-w-full wrap-break-word px-2.5 py-[3px] rounded-full bg-black/75 backdrop-blur-sm text-white text-[11px] font-semibold';

/** Small label on white (inside the card body). */
export const cardChipLight =
  'inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full bg-[#F7F7F2] border border-[#E6E6E0] text-black text-[11px] font-semibold';

/** Round icon button on top of a picture (share, quick add…). 40px. */
export const cardIconButton =
  'w-[40px] h-[40px] rounded-full bg-black/75 hover:bg-[#245BFF] text-white flex items-center justify-center transition-colors cursor-pointer focus:outline-none focus-visible:ring-[3px] focus-visible:ring-white';

export const cardTitle =
  'text-[15px] font-bold leading-snug text-black wrap-break-word transition-colors group-hover:text-[#245BFF]';

export const cardText = 'text-[13px] leading-relaxed text-[#5E6168]';

export const cardMeta = 'text-[12px] text-[#5E6168]';

export const cardDivider = 'border-t border-[#EDEDE7]';

export const cardPrice = 'text-[16px] font-extrabold tracking-tight text-black';

export const cardPriceNote = 'text-[12px] font-semibold text-[#5E6168]';

/** "Free" tag in Pitch Green. */
export const cardFreeTag =
  'inline-flex items-center px-2.5 py-[3px] rounded-full bg-[#10803F]/10 text-[#0D7036] text-[11px] font-bold uppercase tracking-wide';

/** "Coming soon", on a course without lesson content. */
export const cardSoonTag =
  'inline-flex items-center px-2.5 py-[3px] rounded-full bg-[#245BFF]/10 text-[#1A46D6] text-[11px] font-bold uppercase tracking-wide';

/** Text link for the card's main action ("View syllabus →"). */
export const cardAction =
  'inline-flex items-center gap-1 text-[13px] font-semibold text-[#245BFF] transition-transform group-hover:translate-x-0.5';
