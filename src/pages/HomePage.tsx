import React, { useState, useMemo, useEffect } from 'react';
import {
  Code2,
  GraduationCap,
  Trophy,
  ArrowRight,
  Sparkles,
  Mail,
  Check,
  LogOut,
  UserPlus,
  Scale,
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
import { CourseCategoriesCarousel } from '../components/courses/CourseCategoriesCarousel';
import { getCarouselItemsForService, distributeAppCoursesIntoThreeSections } from '../utils/carouselCourseData';
import { CourseAdvertisementBillboard } from '../components/ads/CourseAdvertisementBillboard';
import { PartnerLogosMarquee } from '../components/PartnerLogosMarquee';
import { educationService } from '../services/educationService';
import { getCachedSiteContent, resolveInnovationsImage, subscribeToSiteContentChanges } from '../utils/siteContent';
import { PopupMessageNotice } from '../components/PopupMessageNotice';
import { SportechLogo } from '../components/SportechLogo';
import { PageHeroBanner } from '../components/common/PageHeroBanner';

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

  const handleCarouselSelect = (item: CarouselCourseItem) => {
    if (item.courseRef) {
      setSelectedCourse(item.courseRef);
      setCurrentView('course-detail');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      if (!user) {
        openAuthModal('signup', item.serviceId, 'learner');
      } else {
        onSelectPlatform(item.serviceId);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] text-slate-900 font-sans selection:bg-blue-600 selection:text-white overflow-x-clip relative">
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
            <label htmlFor="education-hero-search" className="sr-only">Search courses</label>
            <input
              id="education-hero-search"
              type="search"
              value={heroSearch}
              onChange={(e) => setHeroSearch(e.target.value)}
              placeholder="Search courses, e.g. Python or coaching"
              className="flex-1 min-w-0 min-h-[48px] px-4 rounded-full bg-white text-black placeholder:text-[#6B6B66] text-base sm:text-sm border border-[#E6E6E0] outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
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
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-full max-w-[1000px] h-[420px] sm:h-[500px] bg-linear-to-tr from-amber-100/50 via-blue-100/40 to-sky-100/30 rounded-full blur-[110px] pointer-events-none" />
        <div className="absolute top-16 left-4 sm:left-12 w-48 sm:w-80 h-48 sm:h-80 bg-blue-100/40 rounded-full blur-[90px] pointer-events-none" />
        <div className="absolute top-28 right-4 sm:right-12 w-48 sm:w-80 h-48 sm:h-80 bg-amber-100/40 rounded-full blur-[90px] pointer-events-none" />
      </div>

      <div className="relative z-10 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 py-8 sm:py-12 lg:py-16 space-y-10 sm:space-y-16 lg:space-y-20">

        {/* 1. COURSES, PROGRAMS & SERVICES ADVERTISEMENT BILLBOARD (Admin Editable) */}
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

        {/* ================= 2. GROUPED HORIZONTAL SCROLLING COURSE CAROUSELS ================= */}
        <section className="space-y-12">
          
          {isLearnerSignedIn ? (
            /* Signed-in Learner View: Only Real Courses for the Learner's App */
            <>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-4">
                <div>
                  {homeContent.learnerSectionKicker && (
                    <div className="text-xs font-bold uppercase tracking-wider text-blue-600 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                      <span>{homeContent.learnerSectionKicker}</span>
                    </div>
                  )}
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                    {getAppDisplayName(learnerApp)}
                  </h2>
                </div>
                {homeContent.learnerSectionDescription && (
                  <p className="text-xs text-slate-500 max-w-md">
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
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-4">
                <div>
                  {homeContent.guestSectionKicker && (
                    <div className="text-xs font-bold uppercase tracking-wider text-blue-600 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                      <span>{homeContent.guestSectionKicker}</span>
                    </div>
                  )}
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
                    {homeContent.guestSectionTitle || 'Sportech Education Academies'}
                  </h2>
                </div>
                {homeContent.guestSectionDescription && (
                  <p className="text-xs text-slate-500 max-w-md">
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

        {/* 3. SPORTECH EDUCATION GET STARTED PORTAL */}
        <section id="signin-section" className="scroll-mt-20">
          <div className="max-w-3xl mx-auto rounded-2xl bg-white border border-stone-200/90 shadow-lg">
            <div className="h-1 bg-linear-to-r from-[#245BFF] via-indigo-600 to-sky-500 w-full rounded-t-2xl" />

            <div className="p-4 sm:p-6 space-y-4">
              {/* Compact Brand Lockup with Slogan Below Logo */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pb-3 border-b border-stone-100">
                <SportechLogo
                  format="circular-emblem"
                  size="xs"
                  activeService={selectedService}
                  className="w-36 sm:w-44 shrink-0 self-start sm:self-center"
                />
                <div className="min-w-0">
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight leading-tight">
                    {homeContent.signInSectionTitle}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug wrap-break-word">
                    {homeContent.signInSectionSubtitle}
                  </p>
                </div>
              </div>

              {/* Already Signed In Status */}
              {user ? (
                requiresEmailVerification ? (
                  <div className="p-5 rounded-xl bg-amber-50/70 border border-amber-200 text-center space-y-3">
                    <div className="w-10 h-10 rounded-full bg-amber-100 border border-amber-300 text-amber-700 flex items-center justify-center mx-auto">
                      <MailCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-amber-700">Email Verification Required</div>
                      <div className="text-sm font-bold text-slate-900 mt-0.5">{user.email}</div>
                      <p className="text-xs text-slate-600 mt-1 max-w-md mx-auto">
                        Please click the verification link in your inbox before entering your dashboard.
                      </p>
                    </div>
                    {authErrorMsg && (
                      <PopupMessageNotice
                        variant="error"
                        title="Verification Issue"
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
                              setAuthSuccessMsg('Email verified! Entering your workspace...');
                              onSelectPlatform(selectedService);
                              setCurrentView(isAdmin || isEducator ? 'admin' : 'learner-dashboard');
                            } else {
                              setAuthError('Email not verified yet. Please click the verification link in your email inbox.');
                            }
                          } catch (err: any) {
                            setAuthError(getReadableErrorMessage(err, 'Unable to verify email status right now.'));
                          } finally {
                            setVerifyingStatus(false);
                          }
                        }}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${verifyingStatus ? 'animate-spin' : ''}`} />
                        <span>{verifyingStatus ? 'Checking...' : "I've Verified — Continue"}</span>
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
                              setAuthSuccessMsg(`Verification email resent to ${user.email}.`);
                            }
                          } catch (err: any) {
                            setAuthError(getReadableErrorMessage(err, 'Could not resend verification email yet.'));
                          } finally {
                            setResendingStatus(false);
                          }
                        }}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>{resendingStatus ? 'Sending...' : 'Resend Email'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void logout()}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl border border-stone-300 hover:bg-stone-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5 text-slate-500" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                ) : (
                <div className="p-5 rounded-xl bg-slate-50 border border-stone-200 text-center space-y-3">
                  <div className="w-10 h-10 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-700 flex items-center justify-center mx-auto">
                    <Check className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Signed in as</div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">{profile?.displayName || user.email}</div>
                    <div className="text-xs text-[#245BFF] font-semibold mt-0.5">
                      {isEducator ? 'Certified Educator' : isAdmin ? 'Administrator' : 'Active Learner'}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
                    <button
                      onClick={() => {
                        if (isAdmin || isEducator) {
                          setCurrentView('admin');
                        } else {
                          onSelectPlatform(selectedService);
                          setCurrentView('learner-dashboard');
                        }
                      }}
                      className="w-full sm:w-auto px-5 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Enter Workspace</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void logout()}
                      className="w-full sm:w-auto px-4 py-2 rounded-xl border border-stone-300 hover:bg-stone-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-slate-500" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
                )
              ) : (
                /* Unauthenticated Get Started Academy Selector (Auth happens inside Get Started dialog) */
                <div className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-2">
                      Choose Your Academy Track
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedService('coach-education')}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 min-w-0 ${
                          selectedService === 'coach-education'
                            ? 'bg-blue-50 border-[#245BFF] text-blue-900 font-bold'
                            : 'bg-stone-50 border-stone-200 text-slate-700 hover:bg-stone-100'
                        }`}
                      >
                        <Trophy className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <span className="text-xs truncate">Coaches</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedService('code-academy')}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 min-w-0 ${
                          selectedService === 'code-academy'
                            ? 'bg-blue-50 border-[#245BFF] text-blue-900 font-bold'
                            : 'bg-stone-50 border-stone-200 text-slate-700 hover:bg-stone-100'
                        }`}
                      >
                        <Code2 className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <span className="text-xs truncate">Code</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedService('athlete-education')}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 min-w-0 ${
                          selectedService === 'athlete-education'
                            ? 'bg-blue-50 border-[#245BFF] text-blue-900 font-bold'
                            : 'bg-stone-50 border-stone-200 text-slate-700 hover:bg-stone-100'
                        }`}
                      >
                        <GraduationCap className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <span className="text-xs truncate">Athletes</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedService('referees-academy')}
                        className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 min-w-0 ${
                          selectedService === 'referees-academy'
                            ? 'bg-blue-50 border-[#245BFF] text-blue-900 font-bold'
                            : 'bg-stone-50 border-stone-200 text-slate-700 hover:bg-stone-100'
                        }`}
                      >
                        <Scale className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <span className="text-xs truncate">Referees</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-slate-500">
                      Click Get Started to register a new learner account or sign in to your existing workspace.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAuthModal('signup', selectedService, 'learner')}
                      className="px-6 py-3 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors shadow-xs cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <UserPlus className="w-4 h-4 shrink-0" />
                      <span>Get started</span>
                      <ArrowRight className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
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
