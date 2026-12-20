import { useEffect, useRef, type RefObject } from 'react';

/**
 * Keyboard and screen-reader behaviour for pop-up windows (task 9.8a, WCAG 2.1.2 / 2.4.3):
 * - when the window opens, keyboard focus moves into it;
 * - Tab and Shift+Tab stay inside the window;
 * - Escape closes it (only the top-most window when several are open);
 * - when it closes, focus returns to the button that opened it.
 *
 * Usage: `const ref = useRef<HTMLDivElement>(null); useDialogA11y(ref, { active: isOpen, onClose });`
 * and put `ref={ref}` on the element with role="dialog". Call it before any early `return null`.
 * Pass `onClose: undefined` when the window already handles Escape itself.
 */

const FOCUSABLE = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  'audio[controls]',
  'video[controls]',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Open windows, oldest first; only the last one reacts to Tab and Escape. */
const openStack: symbol[] = [];

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.closest('[inert]') || el.getAttribute('aria-hidden') === 'true') return false;
    const style = window.getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    return el.getClientRects().length > 0;
  });
}

export interface DialogA11yOptions {
  /** True while the window is shown. */
  active: boolean;
  /** Called on Escape. Leave out when the window already closes itself on Escape. */
  onClose?: () => void;
}

export function useDialogA11y(ref: RefObject<HTMLElement | null>, { active, onClose }: DialogA11yOptions): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const id = Symbol('dialog');
    openStack.push(id);
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const isTop = () => openStack[openStack.length - 1] === id;

    // Move focus in once the window has rendered.
    const frame = window.requestAnimationFrame(() => {
      const box = ref.current;
      if (!box || box.contains(document.activeElement)) return;
      const preferred = box.querySelector<HTMLElement>('[data-autofocus], [autofocus]');
      const target = preferred || getFocusableElements(box)[0] || box;
      if (target === box && !box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });

    const onKeyDown = (event: KeyboardEvent) => {
      const box = ref.current;
      if (!box || !isTop()) return;
      if (event.key === 'Escape' && onCloseRef.current) {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = getFocusableElements(box);
      if (items.length === 0) {
        event.preventDefault();
        box.focus({ preventScroll: true });
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (!box.contains(current)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && current === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && current === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKeyDown, true);
      const at = openStack.indexOf(id);
      if (at >= 0) openStack.splice(at, 1);
      // Give focus back to whatever opened the window, if it is still on the page.
      if (opener && opener.isConnected && typeof opener.focus === 'function') {
        window.requestAnimationFrame(() => {
          if (!document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected) {
            opener.focus({ preventScroll: true });
          }
        });
      }
    };
  }, [active, ref]);
}
