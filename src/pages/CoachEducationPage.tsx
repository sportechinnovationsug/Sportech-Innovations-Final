import React, { useEffect, useState } from 'react';
import {
  Trophy,
  CheckCircle2,
  Clock,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { AcademyHeroContent, Sport, Course } from '../types';
import { SportIcon } from '../components/SportIcon';
import { resolveCoursePricing, useForexRate } from '../utils/forex';
import { educationService } from '../services/educationService';
import {
  getCachedSiteContent,
  resolveInnovationsImage,
  subscribeToSiteContentChanges,
} from '../utils/siteContent';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { SportechLogo } from '../components/SportechLogo';

interface CoachEducationPageProps {
  sports: Sport[];
  courses: Course[];
  selectedSportId?: string;
  setSelectedCourse: (course: Course) => void;
  openEnquiryModal: () => void;
}

export const CoachEducationPage: React.FC<CoachEducationPageProps> = ({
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

  const activeSport = sports.find((s) => s.id === activeSportId) || sports[0];
  const sportCourses = courses.filter(
    (c) => c.serviceId === 'coach-education' && (!activeSportId || !c.sportId || c.sportId === activeSportId)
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
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider font-['Space_Grotesk'] shadow-sm transition-all flex items-center gap-2 cursor-pointer"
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
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 font-['Azonix'] mt-1">
              {sports.length > 0 ? 'Select a Sport to Explore Methodology' : 'Coaching Disciplines'}
            </h2>
          </div>
          <span className="text-xs text-slate-500 font-semibold">
            {sports.length} Discipline{sports.length === 1 ? '' : 's'}
          </span>
        </div>

        {sports.length === 0 ? (
          <div className="p-10 text-center rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <Trophy className="w-9 h-9 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">No Sporting Disciplines Added Yet</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Admins can add sporting disciplines and coaching curricula from the Admin Portal.
            </p>
          </div>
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
                <span className="text-xs truncate w-full">{sport.name}</span>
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
                    <span className="truncate">{activeSport.name} Coaching Curriculum</span>
                  </div>
                  <h3 className="text-xl sm:text-3xl font-extrabold text-white font-['Azonix']">
                    {activeSport.name} Coach Pathway
                  </h3>
                  <p className="text-xs text-slate-200 line-clamp-2 max-w-sm">
                    {activeSport.description}
                  </p>
                </div>
              </div>

              {/* Sport details and topics */}
              <div className="lg:col-span-7 p-4 sm:p-8 space-y-6">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700 mb-1 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="line-clamp-2">Sport Overview & Pedagogical Methodology</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {activeSport.description}
                  </p>
                </div>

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
          <h2 className="text-2xl font-bold text-slate-900 font-['Azonix']">
            Available Coaching Modules ({sportCourses.length})
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Enrol in theoretical and field-tested coaching programmes.
          </p>
        </div>

        {sportCourses.length === 0 ? (
          <div className="p-10 text-center rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <Trophy className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">No Coaching Courses Published Yet</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              This space is ready for real coaching courses added by the Admin for {activeSport?.name || 'this sport'}.
            </p>
            <button
              onClick={openEnquiryModal}
              className="mt-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
            >
              Request Cohort Notification
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sportCourses.map((course) => (
            <div
              key={course.id}
              onClick={() => setSelectedCourse(course)}
              className="cursor-pointer group rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col justify-between hover:border-blue-400 hover:shadow-md transition-all shadow-xs"
            >
              <div>
                <div className="relative h-44 overflow-hidden bg-slate-900">
                  {course.thumbnail && (
                    <img
                      src={course.thumbnail}
                      alt={course.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  )}
                  <div className="absolute inset-0 bg-linear-to-t from-slate-950/70 via-transparent to-transparent" />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-white text-slate-800 shadow-xs border border-slate-200 flex items-center gap-1.5">
                      {course.sportId && <SportIcon sportId={course.sportId} size={14} className="text-blue-600" />}
                      <span>{course.category}</span>
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-white">
                    <span className="flex items-center gap-1 text-[11px] font-medium">
                      <Clock className="w-3.5 h-3.5 text-sky-300" />
                      {course.duration}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/50 text-[10px] font-medium text-white border border-white/20">
                      {course.level}
                    </span>
                  </div>
                </div>

                <div className="p-5">
                  <h4 className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors line-clamp-2">
                    {course.title}
                  </h4>
                  <p className="mt-2 text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {course.description}
                  </p>
                </div>
              </div>

              <div className="p-5 pt-0 border-t border-slate-100 mt-3 space-y-2.5">
                {(() => {
                  const pricing = resolveCoursePricing(course, rateData.ugxPerUsd);
                  return pricing.isFree ? (
                    <div className="flex items-center justify-between pt-3 text-xs">
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-extrabold uppercase text-[10px]">
                        FREE
                      </span>
                      <span className="font-semibold text-emerald-700">UGX 0 / $0.00 USD</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between pt-3 text-xs">
                      <span className="font-extrabold text-slate-900">{pricing.ugxFormatted}</span>
                      <span className="font-bold text-emerald-700">&asymp; {pricing.usdFormatted} USD</span>
                    </div>
                  );
                })()}
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">
                    {course.instructorName || 'Sportech Coach Faculty'}
                  </span>
                  <span className="text-xs font-semibold text-blue-700 group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                    <span>View Details</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </div>
      </div>
    </div>
  );
};
