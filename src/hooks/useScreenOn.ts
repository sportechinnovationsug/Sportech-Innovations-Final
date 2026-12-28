import { useEffect } from 'react';

/** Keeps the screen of the phone on while `active`, where the phone allows it. */
export const useScreenOn = (active: boolean) => {
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | null = null;
    let left = false;
    const ask = () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      navigator.wakeLock.request('screen').then((l) => { if (left) void l.release(); else lock = l; }).catch(() => undefined);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      left = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
};
