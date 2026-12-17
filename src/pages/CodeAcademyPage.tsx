import React, { useEffect, useState } from 'react';
import {
  Code2,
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

interface CodeAcademyPageProps {
  courses: Course[];
  setSelectedCourse: (course: Course) => void;
  openEnquiryModal: () => void;
}

export const CodeAcademyPage: React.FC<CodeAcademyPageProps> = ({
  courses,
  setSelectedCourse,
  openEnquiryModal,
}) => {
  const { rateData } = useForexRate();
  const codeCourses = courses.filter((c) => c.serviceId === 'code-academy');
  const [hero, setHero] = useState<AcademyHeroContent>(
    () =>
      getCachedSiteContent().home.academyHeroes?.['code-academy'] || {
        eyebrow: 'Sportech Code Academy',
        title: 'Sportech Code Academy',
        subtitle: '',
        imageUrl: '',
      }
  );

  useEffect(() => {
    let active = true;
    educationService
      .getSitePageContent('home')
      .then((res) => {
        if (active && res.academyHeroes?.['code-academy']) {
          setHero(res.academyHeroes['code-academy']);
        }
      })
      .catch(() => {});
    const unsubCloud = educationService.subscribeAllSitePagesContent((all) => {
      if (active && all.home.academyHeroes?.['code-academy']) {
        setHero(all.home.academyHeroes['code-academy']);
      }
    });
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (active && all.home.academyHeroes?.['code-academy']) {
        setHero(all.home.academyHeroes['code-academy']);
      }
    });
    return () => {
      active = false;
      unsubCloud();
      unsubLocal();
    };
  }, []);

  return (
    <div className="bg-white text-slate-900">
      <PageHeroBanner
        variant="section"
        imageUrl={resolveInnovationsImage(hero.imageUrl, 'education')}
        imageAlt={hero.title || 'Sportech Code Academy'}
        serviceLogo={<SportechLogo format="icon-only" size="md" activeService="code-academy" />}
        eyebrow={hero.eyebrow}
        title={hero.title || 'Sportech Code Academy'}
        subtitle={hero.subtitle}
      />

      {/* Clean Action Bar Below Hero */}
      <div className="border-b border-slate-200 bg-slate-50/80">
        <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-slate-600">
            Sportech Code Academy ({codeCourses.length} Courses)
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={openEnquiryModal}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider font-['Space_Grotesk'] shadow-xs transition-all flex items-center gap-2 cursor-pointer"
            >
              <span>Enrol / Enquire</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#courses-section"
              className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-xs transition-colors shadow-xs"
            >
              Browse Courses
            </a>
          </div>
        </div>
      </div>

      <div className="space-y-12 sm:space-y-16 py-10 sm:py-12 pb-16 sm:pb-20 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12">

      {/* Available Code Academy Courses */}
      <div id="courses-section" className="space-y-6 pt-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 font-['Azonix']">
            Code Academy Courses
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Live courses published by Sportech Code Academy administrators.
          </p>
        </div>

        {codeCourses.length === 0 ? (
          <div className="p-10 text-center rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <Code2 className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">No Code Academy Courses Published Yet</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              This space is ready for real software engineering and tech courses added by the Admin.
            </p>
            <button
              onClick={openEnquiryModal}
              className="mt-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer"
            >
              Register Interest
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {codeCourses.map((course) => (
            <div
              key={course.id}
              onClick={() => setSelectedCourse(course)}
              className="cursor-pointer group rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col justify-between hover:border-blue-400 transition-all shadow-xs hover:shadow-sm"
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
                  <div className="absolute top-3 left-3">
                    <span className="px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-white text-blue-700 shadow-xs border border-blue-200">
                      {course.category}
                    </span>
                  </div>
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-white">
                    <span className="flex items-center gap-1 text-[11px] font-medium">
                      <Clock className="w-3.5 h-3.5 text-blue-200" />
                      {course.duration}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/50 text-[10px] font-medium text-white border border-white/20">
                      {course.level}
                    </span>
                  </div>
                </div>

                <div className="p-5">
                  <h4 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2">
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
                    {course.instructorName || 'Sportech Faculty'}
                  </span>
                  <span className="text-xs font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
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
