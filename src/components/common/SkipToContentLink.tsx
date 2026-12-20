import React from 'react';

/**
 * "Skip to main content" link (WCAG 2.4.1). Hidden until a keyboard user presses Tab,
 * then shown at the top-left. It moves focus to the page's main heading (the first
 * visible h1 inside <main>), which comes right after each section's top bar, so
 * keyboard users skip the navigation on every page.
 */
export function findMainContentTarget(root: ParentNode = document): HTMLElement | null {
  const main = root.querySelector<HTMLElement>('main');
  if (!main) return null;
  const headings = Array.from(main.querySelectorAll<HTMLElement>('h1'));
  const visible = headings.find((h) => h.getClientRects().length > 0);
  return visible || main;
}

const SkipToContentLink: React.FC = () => {
  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const target = findMainContentTarget();
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  };

  return (
    <a
      href="#main-content"
      onClick={handleClick}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[300] focus:rounded-full focus:bg-black focus:text-white focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#6B91FF]"
    >
      Skip to main content
    </a>
  );
};

export default SkipToContentLink;
