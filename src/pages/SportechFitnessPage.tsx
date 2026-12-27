import React, { useEffect, useRef, useState } from 'react';
import { EyeOff, Pencil } from 'lucide-react';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { cardSurface } from '../components/common/cardStyles';
import { FitnessProgrammeList } from '../components/fitness/FitnessProgrammeList';
import { FitnessFooter } from '../components/fitness/FitnessFooter';
import { FitnessTopBar, type FitnessNavigation } from '../components/fitness/FitnessTopBar';
import { FITNESS_ICONS } from '../components/fitness/fitnessIcons';
import { SportechFitnessLogo } from '../components/fitness/SportechFitnessLogo';
import { LegalPolicyModal, type LegalPolicyTab } from '../components/modals/LegalPolicyModal';
import { fitnessPageService, type FitnessPageContent } from '../services/fitness/fitnessPageService';

/**
 * Sportech Fitness home page (piece F2). App.tsx opens it for Fitness administrators only,
 * until the service opens for everyone (piece F17).
 */
export const SportechFitnessPage: React.FC<{ nav: FitnessNavigation }> = ({ nav }) => {
  const [content, setContent] = useState<FitnessPageContent | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [policy, setPolicy] = useState<LegalPolicyTab | null>(null);
  const offers = useRef<HTMLElement>(null);
  const programmes = useRef<HTMLElement>(null);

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

  const showProgrammes = () => programmes.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const showOffers = () => offers.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[#F7F7F2] text-black">
      <FitnessTopBar nav={nav} onProgrammes={showProgrammes} onOffers={content?.offers.length ? showOffers : undefined} />
      <PageHeroBanner
        variant="podcast"
        imageUrl={content?.heroImageUrl || ''}
        imageAlt=""
        title={content?.headline || 'Sportech Fitness'}
        subtitle={content?.subtitle}
        serviceLogo={<SportechFitnessLogo variant="dark" size="md" />}
      />

      <div className="mx-auto w-full max-w-[1440px] flex-1 space-y-8 px-4 py-8 sm:px-6 sm:py-10 lg:px-10">
        <aside className="flex flex-col gap-3 rounded-[16px] border border-[#C9D6FF] bg-[#EEF2FF] p-4 sm:flex-row sm:items-center">
          <p className="flex flex-1 items-start gap-3 text-[14px]"><EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" /><span><strong>Only Fitness administrators see this page.</strong> It is not open to visitors yet.</span></p>
          <button type="button" onClick={nav.onAdmin} className="btn-primary min-h-[44px] shrink-0 gap-2 px-5 text-[14px]"><Pencil className="h-4 w-4" aria-hidden="true" />Change this page</button>
        </aside>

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
          <h2 className="text-[20px] font-extrabold sm:text-[24px]">Training programmes</h2>
          <FitnessProgrammeList />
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
      </div>

      <FitnessFooter nav={nav} onOpenPolicy={setPolicy} />
      <LegalPolicyModal isOpen={policy !== null} initialTab={policy || 'privacy'} onClose={() => setPolicy(null)} brandContext="Sportech Fitness" />
    </div>
  );
};
