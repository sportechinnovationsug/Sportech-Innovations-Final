import React, { useState, useEffect } from 'react';
import {
  Mail,
  MapPin,
  Clock,
  FileText,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { SportIcon } from './SportIcon';
import { SportechLogo, SingleLineSlogan } from './SportechLogo';
import { SportechInnovationsLogo } from './SportechInnovationsLogo';
import { SocialLinks } from './SocialLinks';
import { getCustomBranding, subscribeToBrandingChanges } from '../utils/branding';
import { FooterNewsletterSignup, FooterLegalBar } from './common/FooterPrimitives';
import { LegalPolicyModal, LegalPolicyTab } from './modals/LegalPolicyModal';

interface FooterProps {
  setCurrentView: (view: string) => void;
  openEnquiryModal: () => void;
  openDocsModal: () => void;
  onOpenAdminAuth?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  setCurrentView,
  openEnquiryModal,
  openDocsModal,
  onOpenAdminAuth,
}) => {
  const [globalSlogan, setGlobalSlogan] = useState<string>(
    () => getCustomBranding().global?.slogan || '“Lets Transform Players Together”'
  );
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalPolicyTab>('privacy');

  useEffect(() => {
    return subscribeToBrandingChanges((updated) => {
      setGlobalSlogan(updated.global?.slogan || '“Lets Transform Players Together”');
    });
  }, []);

  const sports = [
    { id: 'football', name: 'Football' },
    { id: 'athletics', name: 'Athletics' },
    { id: 'netball', name: 'Netball' },
    { id: 'basketball', name: 'Basketball' },
    { id: 'volleyball', name: 'Volleyball' },
    { id: 'rugby', name: 'Rugby' },
    { id: 'cricket', name: 'Cricket' },
    { id: 'boxing', name: 'Boxing' },
    { id: 'handball', name: 'Handball' },
    { id: 'swimming', name: 'Swimming' },
  ];

  const handleNavClick = (view: string) => {
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openPolicy = (tab: LegalPolicyTab) => {
    setLegalTab(tab);
    setLegalModalOpen(true);
  };

  const quickLinks = [
    { label: 'Sportech Innovations', view: 'innovations' },
    { label: 'Sportech Shop', view: 'sportech-shop' },
    { label: 'Home & Gateway', view: 'gateway' },
    { label: 'Course Catalogue', view: 'courses' },
    { label: 'Verify Certificate', view: 'verify-certificate' },
    { label: 'About Us', view: 'about' },
    { label: 'Contact Us', view: 'contact' },
  ];

  const academies = [
    { label: 'Sportech Code Academy', view: 'code-academy' },
    { label: 'Sportech Athlete Academy', view: 'athlete-education' },
    { label: 'Sportech Coaches Academy', view: 'coach-education' },
    { label: 'Sportech Referees Academy', view: 'referees-academy' },
  ];

  return (
    <>
      <footer className="bg-linear-to-b from-[#1e40af] via-[#172554] to-[#090f1d] text-white border-t border-blue-400/25">
        {/* Tier 1: Institutional Admissions CTA & Cohort Dispatch Newsletter */}
        <div className="border-b border-white/15">
          <div className="max-w-[1680px] 3xl:max-w-[2040px] 4xl:max-w-[2400px] mx-auto px-4 sm:px-6 lg:px-8 2xl:px-12 3xl:px-16 py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-xs font-semibold text-blue-200 tracking-wide">
                Uganda &amp; East Africa Cohorts · Admissions Open 2026/2027
              </p>
              <h4 className="text-white font-bold text-lg sm:text-xl lg:text-2xl tracking-tight leading-snug text-balance max-w-2xl">
                Ready to advance in sports technology, athlete transition, or coaching science?
              </h4>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={openEnquiryModal}
                  className="px-5 py-2.5 rounded-xl bg-white hover:bg-blue-50 text-[#172554] font-bold text-xs sm:text-sm transition-colors shadow-sm inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <span>Get in Touch with Faculty</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('verify-certificate')}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/20 font-semibold text-xs sm:text-sm transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>Verify Digital Credential</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 lg:flex lg:justify-end">
              <FooterNewsletterSignup
                sourceLabel="Sportech Education"
                title="Admissions & Cohort Updates"
                description="Receive verified updates on East Africa intakes, sports tech labs, and coaching cohorts."
              />
            </div>
          </div>
        </div>

        {/* Tier 2: Organized 5-Section Institutional Directory */}
        <div className="max-w-[1680px] 3xl:max-w-[2040px] 4xl:max-w-[2400px] mx-auto px-4 sm:px-6 lg:px-8 2xl:px-12 3xl:px-16 py-10 sm:py-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-8 xl:gap-10">
            {/* Column 1: Parent Organization Logo, Academy Crest, Contact & Socials */}
            <div className="sm:col-span-2 lg:col-span-4 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/15">
                <div className="space-y-1.5">
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-blue-200/80">
                    Parent Technology Group
                  </span>
                  <SportechInnovationsLogo
                    variant="dark"
                    size="sm"
                    showBorder={false}
                    onClick={() => handleNavClick('innovations')}
                    ariaLabel="Sportech Innovations Overview"
                  />
                </div>
                <div className="flex flex-col items-center text-center max-w-[165px]">
                  <SportechLogo format="icon-only" size="sm" />
                  <div className="mt-1.5 w-full min-w-0">
                    <SingleLineSlogan
                      text={globalSlogan}
                      align="center"
                      maxFontSize={10.5}
                      minFontSize={6.5}
                      className="text-white/95 italic font-serif font-semibold"
                    />
                  </div>
                </div>
              </div>

              <p className="text-xs sm:text-sm leading-relaxed text-blue-100/90 max-w-md">
                Sportech Education operates under{' '}
                <strong className="text-white font-semibold">Sportech Innovations</strong> in
                Kampala, Uganda—delivering accredited digital engineering, athlete transition,
                coaching science, and match officiating education across East Africa.
              </p>

              <div className="space-y-2 text-xs sm:text-sm">
                <div className="flex items-start gap-2.5 text-blue-50">
                  <MapPin className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
                  <span>Kampala, Uganda</span>
                </div>
                <div className="flex items-center gap-2.5 text-blue-50 min-w-0">
                  <Mail className="w-4 h-4 text-blue-300 shrink-0" />
                  <a
                    href="mailto:sportechinnovationsug@gmail.com"
                    className="hover:text-white underline underline-offset-4 transition-colors min-w-0 break-all"
                  >
                    sportechinnovationsug@gmail.com
                  </a>
                </div>
                <div className="flex items-center gap-2.5 text-blue-100/85">
                  <Clock className="w-4 h-4 text-blue-300 shrink-0" />
                  <span>Support: Mon–Sat · 8:00 AM – 6:00 PM EAT</span>
                </div>
              </div>

              <div className="pt-1 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                  Connect With Us
                </div>
                <SocialLinks variant="footer" />
              </div>
            </div>

            {/* Column 2: Ecosystem & Navigation */}
            <div className="lg:col-span-2 space-y-4">
              <h5 className="text-xs font-bold uppercase tracking-wider text-blue-200 pb-2.5 border-b border-white/15">
                Navigation
              </h5>
              <ul className="space-y-2.5 text-xs sm:text-sm">
                {quickLinks.map((link) => (
                  <li key={link.view}>
                    <button
                      type="button"
                      onClick={() => handleNavClick(link.view)}
                      className="text-left text-blue-100 hover:text-white hover:underline underline-offset-4 transition-colors font-medium cursor-pointer"
                    >
                      {link.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 3: Specialized Academies */}
            <div className="lg:col-span-2 space-y-4">
              <h5 className="text-xs font-bold uppercase tracking-wider text-blue-200 pb-2.5 border-b border-white/15">
                Academies
              </h5>
              <ul className="space-y-2.5 text-xs sm:text-sm">
                {academies.map((academy) => (
                  <li key={academy.view}>
                    <button
                      type="button"
                      onClick={() => handleNavClick(academy.view)}
                      className="text-left text-blue-100 hover:text-white hover:underline underline-offset-4 transition-colors font-medium cursor-pointer"
                    >
                      {academy.label}
                    </button>
                  </li>
                ))}
                <li className="pt-1">
                  <button
                    type="button"
                    onClick={openEnquiryModal}
                    className="text-left text-white hover:text-blue-200 font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Student Admissions</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </li>
              </ul>
            </div>

            {/* Column 4: Coaching Disciplines */}
            <div className="lg:col-span-2 space-y-4">
              <h5 className="text-xs font-bold uppercase tracking-wider text-blue-200 pb-2.5 border-b border-white/15">
                Sporting Disciplines
              </h5>
              <div className="grid grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-x-3 gap-y-2.5 text-xs sm:text-sm">
                {sports.map((sport) => (
                  <button
                    key={sport.id}
                    type="button"
                    onClick={() => handleNavClick('coach-education')}
                    className="text-left text-blue-100 hover:text-white transition-colors font-medium flex items-center gap-2 group truncate cursor-pointer"
                  >
                    <SportIcon
                      sportId={sport.id}
                      size={14}
                      className="text-blue-200 group-hover:text-white transition-colors shrink-0"
                    />
                    <span className="truncate">{sport.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Column 5: Governance, Trust & Policies */}
            <div className="lg:col-span-2 space-y-4">
              <h5 className="text-xs font-bold uppercase tracking-wider text-blue-200 pb-2.5 border-b border-white/15">
                Trust &amp; Governance
              </h5>
              <ul className="space-y-2.5 text-xs sm:text-sm">
                <li>
                  <button
                    type="button"
                    onClick={() => openPolicy('privacy')}
                    className="text-left text-blue-100 hover:text-white hover:underline underline-offset-4 transition-colors font-medium cursor-pointer"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openPolicy('terms')}
                    className="text-left text-blue-100 hover:text-white hover:underline underline-offset-4 transition-colors font-medium cursor-pointer"
                  >
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openPolicy('safeguarding')}
                    className="text-left text-blue-100 hover:text-white hover:underline underline-offset-4 transition-colors font-medium cursor-pointer"
                  >
                    Safeguarding &amp; Ethics
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => openPolicy('accessibility')}
                    className="text-left text-blue-100 hover:text-white hover:underline underline-offset-4 transition-colors font-medium cursor-pointer"
                  >
                    Accessibility Notice
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={openDocsModal}
                    className="text-left text-white hover:text-blue-200 hover:underline underline-offset-4 transition-colors inline-flex items-center gap-1.5 font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-300 shrink-0" />
                    <span>Architecture &amp; PRD</span>
                  </button>
                </li>
                <li className="pt-1 flex items-center gap-2 text-xs text-blue-100/80">
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                  <span>Google Cloud Infrastructure</span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Tier 3: Unified Production Legal Bottom Bar */}
        <FooterLegalBar
          copyrightPrefix={`© ${new Date().getFullYear()} Sportech Innovations`}
          copyrightSuffix=". All rights reserved. Sportech Education is a registered division."
          onCopyrightBrandClick={onOpenAdminAuth}
          onOpenPolicy={openPolicy}
          extraAction={{ label: 'System Documentation', onClick: openDocsModal }}
          containerClassName="max-w-[1680px] 3xl:max-w-[2040px] 4xl:max-w-[2400px]"
        />
      </footer>

      <LegalPolicyModal
        isOpen={legalModalOpen}
        initialTab={legalTab}
        onClose={() => setLegalModalOpen(false)}
        brandContext="Sportech Education"
      />
    </>
  );
};
