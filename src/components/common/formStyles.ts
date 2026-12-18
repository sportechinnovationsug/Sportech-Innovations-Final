/**
 * Shared form-field styles in the approved Sportech design (task 3.5b).
 *
 * - Fields are 44px tall: an easy touch target on phones.
 * - Text is 16px on phones (iOS zooms the page into any field smaller than
 *   that) and 14px from the `sm` breakpoint up. Sizes are in px because the
 *   app's root font size is 14.5px, so rem-based classes would come out small.
 * - Focus: Sportech Blue border plus a soft blue ring.
 * - Errors: Signal Red border and ring (`fieldInput({ invalid: true })`).
 */

type FieldOptions = {
  /** Leave room for an icon on the left (see `fieldIconLeft`). */
  iconLeft?: boolean;
  /** Leave room for a button or icon on the right (see `fieldButtonRight`). */
  iconRight?: boolean;
  /** Show the field as wrong (red border and ring). */
  invalid?: boolean;
  /** Extra classes, e.g. text alignment for a code field. */
  extra?: string;
};

export const fieldInput = ({ iconLeft, iconRight, invalid, extra }: FieldOptions = {}) =>
  [
    'block w-full h-[44px] rounded-[12px] bg-white text-black',
    'text-[16px] sm:text-[14px] placeholder:text-[#8A8D93]',
    iconLeft ? 'pl-[40px]' : 'pl-[14px]',
    iconRight ? 'pr-[44px]' : 'pr-[14px]',
    'border transition-[border-color,box-shadow] duration-150',
    'focus:outline-none focus:ring-[3px]',
    invalid
      ? 'border-[#D21F2B] focus:border-[#D21F2B] focus:ring-[#D21F2B]/15'
      : 'border-[#C9CAC4] hover:border-[#8A8D93] focus:border-[#245BFF] focus:ring-[#245BFF]/20',
    'disabled:bg-[#F7F7F2] disabled:text-[#5E6168] disabled:cursor-not-allowed',
    extra ?? '',
  ]
    .filter(Boolean)
    .join(' ');

/** Same look as `fieldInput`, for a `<select>` (keeps the browser's arrow). */
export const fieldSelect = (options: Omit<FieldOptions, 'iconLeft' | 'iconRight'> = {}) =>
  `${fieldInput(options)} cursor-pointer`;

/** Label above a field. Always pair it with the field via htmlFor/id. */
export const fieldLabel = 'block text-[13px] font-semibold text-black mb-[6px]';

/** The "optional" or "(min 12)" note inside a label. */
export const fieldLabelNote = 'font-normal text-[#5E6168]';

/** Wrapper that positions icons and buttons inside a field. */
export const fieldWrap = 'relative';

/** 16px icon centred vertically on the left of a field. */
export const fieldIconLeft =
  'pointer-events-none absolute left-[14px] top-1/2 -translate-y-1/2 w-[16px] h-[16px] text-[#5E6168]';

/** 44px square button on the right of a field (e.g. show/hide password). */
export const fieldButtonRight =
  'absolute right-0 top-0 h-[44px] w-[44px] flex items-center justify-center rounded-r-[12px] text-[#5E6168] hover:text-black focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30 cursor-pointer';

/** Short help text under a field. */
export const fieldHint = 'mt-[6px] text-[12px] leading-snug text-[#5E6168]';

/** Short error text under a field (use with `role="alert"` or aria-describedby). */
export const fieldErrorText = 'mt-[6px] text-[12px] leading-snug font-medium text-[#D21F2B]';
