import { NO_SPORT_ID } from '../utils/catalogueView';
import { ReadMore } from '../components/common/ReadMore';
import React, { useEffect, useState } from 'react';
import { EmptyState } from '../components/common/EmptyState';
import { AcademyCourseCard } from '../components/courses/AcademyCourseCard';
import {
  Trophy,
  CheckCircle2,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { AcademyHeroContent, Sport, Course } from '../types';
import { SportIcon } from '../components/SportIcon';
import { useForexRate } from '../utils/forex';
import { educationService } from '../services/educationService';
import {
  getCachedSiteContent,
  resolveInnovationsImage,
  subscribeToSiteContentChanges,
} from '../utils/siteContent';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { SportechLogo } from '../components/SportechLogo';

interface CoachEducationPageProps {
  /** True until the sports and courses have arrived. */
  loading?: boolean;
  sports: Sport[];
  courses: Course[];
  selectedSportId?: string;
  setSelectedCourse: (course: Course) => void;
  openEnquiryModal: () => void;
}

export const CoachEducationPage: React.FC<CoachEducationPageProps> = ({
  loading = false,
  sports,
  courses,
  selectedSportId,
  setSelectedCourse,
  openEnquiryModal,
}) => {
  const { rateData } = useForexRate();
  const [activeSportId, setActiveSportId] = useState<string>(selectedSportId || sports[0]?.id || '');
  const [hero, setHero] = useState<AcademyHeroContent>(
    () =>
      getCachedSiteContent().home.academyHeroes?.['coach-education'] || {
        eyebrow: 'Sportech Coaches Academy',
        title: 'Sportech Coaches Academy',
        subtitle: '',
        imageUrl: '',
      }
  );

  useEffect(() => {
    let active = true;
    educationService
      .getSitePageContent('home')
      .then((res) => {
        if (active && res.academyHeroes?.['coach-education']) {
          setHero(res.academyHeroes['coach-education']);
        }
      })
      .catch(() => {});
    const unsubCloud = educationService.subscribeAllSitePagesContent((all) => {
      if (active && all.home.academyHeroes?.['coach-education']) {
        setHero(all.home.academyHeroes['coach-education']);
      }
    });
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (active && all.home.academyHeroes?.['coach-education']) {
        setHero(all.home.academyHeroes['coach-education']);
      }
    });
    return () => {
      active = false;
      unsubCloud();
      unsubLocal();
    };
  }, []);

  const waitingForSports = loading && sports.length === 0;
  const activeSport = sports.find((s) => s.id === activeSportId) || sports[0];
  const sportCourses = courses.filter(
    (c) => c.serviceId === 'coach-education' && (!activeSportId || !c.sportId || c.sportId === activeSportId || c.sportId === 'all-sports' || c.sportId === NO_SPORT_ID)
  );

  return (
    <div className="bg-white text-slate-900">
      <PageHeroBanner
        variant="section"
        imageUrl={resolveInnovationsImage(hero.imageUrl, 'education')}
        imageAlt={hero.title || 'Sportech Coaches Academy'}
        serviceLogo={<SportechLogo format="icon-only" size="md" activeService="coach-education" />}
        eyebrow={hero.eyebrow}
        title={hero.title || 'Sportech Coaches Academy'}
        subtitle={hero.subtitle}
      />

      {/* Clean Action Bar Below Hero */}
      <div className="border-b border-slate-200 bg-slate-50/80">
        <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-slate-600 flex items-center gap-2">
            <Trophy className="w-4 h-4 text-blue-600" />
            <span>
              {sports.length > 0
                ? `${sports.length} Registered Sporting Discipline${sports.length === 1 ? '' : 's'}`
                : 'Sportech Coaches Academy'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={openEnquiryModal}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider shadow-sm transition-all flex items-center gap-2 cursor-pointer"
            >
              <span>Apply for Coach Cohort</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#sports-interactive"
              className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-xs transition-colors shadow-xs"
            >
              Browse Coaching Curricula
            </a>
          </div>
        </div>
      </div>

      <div className="space-y-12 sm:space-y-16 py-10 sm:py-12 pb-16 sm:pb-20 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12">

      {/* Interactive Sports Explorer */}
      <div id="sports-interactive" className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-700">Sporting Disciplines</span>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
              {sports.length > 0 || waitingForSports ? 'Select a Sport to Explore Methodology' : 'Coaching Disciplines'}
            </h2>
          </div>
          {!waitingForSports && (
            <span className="text-xs text-slate-500 font-semibold">
              {sports.length} Discipline{sports.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {waitingForSports ? (
          <div role="status">
            <span className="sr-only">Loading sports…</span>
            <div aria-hidden="true" className="grid grid-cols-2 sm:grid-cols-5 xl:grid-cols-10 gap-2.5">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="h-[86px] rounded-2xl bg-slate-100 motion-safe:animate-pulse" />
              ))}
            </div>
          </div>
        ) : sports.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No sports added yet"
            message="Coaching programmes for each sport are coming soon."
          />
        ) : (
        <div className="grid grid-cols-2 sm:grid-cols-5 xl:grid-cols-10 gap-2.5">
          {sports.map((sport) => {
            const isActive = sport.id === (activeSport?.id || activeSportId);
            return (
              <button
                key={sport.id}
                onClick={() => setActiveSportId(sport.id)}
                className={`p-3 rounded-2xl border flex flex-col items-center text-center gap-2 transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white border-blue-600 shadow-md scale-[1.03] font-bold'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 shadow-xs'
                }`}
              >
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                  isActive ? 'bg-white/20 text-white' : 'bg-sky-50 text-blue-700'
                }`}>
                  <SportIcon sportId={sport.id} size={22} />
                </div>
                <span className="text-xs min-w-0 wrap-break-word w-full">{sport.name}</span>
              </button>
            );
          })}
        </div>
        )}

        {/* Active Sport Detail Card */}
        {activeSport && (
          <div className="rounded-3xl bg-white border border-slate-200 overflow-hidden shadow-sm">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              
              {/* Image banner */}
              <div className="lg:col-span-5 relative h-72 lg:h-auto min-h-[340px] bg-slate-900">
                {activeSport.image && (
                  <img
                    src={activeSport.image}
                    alt={activeSport.name}
                    className="w-full h-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-linear-to-t from-slate-950/90 via-slate-950/30 to-transparent lg:bg-linear-to-r" />
                <div className="absolute bottom-4 left-4 right-4 sm:bottom-6 sm:left-6 sm:right-6 space-y-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white text-slate-900 text-xs font-bold shadow-sm max-w-full">
                    <SportIcon sportId={activeSport.id} size={16} className="text-blue-600 shrink-0" />
                    <span className="min-w-0 wrap-break-word">{activeSport.name} Coaching Curriculum</span>
                  </div>
                  <h3 className="text-xl sm:text-3xl font-extrabold text-white">
                    {activeSport.name} Coach Pathway
                  </h3>
                  <ReadMore lines={2} onDark className="text-xs text-slate-200 max-w-sm">
                    {activeSport.description}
                  </ReadMore>
                </div>
              </div>

              {/* Sport details and topics */}
              <div className="lg:col-span-7 p-4 sm:p-8 space-y-6">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700 mb-1 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="wrap-break-word">Sport Overview & Pedagogical Methodology</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {activeSport.description}
                  </p>
                </div>

                {(activeSport.coachingTopics?.length ?? 0) > 0 && (
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Core Coaching Topics in {activeSport.name}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeSport.coachingTopics?.map((topic, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 flex items-center gap-2.5 shadow-2xs"
                      >
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-medium">{topic}</span>
                      </div>
                    ))}
                  </div>
                </div>
                )}

                {activeSport.keyCompetencies && activeSport.keyCompetencies.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
                      Key Competencies Evaluated
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {activeSport.keyCompetencies.map((comp, idx) => (
                        <span
                          key={idx}
                          className="px-3 py-1 rounded-lg bg-slate-100 text-slate-800 border border-slate-200 text-xs font-medium"
                        >
                          {comp}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 flex items-center gap-4">
                  <button
                    onClick={openEnquiryModal}
                    className="w-full sm:w-auto justify-center text-center px-4 sm:px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs uppercase tracking-wider transition-colors shadow-xs flex items-center gap-2"
                  >
                    <span>Request {activeSport.name} Cohort Schedule</span>
                    <ArrowRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

      </div>

      {/* Courses in Coach Education */}
      <div className="space-y-6 pt-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Available Coaching Modules{loading && sportCourses.length === 0 ? '' : ` (${sportCourses.length})`}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Enrol in theoretical and field-tested coaching programmes.
          </p>
        </div>

        {loading && sportCourses.length === 0 ? (
          <div role="status">
            <span className="sr-only">Loading courses…</span>
            <div aria-hidden="true" className="h-48 rounded-2xl bg-slate-100 motion-safe:animate-pulse" />
          </div>
        ) : sportCourses.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No coaching courses published yet"
            message={`Coaching courses for ${activeSport?.name || 'this sport'} are coming soon. Ask to be notified when the next cohort opens.`}
            actionLabel="Notify me"
            onAction={openEnquiryModal}
          />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sportCourses.map((course) => (
              <AcademyCourseCard
                key={course.id}
                course={course}
                ugxPerUsd={rateData.ugxPerUsd}
                onOpen={setSelectedCourse}
                instructorFallback="Sportech Coach Faculty"
                categoryIcon={course.sportId ? <SportIcon sportId={course.sportId} size={14} className="text-white" /> : undefined}
              />
          ))}
        </div>
        )}
      </div>
      </div>
    </div>
  );
};
