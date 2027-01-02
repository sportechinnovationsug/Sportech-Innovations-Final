/**
 * Shared look of the Sportech top bar (design direction v2, task 3.3).
 * Every service's top bar uses these classes, so a design change is made once.
 * Milky glass in a rounded rectangle with a blue left edge (`st-milk-glass` in index.css, like the sign-in window), black text, Sportech Blue for the main action and the open menu,
 * touch targets of 36 px on phones under 360 px, 40 px up to 413 px and 44 px from 414 px up
 * (sized so a signed-in bar with every button fits without overlap).
 */

/** Sticky wrapper around the bar. `overlayHero` lets a page hero sit underneath. */
export const topBarWrapper = (overlayHero?: boolean) =>
  `sticky top-0 z-50 ${overlayHero ? 'h-0 overflow-visible ' : ''}w-full max-w-full pointer-events-none`;

/** Inset around the floating bar. */
export const topBarInset = (overlayHero?: boolean) =>
  `w-full px-2 min-[380px]:px-3 sm:px-5 lg:px-10 pt-2 sm:pt-3 lg:pt-3.5${overlayHero ? '' : ' pb-1.5'}`;

/** The milky bar itself. */
export const topBarCapsule =
  'pointer-events-auto relative z-50 mx-auto max-w-[1440px] rounded-[16px] lg:rounded-[18px] st-milk-glass text-black pl-2.5 pr-1.5 min-[360px]:pl-3.5 min-[414px]:pl-4 sm:pl-5 sm:pr-2 lg:pl-7';

/** Row inside the bar. */
export const topBarRow =
  'h-[52px] min-[414px]:h-[56px] sm:h-[60px] lg:h-[64px] flex items-center justify-between gap-0.5 min-[360px]:gap-1 min-[414px]:gap-1.5 sm:gap-2 lg:gap-3 min-w-0';

const focusRing =
  'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]';

/** Icon-only button (search toggle, help on phones). */
export const topBarIconButton =
  `w-[36px] h-[36px] min-[360px]:w-[40px] min-[360px]:h-[40px] min-[414px]:w-[44px] min-[414px]:h-[44px] shrink-0 rounded-[12px] flex items-center justify-center text-black hover:bg-[#EAF0FF] hover:text-[#1A46D6] transition-colors cursor-pointer ${focusRing}`;

/** Text button without a fill (Enquire, Help Desk, Bag). Has no display value: add `inline-flex`, or e.g. `hidden md:inline-flex`. */
export const topBarGhostButton =
  `min-w-[36px] min-h-[36px] min-[360px]:min-w-[40px] min-[360px]:min-h-[40px] min-[414px]:min-w-[44px] min-[414px]:min-h-[44px] shrink-0 px-2.5 lg:px-3.5 rounded-[12px] items-center justify-center gap-1.5 text-[13px] lg:text-sm font-semibold text-black hover:bg-[#EAF0FF] hover:text-[#1A46D6] transition-colors cursor-pointer whitespace-nowrap ${focusRing}`;

/** Explore / menu trigger: light blue, turns full blue while its menu is open. */
export const topBarMenuButton = (open: boolean) =>
  `min-w-[36px] min-h-[36px] min-[360px]:min-w-[40px] min-[360px]:min-h-[40px] min-[414px]:min-w-[44px] min-[414px]:min-h-[44px] shrink-0 px-2.5 sm:px-4 rounded-[12px] inline-flex items-center justify-center gap-1.5 text-[13px] lg:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${focusRing} ${
    open ? 'bg-[#245BFF] text-white' : 'bg-[#E9EFFF] text-[#1A46D6] hover:bg-[#DCE6FF]'
  }`;

/** The blue main action (Get started / Join). */
export const topBarPrimaryButton =
  `min-h-[36px] min-[360px]:min-h-[40px] min-[414px]:min-h-[44px] shrink-0 px-3 min-[360px]:px-3.5 sm:px-4 lg:px-5 rounded-[12px] inline-flex items-center justify-center gap-1.5 bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-[13px] lg:text-sm transition-colors cursor-pointer whitespace-nowrap ${focusRing}`;

/** Signed-in account button (avatar, name on wide screens). */
export const topBarAccountButton =
  `min-w-[36px] min-[360px]:min-w-[40px] min-[414px]:min-w-[44px] min-h-[36px] min-[360px]:min-h-[40px] min-[414px]:min-h-[44px] shrink-0 pl-1 pr-1 xl:pr-3 rounded-[12px] inline-flex items-center gap-2 text-black hover:bg-[#EAF0FF] hover:text-[#1A46D6] transition-colors cursor-pointer ${focusRing}`;

/** Avatar circle inside the account button. */
export const topBarAvatar =
  'w-[30px] h-[30px] min-[360px]:w-[32px] min-[360px]:h-[32px] min-[414px]:w-[36px] min-[414px]:h-[36px] rounded-full bg-[#245BFF] flex items-center justify-center text-xs font-bold text-white overflow-hidden shrink-0';

/** Count badge on a bar button (Shop bag). Sits on the button's corner; the button needs `relative`. */
export const topBarBadge =
  'absolute -top-0.5 -right-0.5 bg-[#245BFF] text-white text-[11px] font-bold min-w-[20px] h-[20px] px-1 rounded-full flex items-center justify-center tabular-nums ring-2 ring-white';

/** Search field inside the bar (wide screens). */
export const topBarSearchInput =
  'w-full min-h-11 pl-10 pr-20 placeholder-shown:pr-11 bg-white border border-[#CDD2DC] hover:border-[#245BFF] rounded-[12px] text-sm text-black placeholder-[#5E6168] focus:outline-none focus:ring-2 focus:ring-[#245BFF] transition-colors';

/** Search submit button inside the field. */
export const topBarSearchSubmit =
  `absolute inset-y-1 right-1 px-3 rounded-[9px] text-[#1A46D6] hover:bg-[#E9EFFF] flex items-center justify-center transition-colors cursor-pointer ${focusRing}`;

/** Panel that drops under the bar on phones (search drawer). */
export const topBarDrawer =
  'pointer-events-auto relative mx-auto max-w-[1440px] mt-2 rounded-[16px] st-milk-glass text-black p-2.5 pl-3.5';

/** Search field inside the phone drawer. */
export const topBarDrawerInput =
  'w-full min-h-11 pl-10 pr-16 bg-white border border-[#CDD2DC] rounded-[14px] text-sm text-black placeholder-[#5E6168] focus:outline-none focus:ring-2 focus:ring-[#245BFF]';

/* ---------- Phone Explore menu (task 3.3d): covers the whole screen below md ---------- */

/** The full-screen panel. Scrolls on its own; the header stays on top. */
export const topBarPhoneMenu =
  'md:hidden fixed inset-0 z-[60] pointer-events-auto bg-[#F7F7F2] text-black overflow-y-auto overscroll-contain';

/** Milky header of the phone menu, echoing the top bar. */
export const topBarPhoneMenuHeader =
  'sticky top-0 z-10 st-milk-glass st-milk-glass-head text-black px-4 min-[390px]:px-5 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] min-h-[64px] flex items-center justify-between gap-3';

/** Title block in the header: "EXPLORE" in the scoreboard font, the service below it. */
export const topBarPhoneMenuTitle = 'min-w-0 flex flex-col gap-0.5';

/** Close button in the header (44 px). */
export const topBarPhoneMenuClose =
  `w-[44px] h-[44px] shrink-0 rounded-[12px] flex items-center justify-center bg-[#E9EFFF] text-[#1A46D6] hover:bg-[#DCE6FF] transition-colors cursor-pointer ${focusRing}`;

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

/* ---------- Drop-down menus under the bar (Help, account), task 10.1f ---------- */

const menuFocus =
  'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#245BFF]';

/** White panel that drops under a bar button. `width` is the widest it gets on large screens; on phones it spans the screen under the bar. */
export const topBarMenuPanel = (width: '16.5rem' | '20rem' | '22rem' = '20rem') =>
  `absolute right-0 top-full mt-2 ${
    width === '16.5rem' ? 'w-[min(92vw,17.5rem)]' : width === '22rem' ? 'w-[min(92vw,22rem)]' : 'w-[min(92vw,20rem)]'
  } max-md:fixed max-md:inset-x-2 max-md:w-auto max-md:mt-0 max-md:top-[64px] min-[414px]:max-md:top-[70px] sm:max-md:top-[80px] max-h-[75dvh] overflow-y-auto bg-white border border-[#E2E2DC] rounded-[18px] shadow-[0_18px_44px_-14px_rgba(0,0,0,0.35)] p-2 z-50 text-black`;

/** Heading block at the top of a menu. */
export const topBarMenuHeader = 'px-2.5 pt-1.5 pb-2.5 mb-1 border-b border-[#EDEDE8]';
export const topBarMenuHeading = 'text-[15px] font-bold text-black leading-tight';
export const topBarMenuSub = 'text-[12px] text-[#5E6168] mt-0.5 leading-snug';

/** A row with an icon tile, a title and a short hint. */
export const topBarMenuItem = `w-full text-left px-2 py-2 rounded-[12px] flex items-center gap-3 hover:bg-[#F5F5F0] transition-colors cursor-pointer ${menuFocus}`;
/** The blue icon tile at the start of a row. */
export const topBarMenuIcon =
  'w-9 h-9 shrink-0 rounded-[10px] bg-[#EEF2FF] text-[#245BFF] flex items-center justify-center';
export const topBarMenuTitle = 'text-[14px] font-semibold text-black leading-tight';
export const topBarMenuHint = 'text-[12px] text-[#5E6168] leading-snug mt-0.5';

/** A plain one-line row (icon and label). */
export const topBarMenuLink = `w-full text-left px-2.5 min-h-[40px] py-2 rounded-[12px] flex items-center gap-3 text-[14px] font-medium text-black hover:bg-[#F5F5F0] transition-colors cursor-pointer ${menuFocus}`;

/** A group of rows under a thin divider, with an optional small label. */
export const topBarMenuSection = 'mt-1 pt-1 border-t border-[#EDEDE8] space-y-0.5';
export const topBarMenuLabel = 'px-2.5 pt-1.5 pb-0.5 text-[12px] font-medium text-[#5E6168]';
