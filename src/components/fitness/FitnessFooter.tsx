import React from 'react';
import { Mail, MapPin } from 'lucide-react';
import { FooterLegalBar, FooterNewsletterSignup } from '../common/FooterPrimitives';
import { SocialLinks } from '../SocialLinks';
import { SportechInnovationsLogo } from '../SportechInnovationsLogo';
import type { LegalPolicyTab } from '../modals/LegalPolicyModal';
import type { FitnessNavigation } from './FitnessTopBar';
import { SportechFitnessLogo } from './SportechFitnessLogo';

/** The Fitness footer, in the same black design as the Podcast and the Shop. */
export const FitnessFooter: React.FC<{ nav: FitnessNavigation; onOpenPolicy: (tab: LegalPolicyTab) => void }> = ({ nav, onOpenPolicy }) => {
  const services: Array<[string, () => void]> = [
    ['Sportech Innovations', nav.onInnovations],
    ['Sportech Education', nav.onEducation],
    ['Sportech Podcast', nav.onPodcast],
    ['Sportech Shop', nav.onShop],
  ];
  return (
    <footer className="border-t border-[#2E2F33] bg-black text-white">
      <div className="mx-auto grid max-w-[1680px] grid-cols-1 items-start gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 sm:py-12 lg:grid-cols-3 lg:px-10">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-4">
            <SportechFitnessLogo variant="dark" size="md" />
            <SportechInnovationsLogo variant="dark" size="nav" format="rectangular" showBorder={false} onClick={nav.onInnovations} ariaLabel="Sportech Innovations Home" />
          </div>
          <p className="flex items-center gap-2.5 text-[14px] text-[#9A9DA4]"><MapPin className="h-4 w-4 shrink-0 text-[#6E93FF]" aria-hidden="true" />Kampala, Uganda</p>
          <p className="flex min-w-0 items-center gap-2.5 text-[14px] text-[#9A9DA4]">
            <Mail className="h-4 w-4 shrink-0 text-[#6E93FF]" aria-hidden="true" />
            <a href="mailto:sportechinnovationsug@gmail.com" className="min-w-0 break-all underline underline-offset-4 hover:text-white">sportechinnovationsug@gmail.com</a>
          </p>
          <SocialLinks variant="footer" />
        </div>
        <div>
          <h2 className="border-b border-[#2E2F33] pb-2.5 text-[14px] font-bold text-white">Other Sportech services</h2>
          <ul className="mt-2">
            {services.map(([label, open]) => (
              <li key={label}>
                <button type="button" onClick={open} className="min-h-[40px] cursor-pointer text-left text-[14px] text-[#9A9DA4] underline-offset-4 hover:text-white hover:underline">{label}</button>
              </li>
            ))}
          </ul>
        </div>
        <FooterNewsletterSignup sourceLabel="Sportech Fitness" title="Fitness updates" description="New programmes, tests and trainings by email." />
      </div>
      <FooterLegalBar onOpenPolicy={onOpenPolicy} containerClassName="max-w-[1680px]" />
    </footer>
  );
};
