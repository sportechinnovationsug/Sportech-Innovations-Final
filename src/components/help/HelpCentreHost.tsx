import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { HelpAction, HelpService } from '../../help/helpContent';
import { OPEN_HELP_EVENT, type OpenHelpDetail } from '../../help/openHelp';
import { LegalPolicyModal, type LegalPolicyTab } from '../modals/LegalPolicyModal';

const HelpCentre = lazy(() => import('./HelpCentre'));

const readPage = () => new URLSearchParams(window.location.search).get('help');
const depth = () => Number((window.history.state as { helpDepth?: number } | null)?.helpDepth) || 0;

/**
 * Shows the Help Centre above any page (task 10.7a), so closing it brings people back to exactly
 * where they were, for example the checkout. Every help page has its own address (?help=…), so it
 * can be shared, and the Back button of the phone goes back one help page.
 */
export const HelpCentreHost: React.FC<{ service: HelpService; showFitness: boolean; onAction: (action: HelpAction) => void }> = ({ service, showFitness, onAction }) => {
  const [page, setPage] = useState<string | null>(readPage);
  const [asked, setAsked] = useState<HelpService | null>(null);
  const [policy, setPolicy] = useState<LegalPolicyTab | null>(null);
  const afterClose = useRef<(() => void) | null>(null);

  const go = useCallback((next: string) => {
    if (readPage() !== next) {
      const url = new URL(window.location.href);
      url.searchParams.set('help', next);
      url.searchParams.delete('case');
      window.history.pushState({ ...(window.history.state || {}), helpDepth: depth() + 1 }, '', url.toString());
    }
    setPage(next);
  }, []);

  useEffect(() => {
    const open = (e: Event) => {
      const { page: next = 'home', service: from } = (e as CustomEvent<OpenHelpDetail>).detail || {};
      setAsked(from || null);
      go(next);
    };
    const moved = () => {
      setPage(readPage());
      const run = afterClose.current;
      afterClose.current = null;
      run?.();
    };
    window.addEventListener(OPEN_HELP_EVENT, open);
    window.addEventListener('popstate', moved);
    return () => {
      window.removeEventListener(OPEN_HELP_EVENT, open);
      window.removeEventListener('popstate', moved);
    };
  }, [go]);

  /** Leaves the Help Centre; `then` runs once the address is the old one again. */
  const close = (then?: () => void) => {
    const finish = () => {
      // Opened from a shared link: there is no page without help to go back to.
      const url = new URL(window.location.href);
      if (url.searchParams.has('help')) {
        url.searchParams.delete('help');
        url.searchParams.delete('case');
        window.history.replaceState(window.history.state, '', url.toString());
      }
      setPage(null);
      then?.();
    };
    if (depth() > 0) {
      afterClose.current = finish;
      window.history.go(-depth());
    } else finish();
  };

  const act = (action: HelpAction) => {
    if (action.startsWith('policy-')) setPolicy(action.slice(7) as LegalPolicyTab);
    else close(() => onAction(action));
  };

  if (!page && !policy) return null;
  return (
    <>
      {page && (
        <Suspense fallback={<div className="fixed inset-0 z-[100] bg-[#F7F7F2] p-8 text-center text-[15px] text-[#5E6168]" role="status">Opening the Help Centre…</div>}>
          <HelpCentre page={page} service={asked || service} showFitness={showFitness} onGo={go} onBack={() => (depth() > 0 && readPage() !== 'home' ? window.history.back() : go('home'))} onClose={() => close()} onAction={act} />
        </Suspense>
      )}
      <LegalPolicyModal isOpen={policy !== null} initialTab={policy || 'privacy'} onClose={() => setPolicy(null)} />
    </>
  );
};
