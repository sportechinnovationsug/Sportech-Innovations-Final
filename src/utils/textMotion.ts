/**
 * How text appears on the public pages: a title rises once into its place from behind a clean edge,
 * and the small text next to it follows softly. It plays one time, at its own speed, and then stands still.
 *
 * Safe by design: the text is always there and visible in the page. Only the browser's animation
 * covers it for a moment, so without this code, or with "reduce motion", everything simply shows.
 */
const TITLES = 'h1, h2, h3';
const TEXTS = ':is(h1, h2, h3) + p, p:has(+ :is(h1, h2, h3))';
/** Windows, forms, footers and moving bands keep their own calm; working pages do not carry the mark at all. */
const LEFT_ALONE = '[role="dialog"], [role="alert"], [role="status"], [aria-live], form, footer, nav, .partner-marquee-viewport, .sr-only';

export const SMOOTH_STOP = 'cubic-bezier(0.22, 1, 0.36, 1)';
export const TITLE_MS = 750;
export const TEXT_MS = 650;
const STEP_MS = 70;
const LONGEST_WAIT_MS = 280;

const RISE: Keyframe[] = [
  { translate: '0 110%', clipPath: 'inset(-0.5em -0.5em 110% -0.5em)', offset: 0 },
  { translate: '0 0', clipPath: 'inset(-0.5em -0.5em -0.5em -0.5em)', offset: 1 },
];
const FOLLOW: Keyframe[] = [{ opacity: 0, translate: '0 12px', offset: 0 }];
/** A title that is a button over its whole card: only its color comes in, so a quick tap still hits the card. */
const SOFT: Keyframe[] = [{ opacity: 0, offset: 0 }];

const isTitle = (el: Element) => /^H[1-3]$/.test(el.tagName);

export function startTextMotion(root: HTMLElement): () => void {
  if (typeof IntersectionObserver === 'undefined' || typeof MutationObserver === 'undefined' || !root.animate) return () => undefined;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const seen = new WeakSet<Element>();

  const show = (els: HTMLElement[]) => {
    const now = els
      .filter((el) => !seen.has(el))
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ box }) => box.height > 0)
      .sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left);
    let place = 0;
    for (const { el, box } of now) {
      seen.add(el);
      arriving.unobserve(el);
      // Already passed (the person scrolls back up), or on its way in another movement: leave it.
      if (calm.matches || box.top < 0 || getComputedStyle(el).translate !== 'none') continue;
      const title = isTitle(el);
      el.animate(title ? (el.querySelector('a, button') ? SOFT : RISE) : FOLLOW, {
        duration: title ? TITLE_MS : TEXT_MS,
        // Text at the lower edge waits a moment, so that it is seen when it moves.
        delay: Math.min(place * STEP_MS, LONGEST_WAIT_MS) + (box.top > window.innerHeight * 0.9 ? 160 : 0),
        easing: SMOOTH_STOP,
        fill: 'backwards',
      });
      place += 1;
    }
  };

  // A little below the screen, so that nothing is seen before it starts.
  const arriving = new IntersectionObserver(
    (entries) => show(entries.filter((e) => e.isIntersecting).map((e) => e.target as HTMLElement)),
    { rootMargin: '0px 0px 40px 0px' }
  );

  const meet = (scope: Element) => {
    const found = [...scope.querySelectorAll<HTMLElement>(`${TITLES}, ${TEXTS}`)];
    if (scope instanceof HTMLElement && scope.matches(`${TITLES}, ${TEXTS}`)) found.push(scope);
    const fresh = found.filter((el) => !seen.has(el) && el.closest('[data-text-motion]') && !el.closest(LEFT_ALONE));
    // What is on the screen at once starts before it is painted; the rest waits for its turn.
    const onScreen = fresh.filter((el) => {
      const box = el.getBoundingClientRect();
      return box.height > 0 && box.top < window.innerHeight && box.bottom > 0;
    });
    show(onScreen);
    fresh.forEach((el) => !seen.has(el) && arriving.observe(el));
  };

  const changes = new MutationObserver((list) => {
    const added = new Set<Element>();
    for (const change of list) change.addedNodes.forEach((n) => n instanceof Element && n.isConnected && added.add(n));
    added.forEach(meet);
  });
  changes.observe(root, { childList: true, subtree: true });
  meet(root);

  return () => {
    changes.disconnect();
    arriving.disconnect();
  };
}
