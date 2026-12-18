/**
 * Shared look of the Sportech top bar (design direction v2, task 3.3).
 * Every service's top bar uses these classes, so a design change is made once.
 * Black capsule, white text, Sportech Blue for the main action and the open menu,
 * touch targets of 40 px on the smallest phones and 44 px from 390 px up.
 */

/** Sticky wrapper around the bar. `overlayHero` lets a page hero sit underneath. */
export const topBarWrapper = (overlayHero?: boolean) =>
  `sticky top-0 z-50 ${overlayHero ? 'h-0 overflow-visible ' : ''}w-full max-w-full pointer-events-none`;

/** Inset around the floating capsule. */
export const topBarInset = (overlayHero?: boolean) =>
  `w-full px-2 min-[380px]:px-3 sm:px-5 lg:px-10 pt-2 sm:pt-3 lg:pt-3.5${overlayHero ? '' : ' pb-1.5'}`;

/** The black capsule itself. */
export const topBarCapsule =
  'pointer-events-auto relative z-50 mx-auto max-w-[1440px] rounded-full bg-black text-white shadow-[0_14px_34px_-12px_rgba(0,0,0,0.5)] pl-3 pr-1.5 min-[360px]:pl-3.5 min-[390px]:pl-4 sm:pl-5 sm:pr-2 lg:pl-7';

/** Row inside the capsule. */
export const topBarRow =
  'h-[52px] min-[390px]:h-[56px] sm:h-[60px] lg:h-[64px] flex items-center justify-between gap-0.5 min-[360px]:gap-1 min-[390px]:gap-1.5 sm:gap-2 lg:gap-3 min-w-0';

const focusRing =
  'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]';

/** Round icon-only button (search toggle, help on phones). */
export const topBarIconButton =
  `w-[40px] h-[40px] min-[390px]:w-[44px] min-[390px]:h-[44px] shrink-0 rounded-full flex items-center justify-center text-white hover:bg-[#1C1C1F] transition-colors cursor-pointer ${focusRing}`;

/** Text button without a fill (Enquire, Help Desk, Bag). Has no display value: add `inline-flex`, or e.g. `hidden md:inline-flex`. */
export const topBarGhostButton =
  `min-w-[40px] min-h-[40px] min-[390px]:min-w-[44px] min-[390px]:min-h-[44px] shrink-0 px-2.5 lg:px-3.5 rounded-full items-center justify-center gap-1.5 text-[13px] lg:text-sm font-semibold text-white hover:bg-[#1C1C1F] transition-colors cursor-pointer whitespace-nowrap ${focusRing}`;

/** Explore / menu trigger: outlined, turns blue while its menu is open. */
export const topBarMenuButton = (open: boolean) =>
  `min-w-[40px] min-h-[40px] min-[390px]:min-w-[44px] min-[390px]:min-h-[44px] shrink-0 px-2.5 sm:px-4 rounded-full inline-flex items-center justify-center gap-1.5 text-[13px] lg:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${focusRing} ${
    open ? 'bg-[#245BFF] text-white' : 'text-white shadow-[inset_0_0_0_1.5px_#3A3B40] hover:bg-[#1C1C1F]'
  }`;

/** The blue main action (Get started / Join). */
export const topBarPrimaryButton =
  `min-h-[40px] min-[390px]:min-h-[44px] shrink-0 px-3 min-[360px]:px-3.5 sm:px-4 lg:px-5 rounded-full inline-flex items-center justify-center gap-1.5 bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-[13px] lg:text-sm transition-colors cursor-pointer whitespace-nowrap ${focusRing}`;

/** Signed-in account button (avatar, name on wide screens). */
export const topBarAccountButton =
  `min-w-[40px] min-[390px]:min-w-[44px] min-h-[40px] min-[390px]:min-h-[44px] shrink-0 pl-1 pr-1 xl:pr-3 rounded-full inline-flex items-center gap-2 text-white hover:bg-[#1C1C1F] transition-colors cursor-pointer ${focusRing}`;

/** Avatar circle inside the account button. */
export const topBarAvatar =
  'w-[32px] h-[32px] min-[390px]:w-[36px] min-[390px]:h-[36px] rounded-full bg-[#245BFF] flex items-center justify-center text-xs font-bold text-white overflow-hidden shrink-0';

/** Count badge on a bar button (Shop bag). Sits on the button's corner; the button needs `relative`. */
export const topBarBadge =
  'absolute -top-0.5 -right-0.5 bg-[#245BFF] text-white text-[11px] font-bold min-w-[20px] h-[20px] px-1 rounded-full flex items-center justify-center tabular-nums ring-2 ring-black';

/** Search field inside the bar (wide screens). */
export const topBarSearchInput =
  'w-full min-h-11 pl-10 pr-20 bg-[#1C1C1F] border border-[#2E2F33] rounded-full text-sm text-white placeholder-[#9A9DA4] focus:outline-none focus:ring-2 focus:ring-[#245BFF] transition-colors';

/** Search submit button inside the field. */
export const topBarSearchSubmit =
  `absolute inset-y-1 right-1 px-3.5 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] text-white flex items-center justify-center transition-colors cursor-pointer ${focusRing}`;

/** Panel that drops under the bar on phones (search drawer). */
export const topBarDrawer =
  'pointer-events-auto mx-auto max-w-[1440px] mt-2 rounded-[20px] bg-black text-white shadow-[0_14px_34px_-12px_rgba(0,0,0,0.5)] p-2.5';

/** Search field inside the phone drawer. */
export const topBarDrawerInput =
  'w-full min-h-11 pl-10 pr-16 bg-[#1C1C1F] border border-[#2E2F33] rounded-[14px] text-sm text-white placeholder-[#9A9DA4] focus:outline-none focus:ring-2 focus:ring-[#245BFF]';

/* ---------- Phone Explore menu (task 3.3d): covers the whole screen below md ---------- */

/** The full-screen panel. Scrolls on its own; the header stays on top. */
export const topBarPhoneMenu =
  'md:hidden fixed inset-0 z-[60] pointer-events-auto bg-[#F7F7F2] text-black overflow-y-auto overscroll-contain';

/** Black header of the phone menu, echoing the top bar. */
export const topBarPhoneMenuHeader =
  'sticky top-0 z-10 bg-black text-white px-4 min-[390px]:px-5 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] min-h-[64px] flex items-center justify-between gap-3';

/** Title block in the header: "EXPLORE" in the scoreboard font, the service below it. */
export const topBarPhoneMenuTitle = 'min-w-0 flex flex-col gap-0.5';

/** Close button in the header (44 px). */
export const topBarPhoneMenuClose =
  `w-[44px] h-[44px] shrink-0 rounded-full flex items-center justify-center text-white shadow-[inset_0_0_0_1.5px_#3A3B40] hover:bg-[#1C1C1F] transition-colors cursor-pointer ${focusRing}`;

/** Body under the header that holds the sections. */
export const topBarPhoneMenuBody =
  'p-3 min-[390px]:p-4 space-y-2 pb-[max(1rem,env(safe-area-inset-bottom))]';

/** One section card (a heading and, when open, its links). */
export const topBarPhoneMenuSection = 'rounded-[14px] overflow-hidden bg-white border border-[#E6E6E0]';

/** A section's heading row: at least 56 px tall, blue while open. */
export const topBarPhoneMenuRow = (active: boolean) =>
  `w-full min-h-[56px] text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${focusRing} ${
    active ? 'bg-[#EEF2FF] text-[#245BFF]' : 'text-black hover:bg-[#F7F7F2]'
  }`;
