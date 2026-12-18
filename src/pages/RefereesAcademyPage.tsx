import React, { useEffect, useState } from 'react';
import {
  Scale,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { AcademyHeroContent, Course } from '../types';
import { resolveCoursePricing, useForexRate } from '../utils/forex';
import { educationService } from '../services/educationService';
import {
  getCachedSiteContent,
  resolveInnovationsImage,
  subscribeToSiteContentChanges,
} from '../utils/siteContent';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { SportechLogo } from '../components/SportechLogo';

interface RefereesAcademyPageProps {
  courses: Course[];
  setSelectedCourse: (course: Course) => void;
  openEnquiryModal: () => void;
}

export const RefereesAcademyPage: React.FC<RefereesAcademyPageProps> = ({
  courses,
  setSelectedCourse,
  openEnquiryModal,
}) => {
  const { rateData } = useForexRate();
  const refCourses = courses.filter((c) => c.serviceId === 'referees-academy');
  const [hero, setHero] = useState<AcademyHeroContent>(
    () =>
      getCachedSiteContent().home.academyHeroes?.['referees-academy'] || {
        eyebrow: 'Sportech Referees Academy',
        title: 'Sportech Referees Academy',
        subtitle: '',
        imageUrl: '',
      }
  );

  useEffect(() => {
    let active = true;
    educationService
      .getSitePageContent('home')
      .then((res) => {
        if (active && res.academyHeroes?.['referees-academy']) {
          setHero(res.academyHeroes['referees-academy']);
        }
      })
      .catch(() => {});
    const unsubCloud = educationService.subscribeAllSitePagesContent((all) => {
      if (active && all.home.academyHeroes?.['referees-academy']) {
        setHero(all.home.academyHeroes['referees-academy']);
      }
    });
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (active && all.home.academyHeroes?.['referees-academy']) {
        setHero(all.home.academyHeroes['referees-academy']);
      }
    });
    return () => {
      active = false;
      unsubCloud();
      unsubLocal();
    };
  }, []);

  return (
    <div className="space-y-12 sm:space-y-16 pb-16 sm:pb-20 bg-white text-slate-900">
      <PageHeroBanner
        variant="section"
        imageUrl={resolveInnovationsImage(hero.imageUrl, 'events')}
        imageAlt={hero.title || 'Sportech Referees Academy'}
        serviceLogo={<SportechLogo format="icon-only" size="md" activeService="referees-academy" />}
        eyebrow={hero.eyebrow}
        title={hero.title || 'Sportech Referees Academy'}
        subtitle={hero.subtitle}
      />

      {/* Clean Action & Stats Strip Below Hero */}
      <section className="bg-[#faf8f5] border-b border-stone-200 py-5 -mt-12 sm:-mt-16">
        <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex flex-wrap items-center gap-6 sm:gap-10">
            <div>
              <div className="text-xl sm:text-2xl font-extrabold text-slate-950 font-['Space_Grotesk'] tabular-nums">
                {refCourses.length}
              </div>
              <div className="text-[11px] text-slate-500">Registered Courses</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={openEnquiryModal}
              className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition-colors flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <span>Enrol as Match Official</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
            <a
              href="#courses-section"
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-stone-300 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors"
            >
              <span>Browse Courses</span>
            </a>
          </div>
        </div>
      </section>

      <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 space-y-12 sm:space-y-16">

      {/* Courses Section */}
      <div id="courses-section" className="space-y-6 scroll-mt-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 font-['Azonix']">
              Referees Academy Courses
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Live courses published by Sportech Referees Academy administrators.
            </p>
          </div>
          <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
            {refCourses.length} Registered Courses
          </span>
        </div>

        {refCourses.length === 0 ? (
          <div className="p-12 text-center rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <Scale className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">No Referees Academy Courses Published Yet</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              This space is ready for real match officiating courses added by the Admin.
            </p>
            <button
              onClick={openEnquiryModal}
              className="mt-2 px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs cursor-pointer"
            >
              Register Interest
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {refCourses.map((c) => (
              <div
                key={c.id}
                onClick={() => setSelectedCourse(c)}
                className="group cursor-pointer rounded-2xl bg-white border border-slate-200 hover:border-amber-400 hover:shadow-lg transition-all overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-44 overflow-hidden bg-slate-900">
                    {c.thumbnail && (
                      <img
                        src={c.thumbnail}
                        alt={c.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <div className="absolute top-3 left-3">
                      <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[10px] font-bold uppercase tracking-wider shadow-xs">
                        {c.category || 'Match Officiating'}
                      </span>
                    </div>
                    {c.duration && (
                      <div className="absolute bottom-3 left-3 flex items-center gap-1 text-[11px] font-medium text-white bg-black/50 px-2 py-0.5 rounded">
                        <Clock className="w-3.5 h-3.5 text-amber-300" />
                        <span>{c.duration}</span>
                      </div>
                    )}
                  </div>
                  <div className="p-5 space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-2 group-hover:text-amber-600 transition-colors">
                      {c.title}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-2">
                      {c.description || 'Certified referee pedagogy and practical incident analysis.'}
                    </p>
                  </div>
                </div>

                <div className="p-5 pt-0">
                  <div className="flex items-center justify-between text-xs text-slate-500 pt-3 border-t border-slate-100 gap-2">
                    {(() => {
                      const pricing = resolveCoursePricing(c, rateData.ugxPerUsd);
                      return pricing.isFree ? (
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-extrabold uppercase text-[10px]">
                            FREE
                          </span>
                          <span className="text-[11px] font-semibold text-emerald-700">UGX 0 / $0.00</span>
                        </div>
                      ) : (
                        <div className="flex flex-col">
                          <span className="font-bold text-amber-700 text-sm">
                            {pricing.ugxFormatted}
                          </span>
                          <span className="text-[11px] font-bold text-emerald-700">
                            &asymp; {pricing.usdFormatted} USD
                          </span>
                        </div>
                      );
                    })()}
                    <span className="flex items-center gap-1 font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform shrink-0">
                      <span>View Course</span>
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
