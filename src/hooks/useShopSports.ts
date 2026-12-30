import { useEffect, useState } from 'react';
import { SPORTS_CHANGED, educationService } from '../services/educationService';
import type { Sport, SportDefinition } from '../types';
import { shopSports } from '../utils/shopSports';

let known: Pick<Sport, 'id' | 'name'>[] = [];
let asked: Promise<void> | null = null;
const listeners = new Set<() => void>();
const load = () =>
  (asked = educationService
    .getSports()
    .then((list) => {
      known = list;
      listeners.forEach((tell) => tell());
    })
    .catch(() => {
      asked = null;
    }));

/** The sports of the Shop: its own groups, and every other sport of "Our Sports Offer". */
export function useShopSports(): SportDefinition[] {
  const [, redraw] = useState(0);
  useEffect(() => {
    const tell = () => redraw((n) => n + 1);
    listeners.add(tell);
    if (!asked) void load();
    const again = () => void load();
    window.addEventListener(SPORTS_CHANGED, again);
    return () => {
      listeners.delete(tell);
      window.removeEventListener(SPORTS_CHANGED, again);
    };
  }, []);
  return shopSports(known);
}
