import React, { useEffect, useId, useRef, useState } from 'react';

interface ReadMoreProps {
  children: React.ReactNode;
  /** How many lines show before the text is folded. */
  lines?: number;
  /** The look of the text itself. */
  className?: string;
  /**
   * The text sits inside a card that is itself a button or a link, and opens the full text.
   * Then "Read more" is only a sign: a button inside a button does not work.
   */
  insideButton?: boolean;
  /** The text sits on a dark or coloured background. */
  onDark?: boolean;
}

/**
 * A long text that folds to a few lines, with "Read more" to open it (owner's wish, 31 Dec 2026).
 * The button shows only when words are really hidden on this screen, and is checked again when the size changes.
 */
export const ReadMore: React.FC<ReadMoreProps> = ({ children, lines = 3, className = '', insideButton = false, onDark = false }) => {
  const text = useRef<HTMLElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [folded, setFolded] = useState(false);

  useEffect(() => {
    const el = text.current;
    if (!el || open) return;
    const check = () => setFolded(el.scrollHeight > el.clientHeight + 1);
    check();
    // The words take more or less room once the site's own letters have arrived.
    // The folded box keeps its height then, so the size watcher below does not notice it.
    void document.fonts?.ready.then(check);
    document.fonts?.addEventListener?.('loadingdone', check);
    const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    watcher?.observe(el);
    return () => {
      document.fonts?.removeEventListener?.('loadingdone', check);
      watcher?.disconnect();
    };
  }, [open, lines, children]);

  const fold: React.CSSProperties = open
    ? {}
    : { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: lines, overflow: 'hidden' };
  const look = `text-[13px] font-semibold ${onDark ? 'text-white underline underline-offset-2' : 'text-[#245BFF]'}`;

  if (insideButton) {
    return (
      <span data-read-more-box className="block">
        <span ref={text} className={`block wrap-break-word ${className}`} style={fold}>{children}</span>
        {folded && <span aria-hidden="true" className={`mt-1 block ${look}`}>Read more</span>}
      </span>
    );
  }
  return (
    <div data-read-more-box>
      <p ref={text as React.RefObject<HTMLParagraphElement>} id={id} className={`wrap-break-word ${className}`} style={fold}>{children}</p>
      {(folded || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={(e) => {
            // The card around it may open something else.
            e.stopPropagation();
            setOpen(!open);
          }}
          onKeyDown={(e) => e.stopPropagation()}
          className={`relative z-[2] inline-flex min-h-[32px] cursor-pointer items-center rounded-md pr-2 hover:underline focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF] ${look}`}
        >
          {open ? 'Read less' : 'Read more'}
        </button>
      )}
    </div>
  );
};
