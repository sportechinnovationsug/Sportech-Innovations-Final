import { useEffect, useState, type SyntheticEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { callFunction } from '../backend/supabase/repository';

let known: { uid: string; allowed: Promise<boolean> } | null = null;
let guards = 0;

/**
 * Course content is for reading and watching in the app. Only the super admin, and the admins to whom the super admin
 * gave the permission, may download or print it. The database gives the answer (can_download_course_content). While it
 * is not known, or when it cannot be read, the answer is no.
 */
export function useContentDownloads(): boolean {
  const { user } = useAuth();
  const uid = user?.uid || null;
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    setAllowed(false);
    if (!uid) {
      known = null;
      return;
    }
    let active = true;
    if (known?.uid !== uid) known = { uid, allowed: callFunction('can_download_course_content', {}).then((x) => x === true) };
    known.allowed
      .then((x) => active && setAllowed(x))
      .catch(() => {
        known = null;
      });
    return () => {
      active = false;
    };
  }, [uid]);
  return allowed;
}

/** While course content is open, the print command of the browser gives an empty page to people who may not download. */
export function usePrintGuard(isGuarded: boolean): void {
  useEffect(() => {
    if (!isGuarded) return;
    guards += 1;
    document.body.classList.add('content-not-printed');
    return () => {
      guards -= 1;
      if (guards === 0) document.body.classList.remove('content-not-printed');
    };
  }, [isGuarded]);
}

/** For a video or audio player: no download button and no "Save as" menu, unless downloading is allowed. */
export const playerGuard = (canDownload: boolean) =>
  canDownload ? {} : { controlsList: 'nodownload', onContextMenu: (e: SyntheticEvent) => e.preventDefault() };
