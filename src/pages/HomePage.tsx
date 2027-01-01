import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowRight,
  Check,
  LogOut,
  UserPlus,
  MailCheck,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  HomePageContent,
  PartnerLogo,
  Service,
  ServiceId,
  Sport,
  SportLogo,
  Course,
  CourseCategory,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { getReadableErrorMessage } from '../firebase/errors';
import { CourseHorizontalCarousel, CarouselCourseItem } from '../components/courses/CourseHorizontalCarousel';
import { CourseSearchBox } from '../components/courses/CourseSearchBox';
import { CourseCategoriesCarousel } from '../components/courses/CourseCategoriesCarousel';
import { getCarouselItemsForService, distributeAppCoursesIntoThreeSections } from '../utils/carouselCourseData';
import { CourseAdvertisementBillboard } from '../components/ads/CourseAdvertisementBillboard';
import { PartnerLogosMarquee } from '../components/PartnerLogosMarquee';
import { educationService } from '../services/educationService';
import { getCachedSiteContent, resolveInnovationsImage, subscribeToSiteContentChanges } from '../utils/siteContent';
import { PopupMessageNotice } from '../components/PopupMessageNotice';
import { SportechLogo } from '../components/SportechLogo';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { BrandMedallion, MilkTexture, useServiceBrand } from '../components/common/BrandSurfaces';

/** Academies offered in the "Start learning" panel, in the same order as the course rows. */
const ACADEMY_CHOICES: Array<{ id: ServiceId; label: string }> = [
  { id: 'code-academy', label: 'Code' },
  { id: 'athlete-education', label: 'Athlete' },
  { id: 'coach-education', label: 'Coaches' },
  { id: 'referees-academy', label: 'Referees' },
];
const ACADEMY_NAMES: Record<string, string> = {
  'code-academy': 'Sportech Code Academy',
  'athlete-education': 'Sportech Athlete Academy',
  'coach-education': 'Sportech Coaches Academy',
  'referees-academy': 'Sportech Referees Academy',
  'sportech-education': 'Sportech Education',
};

interface HomePageProps {
  services: Service[];
  sports: Sport[];
  featuredCourses: Course[];
  categories?: CourseCategory[];
  setCurrentView: (view: string) => void;
  onSelectPlatform: (serviceId: ServiceId) => void;
  onSelectCategory?: (categoryName: string, subcategoryName?: string) => void;
  setSelectedSport: (sportId: string) => void;
  setSelectedCourse: (course: Course) => void;
  openEnquiryModal: () => void;
  openAuthModal: (mode?: 'signin' | 'signup' | 'reset', service?: ServiceId, role?: 'learner' | 'educator' | 'admin') => void;
  activePlatform?: ServiceId | null;
  onManagePartnerLogos?: () => void;
  onManageSportLogos?: () => void;
  onManageCategories?: () => void;
  loadingCourses?: boolean;
  onAddCourseForService?: (serviceId: ServiceId) => void;
  /** Opens the course catalogue with this search (task 4.4). */
  onSearchCourses?: (query: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  sports,
  featuredCourses = [],
  categories: propCategories,
  setCurrentView,
  onSelectPlatform,
  onSelectCategory,
  setSelectedCourse,
  openAuthModal,
  activePlatform,
  onManagePartnerLogos,
  onManageSportLogos,
  onManageCategories,
  loadingCourses = false,
  onAddCourseForService,
  onSearchCourses,
}) => {
  const {
    user,
    profile,
    isAdmin,
    isEducator,
    requiresEmailVerification,
    resendVerificationEmail,
    checkEmailVerification,
    logout,
    getAppDisplayName,
  } = useAuth();
  const [heroSearch, setHeroSearch] = useState('');
  const [verifyingStatus, setVerifyingStatus] = useState(false);
  const [resendingStatus, setResendingStatus] = useState(false);
  const [partnerLogos, setPartnerLogos] = useState<PartnerLogo[]>([]);
  const [loadingPartnerLogos, setLoadingPartnerLogos] = useState(true);
  const [sportLogos, setSportLogos] = useState<SportLogo[]>([]);
  const [loadingSportLogos, setLoadingSportLogos] = useState(true);
  const [fallbackCategories, setFallbackCategories] = useState<CourseCategory[]>([]);
  const [homeContent, setHomeContent] = useState<HomePageContent>(() => getCachedSiteContent().home);

  useEffect(() => {
    if (propCategories) return;
    let active = true;
    educationService
      .getCategories()
      .then((list) => {
        if (active) setFallbackCategories(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [propCategories]);

  const resolvedCategories = propCategories ?? fallbackCategories;

  useEffect(() => {
    let active = true;
    educationService
      .getPartnerLogos()
      .then((list) => {
        if (active) setPartnerLogos(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPartnerLogos(false);
      });
    educationService
      .getSportLogos()
      .then((list) => {
        if (active) setSportLogos(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSportLogos(false);
      });
    educationService
      .getSitePageContent('home')
      .then((content) => {
        if (active) setHomeContent(content);
      })
      .catch(() => {});

    const unsubFirestore = educationService.subscribeAllSitePagesContent((all) => {
      if (active) setHomeContent(all.home);
    });
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (active) setHomeContent(all.home);
    });

    return () => {
      active = false;
      unsubFirestore();
      unsubLocal();
    };
  }, []);

  const [selectedService, setSelectedService] = useState<ServiceId>(
    (activePlatform || (profile?.serviceId as ServiceId)) || 'coach-education'
  );
  const [authErrorMsg, setAuthErrorMsg] = useState<string | null>(null);
  const [authSuccessMsg, setAuthSuccessMsg] = useState<string | null>(null);

  const setAuthError = (msg: string | null) => {
    setAuthErrorMsg(msg);
  };

  // Grouped courses for the 4 academy carousels (Code Academy, Athlete Academy, Coaches Academy, Referees Academy)
  const codeCourses = useMemo(() => getCarouselItemsForService('code-academy', featuredCourses), [featuredCourses]);
  const athleteCourses = useMemo(() => getCarouselItemsForService('athlete-education', featuredCourses), [featuredCourses]);
  const coachesCourses = useMemo(() => getCarouselItemsForService('coach-education', featuredCourses), [featuredCourses]);
  const refereesCourses = useMemo(() => getCarouselItemsForService('referees-academy', featuredCourses), [featuredCourses]);

  // When a learner signs in, show ONLY courses that are within the app they have signed up for, distributed in 3 blue sections
  const isLearnerSignedIn = Boolean(user && !isAdmin && !isEducator);
  const learnerApp: ServiceId = (profile?.targetService || profile?.registeredServices?.[0] || activePlatform || (profile?.serviceId as ServiceId) || 'code-academy') as ServiceId;

  const learnerAppCourses = useMemo(() => {
    return getCarouselItemsForService(learnerApp, featuredCourses);
  }, [learnerApp, featuredCourses]);

  const learnerThreeSections = useMemo(() => {
    return distributeAppCoursesIntoThreeSections(learnerApp, learnerAppCourses);
  }, [learnerApp, learnerAppCourses]);

  // Logos for the "Start learning" panel (follow "Logos & Slogans" changes).
  const academyBrands: Record<string, { logo: string; zoom: number }> = {
    'code-academy': useServiceBrand('code-academy'),
    'athlete-education': useServiceBrand('athlete-education'),
    'coach-education': useServiceBrand('coach-education'),
    'referees-academy': useServiceBrand('referees-academy'),
    'sportech-education': useServiceBrand('sportech-education'),
  };
  // Signed-in learners see their own academy; visitors see the academy they pick.
  const panelService = isLearnerSignedIn ? learnerApp : selectedService;
  const panelLogoKey = ACADEMY_NAMES[panelService] ? panelService : 'sportech-education';
  const panelBrand = academyBrands[panelLogoKey] || academyBrands['sportech-education'];

  const openCourse = (course: Course) => {
    setSelectedCourse(course);
    setCurrentView('course-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCarouselSelect = (item: CarouselCourseItem) => {
    if (item.courseRef) {
      openCourse(item.courseRef);
    } else {
      if (!user) {
        openAuthModal('signup', item.serviceId, 'learner');
      } else {
        onSelectPlatform(item.serviceId);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F3] text-slate-900 font-sans selection:bg-blue-600 selection:text-white overflow-x-clip relative">
      {/* Opening Single-Image Centered Hero Banner (Admin Editable, Zero Buttons) */}
      <PageHeroBanner
        variant="section"
        imageUrl={resolveInnovationsImage(homeContent.heroBackdropUrl, 'education')}
        imageAlt={homeContent.heroTitle || 'Sportech Education'}
        serviceLogo={<SportechLogo format="icon-only" size="md" activeService={null} />}
        eyebrow={homeContent.heroEyebrow}
        title={homeContent.heroTitle || 'Sportech Education'}
        subtitle={
          homeContent.heroSubtitle ||
          'Courses in coding, athlete development, coaching and refereeing, from Sportech academies in Kampala.'
        }
      >
        {onSearchCourses && (
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              onSearchCourses(heroSearch.trim());
            }}
            className="w-full max-w-xl mx-auto flex items-stretch gap-2"
          >
            <CourseSearchBox
              id="education-hero-search"
              value={heroSearch}
              onChange={setHeroSearch}
              onSubmit={onSearchCourses}
              onSelectCourse={openCourse}
              onSelectCategory={onSelectCategory}
              courses={featuredCourses}
              sports={sports}
              categories={resolvedCategories}
              academy={activePlatform}
              list="floating"
              inputClassName="w-full min-h-[48px] px-4 rounded-full bg-white text-black placeholder:text-[#6B6B66] text-base sm:text-sm border border-[#E6E6E0] outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
            />
            <button type="submit" className="btn-primary min-h-[48px] px-5 gap-2 text-sm rounded-full shrink-0">
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Search</span>
            </button>
          </form>
        )}
      </PageHeroBanner>

      {/* Subtle Warm Gradient Meshes */}
      <div className="relative">
      <div className="absolute top-0 left-0 right-0 h-[520px] sm:h-[640px] overflow-hidden pointer-events-none -z-0">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-full max-w-[1000px] h-[420px] sm:h-[500px] bg-linear-to-tr from-white/70 via-blue-100/30 to-white/40 rounded-full blur-[110px] pointer-events-none" />
      </div>

      <div className="relative z-10 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 py-8 sm:py-12 lg:py-14 space-y-10 sm:space-y-14 lg:space-y-16">

        {/* 1. COURSES, PROGRAMS & SERVICES ADVERTISEMENT BILLBOARD (Admin Editable); hidden when empty
            so it leaves no blank gap under the hero. */}
        {(homeContent.billboardSlides?.length ?? 0) > 0 && (
        <section className="w-full">
          <CourseAdvertisementBillboard
            slides={homeContent.billboardSlides}
            onExploreService={(srv) => onSelectPlatform(srv)}
            onSelectCourse={(courseId, srv) => {
              const matched = featuredCourses.find((c) => c.id === courseId);
              if (matched) {
                setSelectedCourse(matched);
                setCurrentView('course-detail');
              } else {
                onSelectPlatform(srv);
              }
            }}
            openAuthModal={(mode, srv) => openAuthModal(mode, srv || 'code-academy', 'learner')}
          />
        </section>
        )}

        {/* ================= 2. GROUPED HORIZONTAL SCROLLING COURSE CAROUSELS ================= */}
        <section className="space-y-5 sm:space-y-6">
          
          {isLearnerSignedIn ? (
            /* Signed-in Learner View: Only Real Courses for the Learner's App */
            <>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 px-1">
                <div>
                  {homeContent.learnerSectionKicker && (
                    <p className="text-[13px] font-semibold text-[#245BFF]">{homeContent.learnerSectionKicker}</p>
                  )}
                  <h2 className="text-[26px] sm:text-[32px] font-extrabold tracking-tight text-black leading-tight mt-0.5">
                    {getAppDisplayName(learnerApp)}
                  </h2>
                </div>
                {homeContent.learnerSectionDescription && (
                  <p className="text-[14px] text-[#5E6168] max-w-md">
                    {homeContent.learnerSectionDescription}
                  </p>
                )}
              </div>

              {learnerAppCourses.length === 0 ? (
                <CourseHorizontalCarousel
                  title={getAppDisplayName(learnerApp)}
                  serviceId={learnerApp}
                  courses={[]}
                  loading={loadingCourses}
                  onSelectCourse={handleCarouselSelect}
                  onSeeAll={() => onSelectPlatform(learnerApp)}
                  emptyMessage={`${getAppDisplayName(learnerApp)} courses will appear here as soon as they are published.`}
                />
              ) : (
                [
                  learnerThreeSections.section1,
                  learnerThreeSections.section2,
                  learnerThreeSections.section3,
                ]
                  .filter((sec) => sec.courses.length > 0)
                  .map((sec, idx) => (
                    <CourseHorizontalCarousel
                      key={`${learnerApp}-sec-${idx}`}
                      title={sec.title}
                      subtitle={sec.subtitle}
                      badgeText={sec.badgeText}
                      serviceId={learnerApp}
                      courses={sec.courses}
                      loading={loadingCourses}
                      onSelectCourse={handleCarouselSelect}
                      onSeeAll={() => onSelectPlatform(learnerApp)}
                    />
                  ))
              )}
            </>
          ) : (
            /* Guest / Admin Overview View: All 4 Academies with Real Admin-Added Courses */
            <>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 sm:gap-4 px-1">
                <div>
                  {homeContent.guestSectionKicker && (
                    <p className="text-[13px] font-semibold text-[#245BFF]">{homeContent.guestSectionKicker}</p>
                  )}
                  <h2 className="text-[26px] sm:text-[32px] font-extrabold tracking-tight text-black leading-tight mt-0.5">
                    {homeContent.guestSectionTitle || 'Sportech Education Academies'}
                  </h2>
                </div>
                {homeContent.guestSectionDescription && (
                  <p className="text-[14px] text-[#5E6168] max-w-md">
                    {homeContent.guestSectionDescription}
                  </p>
                )}
              </div>

              {/* GROUP 1: SPORTECH CODE ACADEMY CAROUSEL */}
              <CourseHorizontalCarousel
                title={homeContent.academyCarousels['code-academy'].title}
                subtitle={homeContent.academyCarousels['code-academy'].subtitle}
                badgeText={homeContent.academyCarousels['code-academy'].badgeText}
                serviceId="code-academy"
                courses={codeCourses}
                loading={loadingCourses}
                isAdmin={isAdmin}
                onAddCourse={onAddCourseForService ? () => onAddCourseForService('code-academy') : undefined}
                onSelectCourse={handleCarouselSelect}
                onSeeAll={() => onSelectPlatform('code-academy')}
                emptyMessage="Sportech Code Academy courses will appear here as soon as they are published."
              />

              {/* GROUP 2: SPORTECH ATHLETE ACADEMY CAROUSEL */}
              <CourseHorizontalCarousel
                title={homeContent.academyCarousels['athlete-education'].title}
                subtitle={homeContent.academyCarousels['athlete-education'].subtitle}
                badgeText={homeContent.academyCarousels['athlete-education'].badgeText}
                serviceId="athlete-education"
                courses={athleteCourses}
                loading={loadingCourses}
                isAdmin={isAdmin}
                onAddCourse={onAddCourseForService ? () => onAddCourseForService('athlete-education') : undefined}
                onSelectCourse={handleCarouselSelect}
                onSeeAll={() => onSelectPlatform('athlete-education')}
                emptyMessage="Sportech Athlete Academy courses will appear here as soon as they are published."
              />

              {/* GROUP 3: SPORTECH COACHES ACADEMY CAROUSEL */}
              <CourseHorizontalCarousel
                title={homeContent.academyCarousels['coach-education'].title}
                subtitle={homeContent.academyCarousels['coach-education'].subtitle}
                badgeText={homeContent.academyCarousels['coach-education'].badgeText}
                serviceId="coach-education"
                courses={coachesCourses}
                loading={loadingCourses}
                isAdmin={isAdmin}
                onAddCourse={onAddCourseForService ? () => onAddCourseForService('coach-education') : undefined}
                onSelectCourse={handleCarouselSelect}
                onSeeAll={() => onSelectPlatform('coach-education')}
                emptyMessage="Sportech Coaches Academy courses will appear here as soon as they are published."
              />

              {/* GROUP 4: SPORTECH REFEREES ACADEMY CAROUSEL */}
              <CourseHorizontalCarousel
                title={homeContent.academyCarousels['referees-academy'].title}
                subtitle={homeContent.academyCarousels['referees-academy'].subtitle}
                badgeText={homeContent.academyCarousels['referees-academy'].badgeText}
                serviceId="referees-academy"
                courses={refereesCourses}
                loading={loadingCourses}
                isAdmin={isAdmin}
                onAddCourse={onAddCourseForService ? () => onAddCourseForService('referees-academy') : undefined}
                onSelectCourse={handleCarouselSelect}
                onSeeAll={() => onSelectPlatform('referees-academy')}
                emptyMessage="Sportech Referees Academy courses will appear here as soon as they are published."
              />
            </>
          )}

          {/* COURSE CATEGORIES VIVID BLUE CAROUSEL (Left-to-Right Sliding) */}
          <CourseCategoriesCarousel
            categories={resolvedCategories}
            courses={featuredCourses}
            loading={loadingCourses}
            isAdmin={isAdmin}
            onSelectCategory={(catName) =>
              onSelectCategory ? onSelectCategory(catName) : setCurrentView('courses')
            }
            onSeeAll={() =>
              onSelectCategory ? onSelectCategory('all') : setCurrentView('courses')
            }
            onManageCategories={onManageCategories}
          />

        </section>

        {/* 3. START LEARNING PANEL: milky brand side with the chosen academy's logo,
            then the academy choice and Get started (or, when signed in, the way back in). */}
        <section id="signin-section" className="scroll-mt-20" aria-labelledby="start-learning-heading">
          <div className="max-w-5xl mx-auto rounded-[28px] bg-white border border-[#E2E2DC] overflow-hidden grid grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] shadow-[0_28px_60px_-36px_rgba(0,0,0,0.4)]">
            <div className="relative overflow-hidden bg-[#F3F3EF] border-b md:border-b-0 md:border-r border-[#E2E2DC] px-6 py-7 sm:p-8 flex items-center gap-5 md:flex-col md:justify-center md:text-center">
              <MilkTexture idPrefix="st-home-milk" />
              <BrandMedallion
                key={panelLogoKey}
                src={panelBrand.logo}
                zoom={panelBrand.zoom}
                alt={`${ACADEMY_NAMES[panelLogoKey] || 'Sportech Education'} logo`}
                className="relative w-20 h-20 md:w-28 md:h-28 ring-2 ring-[#245BFF] ring-offset-[3px] ring-offset-[#F3F3EF] shadow-[0_10px_28px_rgba(0,0,0,0.12)] animate-in fade-in zoom-in-95 duration-300 motion-reduce:animate-none"
              />
              <div className="relative min-w-0">
                <p className="font-scoreboard text-[20px] sm:text-[24px] leading-none text-black">
                  {ACADEMY_NAMES[panelLogoKey] || 'Sportech Education'}
                </p>
                <p className="text-[13px] sm:text-[14px] text-[#3A3B40] mt-2 leading-snug max-w-[30ch] md:mx-auto">
                  Courses, progress and certificates in one place.
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-8 flex flex-col justify-center gap-5 min-w-0">
              <div>
                <h2 id="start-learning-heading" className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-black leading-tight">
                  {user && !requiresEmailVerification
                    ? `Welcome back${profile?.displayName ? `, ${profile.displayName.split(' ')[0]}` : ''}`
                    : homeContent.signInSectionTitle}
                </h2>
                <p className="text-[14px] sm:text-[15px] text-[#5E6168] mt-1.5 leading-snug">
                  {user && !requiresEmailVerification
                    ? `Signed in as ${profile?.displayName || user.email}.`
                    : homeContent.signInSectionSubtitle}
                </p>
              </div>

              {user ? (
                requiresEmailVerification ? (
                  <div className="p-5 rounded-xl bg-white border border-[#E2E2DC] text-center space-y-3">
                    <span className="w-12 h-12 rounded-full bg-[#245BFF] text-white flex items-center justify-center mx-auto"><MailCheck className="w-6 h-6" aria-hidden="true" /></span>
                    <div>
                      <div className="text-[18px] font-bold text-black">Verify your email</div>
                      <p className="text-[14px] text-[#5E6168] mt-1 max-w-md mx-auto">
                        Open the link we sent to <span className="font-semibold text-black break-all">{user.email}</span>, then continue here.
                      </p>
                    </div>
                    {authErrorMsg && (
                      <PopupMessageNotice
                        variant="error"
                        title="Email not confirmed"
                        message={authErrorMsg}
                        onDismiss={() => setAuthErrorMsg(null)}
                      />
                    )}
                    {authSuccessMsg && (
                      <PopupMessageNotice
                        variant="success"
                        message={authSuccessMsg}
                        onDismiss={() => setAuthSuccessMsg(null)}
                      />
                    )}
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={verifyingStatus}
                        onClick={async () => {
                          setAuthError(null);
                          setAuthSuccessMsg(null);
                          setVerifyingStatus(true);
                          try {
                            const ok = await checkEmailVerification();
                            if (ok) {
                              setAuthSuccessMsg('Email confirmed. Opening your dashboard…');
                              onSelectPlatform(selectedService);
                              setCurrentView(isAdmin || isEducator ? 'admin' : 'learner-dashboard');
                            } else {
                              setAuthError("Your email isn't confirmed yet. Open the link we sent you, then try again.");
                            }
                          } catch (err: any) {
                            setAuthError(getReadableErrorMessage(err, 'Unable to verify email status right now.'));
                          } finally {
                            setVerifyingStatus(false);
                          }
                        }}
                        className="w-full sm:w-auto bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-[14px] rounded-[12px] min-h-[44px] px-5 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
                      >
                        {verifyingStatus && <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />}
                        <span>{verifyingStatus ? 'Checking…' : "I've confirmed my email"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={resendingStatus}
                        onClick={async () => {
                          setAuthError(null);
                          setAuthSuccessMsg(null);
                          setResendingStatus(true);
                          try {
                            const already = await resendVerificationEmail();
                            if (already) {
                              onSelectPlatform(selectedService);
                              setCurrentView(isAdmin || isEducator ? 'admin' : 'learner-dashboard');
                            } else {
                              setAuthSuccessMsg(`New link sent to ${user.email}.`);
                            }
                          } catch (err: any) {
                            setAuthError(getReadableErrorMessage(err, 'Could not resend verification email yet.'));
                          } finally {
                            setResendingStatus(false);
                          }
                        }}
                        className="w-full sm:w-auto bg-white hover:bg-[#F7F7F2] border border-[#C9CAC4] text-black font-semibold text-[14px] rounded-[12px] min-h-[44px] px-5 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
                      >
                        <span>{resendingStatus ? 'Sending…' : 'Resend email'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void logout()}
                        className="text-[14px] font-semibold text-[#245BFF] hover:underline cursor-pointer min-h-[44px] px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF] rounded"
                      >
                        <span>Sign out</span>
                      </button>
                    </div>
                  </div>
                ) : (
                <div className="space-y-4">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#245BFF] text-[13px] font-semibold">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    {isEducator ? 'Educator' : isAdmin ? 'Administrator' : 'Learner'}
                  </span>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isAdmin || isEducator) {
                          setCurrentView('admin');
                        } else {
                          onSelectPlatform(selectedService);
                          setCurrentView('learner-dashboard');
                        }
                      }}
                      className="w-full sm:w-auto bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-[15px] rounded-[12px] min-h-[48px] px-6 flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
                    >
                      <span>{isAdmin || isEducator ? 'Open admin console' : 'Open my courses'}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="w-full sm:w-auto text-[14px] font-semibold text-[#245BFF] hover:underline cursor-pointer min-h-[44px] px-3 flex items-center justify-center gap-1.5 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
                )
              ) : (
                /* Visitors: pick the academy, then Get started opens the sign-in window on that academy. */
                <div className="space-y-5">
                  <fieldset>
                    <legend className="text-[13px] font-semibold text-[#4A4B50] mb-2">Academy</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {ACADEMY_CHOICES.map((choice) => {
                        const active = selectedService === choice.id;
                        return (
                          <button
                            key={choice.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setSelectedService(choice.id)}
                            className={`min-h-[52px] px-2.5 py-2 rounded-[14px] border text-left flex items-center gap-2.5 min-w-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF] ${
                              active
                                ? 'bg-[#245BFF] border-[#245BFF] text-white'
                                : 'bg-white border-[#D9D9D2] text-black hover:border-[#245BFF]/60 hover:bg-[#F7F8FF]'
                            }`}
                          >
                            <BrandMedallion src={academyBrands[choice.id].logo} zoom={academyBrands[choice.id].zoom} className="w-8 h-8" />
                            <span className="text-[14px] font-semibold leading-tight min-w-0 wrap-break-word">{choice.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <button
                    type="button"
                    onClick={() => openAuthModal('signin', selectedService, 'learner')}
                    className="w-full bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-[15px] rounded-[12px] min-h-[52px] px-6 flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-[0_10px_24px_-12px_rgba(36,91,255,0.7)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
                  >
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    <span>Get started</span>
                  </button>
                  <p className="text-[13px] text-[#5E6168] text-center -mt-2">
                    New to Sportech? You can create an account in the same window.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 4. OUR SPORTS OFFER HORIZONTAL MARQUEE CARD */}
        <PartnerLogosMarquee
          title={homeContent.sportsOfferTitle}
          ariaLabel={homeContent.sportsOfferTitle || 'Our Sports Offer'}
          emptyMessage={homeContent.sportsOfferEmptyMessage}
          visitorEmptyMessage="Our sports line-up is coming soon."
          addButtonLabel={homeContent.sportsOfferAddButtonLabel}
          logos={sportLogos}
          loading={loadingSportLogos}
          isAdmin={isAdmin}
          onManageLogos={onManageSportLogos}
        />

        {/* 5. PARTNER & BENCHMARK LOGOS HORIZONTAL MARQUEE CARD */}
        <PartnerLogosMarquee
          title={homeContent.partnerMarqueeTitle || undefined}
          emptyMessage={homeContent.partnerMarqueeEmptyMessage}
          visitorEmptyMessage="Our partner organizations will be shown here soon."
          addButtonLabel={homeContent.partnerMarqueeAddButtonLabel}
          logos={partnerLogos}
          loading={loadingPartnerLogos}
          isAdmin={isAdmin}
          onManageLogos={onManagePartnerLogos}
        />

      </div>
      </div>
    </div>
  );
};
