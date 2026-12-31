import { useSyncExternalStore } from 'react';
import type { NoteLook } from '../documents/notesLayout';

const KEY = 'sportech-reading-look';
const DEFAULT: NoteLook = { size: 'normal', paper: 'white' };
const listeners = new Set<() => void>();

function saved(): NoteLook {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<NoteLook>;
    return { size: x.size === 'large' ? 'large' : 'normal', paper: x.paper === 'cream' || x.paper === 'black' ? x.paper : 'white' };
  } catch {
    return DEFAULT;
  }
}

let look: NoteLook | null = null;
const current = () => (look ??= saved());

/** The size and the colours in which this person reads. Kept on this device only, and the same in every note and PDF. */
export function useReadingLook(): [NoteLook, (change: Partial<NoteLook>) => void] {
  const value = useSyncExternalStore((fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, current, () => DEFAULT);
  const change = (part: Partial<NoteLook>) => {
    look = { ...current(), ...part };
    try {
      localStorage.setItem(KEY, JSON.stringify(look));
    } catch {
      // Without storage the choice holds until the page is closed.
    }
    listeners.forEach((fn) => fn());
  };
  return [value, change];
}
