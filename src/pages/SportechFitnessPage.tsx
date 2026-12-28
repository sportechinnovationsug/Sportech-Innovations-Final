import React, { useEffect, useRef, useState } from 'react';
import { Activity, EyeOff, Pencil, Timer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { cardSurface } from '../components/common/cardStyles';
import { FitnessProgrammeView } from '../components/fitness/FitnessProgrammeView';
import { FitnessProgrammeList } from '../components/fitness/FitnessProgrammeList';
import { FitnessFooter } from '../components/fitness/FitnessFooter';
import { FITNESS_IS_OPEN, useIsFitnessAdmin } from '../hooks/useCanOpenFitness';
import { FitnessJoinCard } from '../components/fitness/FitnessJoinCard';
import { FitnessTopBar, type FitnessNavigation } from '../components/fitness/FitnessTopBar';
import { FITNESS_ICONS } from '../components/fitness/fitnessIcons';
import { FitnessTestList } from '../components/fitness/FitnessTestList';
import { FitnessTestView } from '../components/fitness/FitnessTestView';
import { MyFitness } from '../components/fitness/MyFitness';
import { SportechFitnessLogo } from '../components/fitness/SportechFitnessLogo';
import { LegalPolicyModal, type LegalPolicyTab } from '../components/modals/LegalPolicyModal';
import { FITNESS_PLACE_EVENT, addressOf, placeInAddress, type FitnessPlace } from '../services/fitness/fitnessAddress';
import { fitnessPageService, type FitnessPageContent } from '../services/fitness/fitnessPageService';

/**
 * Sportech Fitness home page (piece F2). App.tsx opens it for Fitness administrators only,
 * until the service opens for everyone (piece F17).
 */
export const SportechFitnessPage: React.FC<{ nav: FitnessNavigation }> = ({ nav }) => {
  const { user } = useAuth();
  const isFitnessAdmin = useIsFitnessAdmin();
  const [content, setContent] = useState<FitnessPageContent | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [policy, setPolicy] = useState<LegalPolicyTab | null>(null);
  const offers = useRef<HTMLElement>(null);
  const programmes = useRef<HTMLElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<FitnessPlace>(() => placeInAddress(window.location.search));
  const [goToList, setGoToList] = useState(false);
  const last = useRef(place.kind);
  useEffect(() => {
    const moved = () => {
      const next = placeInAddress(window.location.search);
      setGoToList(next.kind === 'home' && last.current === 'programme');
      setPlace(next);
    };
    window.addEventListener('popstate', moved);
    return () => window.removeEventListener('popstate', moved);
  }, []);
  useEffect(() => {
    const changed = last.current !== place.kind || place.kind === 'programme' || place.kind === 'test';
    last.current = place.kind;
    if (place.kind === 'home' && goToList) {
      // A moment later, because the browser first puts its own old scroll place back.
      const wait = window.setTimeout(() => {
        programmes.current?.scrollIntoView({ block: 'start' });
        setGoToList(false);
      }, 80);
      return () => window.clearTimeout(wait);
    }
    if (place.kind !== 'home' && changed) main.current?.scrollIntoView({ block: 'start' });
    return undefined;
  }, [place, goToList]);
  /** `fitnessFrom` remembers where a place was opened from, for its Back button. */
  const goTo = (next: FitnessPlace) => {
    window.history.pushState({ ...(window.history.state || {}), fitnessFrom: place.kind }, '', addressOf(next, window.location.href));
    setPlace(next);
  };
  const openProgramme = (id: string) => goTo({ kind: 'programme', id });
  const openPage = (kind: 'my' | 'tests') => () => (place.kind === kind ? main.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) : goTo({ kind }));
  const openMy = openPage('my');
  const openTests = openPage('tests');
  const openTest = (id: string) => goTo({ kind: 'test', id });
  const showProgrammes = () => {
    if (place.kind === 'home') return programmes.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    goTo({ kind: 'home' });
    setGoToList(true);
  };
  // The bell and the Help Centre ask for a place while this page is open.
  const goAsked = useRef(goTo);
  goAsked.current = (next) => (next.kind === 'home' ? showProgrammes() : goTo(next));
  useEffect(() => {
    const asked = (e: Event) => goAsked.current((e as CustomEvent<FitnessPlace>).detail);
    window.addEventListener(FITNESS_PLACE_EVENT, asked);
    return () => window.removeEventListener(FITNESS_PLACE_EVENT, asked);
  }, []);
  const from = (window.history.state as { fitnessFrom?: FitnessPlace['kind'] } | null)?.fitnessFrom;
  const closeProgramme = () => {
    if (from === 'home' || from === 'my') return window.history.back();
    // Opened from a link: there is no list to go back to in the history.
    window.history.replaceState(window.history.state, '', addressOf({ kind: 'home' }, window.location.href));
    setPlace({ kind: 'home' });
    setGoToList(true);
  };
  const closeTest = () => {
    if (from === 'tests' || from === 'my') return window.history.back();
    window.history.replaceState(window.history.state, '', addressOf({ kind: 'tests' }, window.location.href));
    setPlace({ kind: 'tests' });
  };

  useEffect(() => {
    let left = false;
    setFailed(false);
    fitnessPageService
      .load()
      .then((r) => !left && setContent(r.content))
      .catch(() => !left && setFailed(true));
    return () => {
      left = true;
    };
  }, [attempt]);

  const needsAccount =
    user || place.kind === 'home' || place.kind === 'programme'
      ? null
      : place.kind === 'my'
        ? { title: 'See your progress', text: 'With a free Sportech account, your finished trainings and test results are kept here. Only you see them.' }
        : { title: 'Test your fitness', text: 'With a free Sportech account you can do our fitness tests, save your results and see how you change.' };
  const showOffers = () => offers.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#F7F7F2] text-black">
      <FitnessTopBar nav={nav} onProgrammes={showProgrammes} onMy={openMy} onTests={openTests} onOffers={place.kind === 'home' && content?.offers.length ? showOffers : undefined} />
      <PageHeroBanner
        variant="podcast"
        imageUrl={content?.heroImageUrl || ''}
        imageAlt=""
        title={content?.headline || 'Sportech Fitness'}
        subtitle={content?.subtitle}
        serviceLogo={<SportechFitnessLogo variant="dark" size="md" />}
      />

      <div ref={main} className="mx-auto w-full max-w-[1440px] flex-1 scroll-mt-16 space-y-8 px-4 py-8 sm:px-6 sm:py-10 lg:px-10">
        {isFitnessAdmin && (
        <aside className="flex flex-col gap-3 rounded-[16px] border border-[#C9D6FF] bg-[#EEF2FF] p-4 sm:flex-row sm:items-center">
          <p className="flex flex-1 items-start gap-3 text-[14px]"><EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" /><span>{FITNESS_IS_OPEN ? <><strong>You look after this page.</strong> Visitors do not see this box.</> : <><strong>Sportech Fitness is not open yet.</strong> Only Fitness administrators can visit it.</>}</span></p>
          <button type="button" onClick={nav.onAdmin} className="btn-primary min-h-[44px] shrink-0 gap-2 px-5 text-[14px]"><Pencil className="h-4 w-4" aria-hidden="true" />Change this page</button>
        </aside>
        )}

        {place.kind === 'programme' && <FitnessProgrammeView key={place.id} id={place.id} backTo={from === 'my' ? 'My fitness' : 'All programmes'} onBack={closeProgramme} onProduct={nav.onShopProduct} onJoin={nav.onJoin} />}
        {needsAccount && <FitnessJoinCard {...needsAccount} onJoin={nav.onJoin} />}
        {user && place.kind === 'my' && <MyFitness onOpen={openProgramme} onProgrammes={showProgrammes} onOpenTest={openTest} onTests={openTests} />}
        {user && place.kind === 'tests' && <FitnessTestList onOpen={openTest} />}
        {user && place.kind === 'test' && <FitnessTestView key={place.id} id={place.id} backTo={from === 'my' ? 'My fitness' : 'All fitness tests'} onBack={closeTest} onProduct={nav.onShopProduct} />}

        {place.kind === 'home' && (<>
        {failed && (
          <section role="alert" className={`${cardSurface} p-6 text-center`}>
            <p className="text-[15px]">The page could not be loaded. Please check your connection.</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="btn-primary mt-4 min-h-[44px] px-5 text-[14px]">Try again</button>
          </section>
        )}
        {!content && !failed && <div role="status" aria-label="Loading" className={`${cardSurface} h-40 animate-pulse`} />}

        {content && (content.noticeTitle.trim() || content.noticeText.trim()) && (
          <section className={`${cardSurface} p-6 text-center sm:p-10`}>
            {content.noticeTitle.trim() && <h2 className="text-[24px] font-extrabold sm:text-[30px]">{content.noticeTitle}</h2>}
            {content.noticeText.trim() && <p className="mx-auto mt-2 max-w-2xl whitespace-pre-line text-[15px] leading-relaxed text-[#5E6168] sm:text-[16px]">{content.noticeText}</p>}
          </section>
        )}

        <section ref={programmes} className="scroll-mt-24">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[20px] font-extrabold sm:text-[24px]">Training programmes</h2>
            {user && (
              <div className="flex flex-wrap gap-2.5">
                {([['Fitness tests', Timer, openTests], ['My fitness', Activity, openMy]] as const).map(([label, Icon, open]) => <button key={label} type="button" onClick={open} className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-[#245BFF] bg-white px-5 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]"><Icon className="h-4 w-4" aria-hidden="true" />{label}</button>)}
              </div>
            )}
          </div>
          <FitnessProgrammeList onOpen={openProgramme} />
        </section>

        {content && content.offers.length > 0 && (
          <section ref={offers} className="scroll-mt-24">
            {content.offersTitle.trim() && <h2 className="text-[20px] font-extrabold sm:text-[24px]">{content.offersTitle}</h2>}
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {content.offers.map((o) => {
                const Icon = FITNESS_ICONS[o.icon].icon;
                return (
                  <li key={o.id} className={`${cardSurface} flex gap-4 p-5`}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#EEF2FF] text-[#245BFF]"><Icon className="h-6 w-6" aria-hidden="true" /></span>
                    <div className="min-w-0">
                      <h3 className="break-words text-[16px] font-bold">{o.title}</h3>
                      {o.text && <p className="mt-1 break-words text-[14px] leading-relaxed text-[#5E6168]">{o.text}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        </>)}
      </div>

      <FitnessFooter nav={nav} onOpenPolicy={setPolicy} />
      <LegalPolicyModal isOpen={policy !== null} initialTab={policy || 'privacy'} onClose={() => setPolicy(null)} brandContext="Sportech Fitness" />
    </div>
  );
};
