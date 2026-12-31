import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * A row of cards that slides sideways (owner's wish, 31 Dec 2026: no card and no word is ever cut in half).
 *
 * A whole number of cards fits the row on every screen: 1 on a phone, up to 5 on a very wide one. The row stands
 * still while people read, moves by one card every few seconds, and stops while somebody uses it.
 */

/** The part that slides. Its width decides how many cards fit. */
export const cardRowViewport =
  '@container w-full max-w-full min-w-0 overflow-x-auto snap-x snap-mandatory scroll-px-1 touch-auto py-3 -my-1 px-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] focus:outline-none';

/** One set of cards inside the row. */
export const cardRowSet = 'flex items-stretch gap-4 pr-4 shrink-0';

/** The width of one card. */
export const cardRowCard =
  'shrink-0 snap-start w-[100cqw] @min-[500px]:w-[calc((100cqw-16px)/2)] @min-[780px]:w-[calc((100cqw-32px)/3)] @min-[1060px]:w-[calc((100cqw-48px)/4)] @min-[1500px]:w-[calc((100cqw-64px)/5)]';

/** Small cards (a picture, a name and a button): 2 on a phone, up to 6. */
export const cardRowSmallCard =
  'shrink-0 snap-start w-[calc((100cqw-16px)/2)] @min-[500px]:w-[calc((100cqw-32px)/3)] @min-[780px]:w-[calc((100cqw-48px)/4)] @min-[1060px]:w-[calc((100cqw-64px)/5)] @min-[1500px]:w-[calc((100cqw-80px)/6)]';

const GAP = 16;
const REST_MS = 6000;

export const useCardRow = ({ count, loop, reverse = false }: { count: number; loop: boolean; reverse?: boolean }) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const firstCopyRef = useRef<HTMLDivElement | null>(null);
  const quietUntil = useRef(0);
  const [place, setPlace] = useState(0);

  const cardStep = () => {
    const card = firstCopyRef.current?.firstElementChild as HTMLElement | null;
    return card ? card.offsetWidth + GAP : 0;
  };
  const calm = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  const move = useCallback(
    (direction: 'prev' | 'next', cards = 1) => {
      const row = viewportRef.current;
      const one = cardStep();
      if (!row || !one) return;
      const step = one * cards;
      let from = Math.round(row.scrollLeft / one) * one;
      const set = firstCopyRef.current?.offsetWidth || 0;
      if (loop && set) {
        // The second set of cards looks the same, so this jump cannot be seen.
        if (direction === 'next' && from >= set - 1) from -= set;
        if (direction === 'prev' && from < step) from += set;
        row.scrollTo({ left: from, behavior: 'instant' });
      }
      row.scrollTo({ left: from + (direction === 'next' ? step : -step), behavior: calm() ? 'instant' : 'smooth' });
    },
    [loop]
  );

  /** For the arrows: two cards at a time where there is room. */
  const go = useCallback(
    (direction: 'prev' | 'next') => {
      quietUntil.current = Date.now() + REST_MS * 2;
      move(direction, (viewportRef.current?.clientWidth || 0) >= 780 ? 2 : 1);
    },
    [move]
  );

  useEffect(() => {
    const row = viewportRef.current;
    if (!row || !count) return;
    const onScroll = () => {
      const one = cardStep();
      if (one) setPlace(Math.round(row.scrollLeft / one) % count);
    };
    const used = () => {
      quietUntil.current = Date.now() + REST_MS * 2;
    };
    row.addEventListener('scroll', onScroll, { passive: true });
    row.addEventListener('pointerdown', used);
    row.addEventListener('touchmove', used, { passive: true });
    row.addEventListener('wheel', used, { passive: true });
    const timer = window.setInterval(() => {
      if (!loop || calm() || document.hidden || Date.now() < quietUntil.current) return;
      if (row.matches(':hover') || row.contains(document.activeElement) || row.querySelector('[aria-expanded="true"]')) return;
      const box = row.getBoundingClientRect();
      if (box.bottom < 0 || box.top > window.innerHeight) return;
      move(reverse ? 'prev' : 'next');
    }, REST_MS);
    return () => {
      row.removeEventListener('scroll', onScroll);
      row.removeEventListener('pointerdown', used);
      row.removeEventListener('touchmove', used);
      row.removeEventListener('wheel', used);
      window.clearInterval(timer);
    };
  }, [count, loop, reverse, move]);

  return { viewportRef, firstCopyRef, go, place };
};

/** Arrows and "2 of 6" under a row, for phones, where one card fills the row. `always`: on wider screens too. */
export const CardRowSteps: React.FC<{ place: number; count: number; name: string; onDark?: boolean; always?: boolean; onGo: (d: 'prev' | 'next') => void }> = ({
  place,
  count,
  name,
  onDark = false,
  always = false,
  onGo,
}) => {
  if (count < 2) return null;
  const button = `flex h-11 w-11 items-center justify-center rounded-full border transition-colors cursor-pointer focus:outline-none focus-visible:ring-[3px] ${
    onDark ? 'border-white/40 bg-white/15 text-white focus-visible:ring-white' : 'border-[#D9D9D2] bg-white text-black focus-visible:ring-[#245BFF]'
  }`;
  return (
    <div className={`mt-3 flex items-center justify-center gap-4 ${always ? '' : 'sm:hidden'}`}>
      <button type="button" className={button} aria-label={`Previous: ${name}`} onClick={() => onGo('prev')}>
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <span className={`min-w-[64px] text-center text-[13px] font-semibold tabular-nums ${onDark ? 'text-white' : 'text-[#5E6168]'}`}>
        {place + 1} of {count}
      </span>
      <button type="button" className={button} aria-label={`Next: ${name}`} onClick={() => onGo('next')}>
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
};

/** The whole row, for places without their own arrows. The cards are drawn twice, so that the row can go round. */
export const CardRow: React.FC<{ count: number; name: string; children: (copy: number) => React.ReactNode }> = ({ count, name, children }) => {
  const loop = count > 1;
  const { viewportRef, firstCopyRef, go, place } = useCardRow({ count, loop });
  return (
    <div role="group" aria-roledescription="carousel" aria-label={name}>
      <div ref={viewportRef} className={cardRowViewport}>
        <div className="flex w-max items-stretch">
          {(loop ? [0, 1] : [0]).map((copy) => (
            <div key={copy} ref={copy === 0 ? firstCopyRef : undefined} aria-hidden={copy === 1} className={cardRowSet}>
              {children(copy)}
            </div>
          ))}
        </div>
      </div>
      <CardRowSteps always place={place} count={count} name={name} onGo={go} />
    </div>
  );
};
