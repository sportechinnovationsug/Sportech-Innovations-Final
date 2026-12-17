import React, { useEffect, useState } from 'react';
import {
  Code2,
  GraduationCap,
  Trophy,
  ArrowRight,
  Shield,
  Scale,
} from 'lucide-react';
import { HomePageContent, ServiceId } from '../types';
import { SportsVisualSlider } from '../components/SportsVisualSlider';
import { CourseAdvertisementBillboard } from '../components/ads/CourseAdvertisementBillboard';
import { educationService } from '../services/educationService';
import {
  getCachedSiteContent,
  resolveInnovationsImage,
  subscribeToSiteContentChanges,
} from '../utils/siteContent';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { SportechLogo } from '../components/SportechLogo';

interface WelcomeGatewayPageProps {
  onSelectPlatform: (service: ServiceId, asAdmin?: boolean) => void;
  openAuthModal: (mode: 'signin' | 'signup', service?: ServiceId, role?: 'learner' | 'admin') => void;
  openEnquiryModal: () => void;
  openDocsModal: () => void;
}

export const WelcomeGatewayPage: React.FC<WelcomeGatewayPageProps> = ({
  onSelectPlatform,
  openAuthModal,
}) => {
  const [homeContent, setHomeContent] = useState<HomePageContent>(() => getCachedSiteContent().home);

  useEffect(() => {
    let active = true;
    educationService
      .getSitePageContent('home')
      .then((res) => {
        if (active) setHomeContent(res);
      })
      .catch(() => {});
    const unsubCloud = educationService.subscribeAllSitePagesContent((all) => {
      if (active) setHomeContent(all.home);
    });
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (active) setHomeContent(all.home);
    });
    return () => {
      active = false;
      unsubCloud();
      unsubLocal();
    };
  }, []);

  return (
    <div className="space-y-0 bg-white text-slate-900">
      {/* Opening Single-Image Centered Hero Banner (Admin Editable, Zero Buttons) */}
      <PageHeroBanner
        variant="section"
        imageUrl={resolveInnovationsImage(homeContent.heroBackdropUrl, 'education')}
        imageAlt={homeContent.heroTitle || 'Sportech Education'}
        serviceLogo={<SportechLogo format="icon-only" size="md" activeService={null} />}
        eyebrow={homeContent.heroEyebrow}
        title={homeContent.heroTitle || 'Sportech Education'}
        subtitle={homeContent.heroSubtitle}
      />

      {/* 1. COURSES, PROGRAMS & SERVICES ADVERTISEMENT BILLBOARD */}
      <section className="relative overflow-hidden bg-[#faf8f5] text-slate-900 pt-8 sm:pt-10 pb-10 sm:pb-14 border-b border-stone-200">
        <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12">
          <CourseAdvertisementBillboard
            slides={homeContent.billboardSlides}
            onExploreService={(srv) => onSelectPlatform(srv, false)}
            openAuthModal={(m) => openAuthModal(m || 'signin')}
          />
        </div>
      </section>

      {/* 2. THE 10 SPORTS SLIDING VISUAL SHOWCASE */}
      <section className="bg-white text-slate-900 py-12 sm:py-16 border-b border-stone-200">
        <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12">
          <SportsVisualSlider
            onLaunchCoachEducation={() => onSelectPlatform('coach-education', false)}
          />
        </div>
      </section>

      {/* 3. THE THREE DISTINCT PLATFORM APPS (Crisp Pure White Background) */}
      <section className="bg-white text-slate-900 py-12 sm:py-20 border-b border-slate-200">
        <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 space-y-10 sm:space-y-12">
          
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 font-['Azonix']">
              Sportech Education Academies
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            
            {/* PLATFORM APP 1: CODE ACADEMY */}
            <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-8 flex flex-col justify-between shadow-xs hover:border-blue-500 hover:shadow-lg transition-all group">
              <div className="space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Code2 className="w-7 h-7" />
                </div>
                <h3 className="text-2xl font-bold text-slate-900 font-['Azonix']">
                  Sportech Code Academy
                </h3>
              </div>

              <div className="pt-6 space-y-2.5 border-t border-slate-100 mt-6">
                <button
                  onClick={() => onSelectPlatform('code-academy', false)}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <span>Open Code Academy</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    onClick={() => openAuthModal('signup', 'code-academy', 'learner')}
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:border-blue-500 text-slate-700 hover:text-blue-600 font-semibold text-center cursor-pointer"
                  >
                    Sign Up
                  </button>
                  <button
                    onClick={() => onSelectPlatform('code-academy', true)}
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:border-slate-400 text-slate-700 hover:text-slate-900 font-semibold text-center flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-slate-500" />
                    <span>Admin</span>
                  </button>
                </div>
              </div>
            </div>

            {/* PLATFORM APP 2: ATHLETE EDUCATION */}
            <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-8 flex flex-col justify-between shadow-xs hover:border-indigo-500 hover:shadow-lg transition-all group">
              <div className="space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <GraduationCap className="w-7 h-7" />
                </div>
                <h3 className="text-2xl font-bold text-slate-900 font-['Azonix']">
                  Sportech Athlete Academy
                </h3>
              </div>

              <div className="pt-6 space-y-2.5 border-t border-slate-100 mt-6">
                <button
                  onClick={() => onSelectPlatform('athlete-education', false)}
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <span>Open Athlete Academy</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    onClick={() => openAuthModal('signup', 'athlete-education', 'learner')}
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:border-indigo-500 text-slate-700 hover:text-indigo-600 font-semibold text-center cursor-pointer"
                  >
                    Sign Up
                  </button>
                  <button
                    onClick={() => onSelectPlatform('athlete-education', true)}
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:border-slate-400 text-slate-700 hover:text-slate-900 font-semibold text-center flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-slate-500" />
                    <span>Admin</span>
                  </button>
                </div>
              </div>
            </div>

            {/* PLATFORM APP 3: COACHES ACADEMY */}
            <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-8 flex flex-col justify-between shadow-xs hover:border-teal-500 hover:shadow-lg transition-all group">
              <div className="space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Trophy className="w-7 h-7" />
                </div>
                <h3 className="text-2xl font-bold text-slate-900 font-['Azonix']">
                  Sportech Coaches Academy
                </h3>
              </div>

              <div className="pt-6 space-y-2.5 border-t border-slate-100 mt-6">
                <button
                  onClick={() => onSelectPlatform('coach-education', false)}
                  className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <span>Open Coaches Academy</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    onClick={() => openAuthModal('signup', 'coach-education', 'learner')}
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:border-slate-800 text-slate-700 hover:text-slate-900 font-semibold text-center cursor-pointer"
                  >
                    Sign Up
                  </button>
                  <button
                    onClick={() => onSelectPlatform('coach-education', true)}
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:border-slate-400 text-slate-700 hover:text-slate-900 font-semibold text-center flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-slate-500" />
                    <span>Admin</span>
                  </button>
                </div>
              </div>
            </div>

            {/* PLATFORM APP 4: REFEREES ACADEMY */}
            <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-8 flex flex-col justify-between shadow-xs hover:border-amber-500 hover:shadow-lg transition-all group">
              <div className="space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Scale className="w-7 h-7" />
                </div>
                <h3 className="text-2xl font-bold text-slate-900 font-['Azonix']">
                  Sportech Referees Academy
                </h3>
              </div>

              <div className="pt-6 space-y-2.5 border-t border-slate-100 mt-6">
                <button
                  onClick={() => onSelectPlatform('referees-academy', false)}
                  className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-xs cursor-pointer"
                >
                  <span>Open Referees Academy</span>
                  <ArrowRight className="w-4 h-4 text-white" />
                </button>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    onClick={() => openAuthModal('signup', 'referees-academy', 'learner')}
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:border-amber-500 text-slate-700 hover:text-amber-700 font-semibold text-center cursor-pointer"
                  >
                    Sign Up
                  </button>
                  <button
                    onClick={() => onSelectPlatform('referees-academy', true)}
                    className="py-2 px-3 rounded-lg border border-slate-200 hover:border-slate-400 text-slate-700 hover:text-slate-900 font-semibold text-center flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5 text-slate-500" />
                    <span>Admin</span>
                  </button>
                </div>
              </div>
            </div>

          </div>

        </div>
      </section>

    </div>
  );
};
