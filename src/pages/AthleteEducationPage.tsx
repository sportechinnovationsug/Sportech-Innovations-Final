import React, { useEffect, useState } from 'react';
import { AcademyCourseCard } from '../components/courses/AcademyCourseCard';
import {
  GraduationCap,
  ArrowRight,
} from 'lucide-react';
import { AcademyHeroContent, Course } from '../types';
import { useForexRate } from '../utils/forex';
import { educationService } from '../services/educationService';
import {
  getCachedSiteContent,
  resolveInnovationsImage,
  subscribeToSiteContentChanges,
} from '../utils/siteContent';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { SportechLogo } from '../components/SportechLogo';

interface AthleteEducationPageProps {
  courses: Course[];
  setSelectedCourse: (course: Course) => void;
  openEnquiryModal: () => void;
}

export const AthleteEducationPage: React.FC<AthleteEducationPageProps> = ({
  courses,
  setSelectedCourse,
  openEnquiryModal,
}) => {
  const { rateData } = useForexRate();
  const athleteCourses = courses.filter((c) => c.serviceId === 'athlete-education');
  const [hero, setHero] = useState<AcademyHeroContent>(
    () =>
      getCachedSiteContent().home.academyHeroes?.['athlete-education'] || {
        eyebrow: 'Sportech Athlete Academy',
        title: 'Sportech Athlete Academy',
        subtitle: '',
        imageUrl: '',
      }
  );

  useEffect(() => {
    let active = true;
    educationService
      .getSitePageContent('home')
      .then((res) => {
        if (active && res.academyHeroes?.['athlete-education']) {
          setHero(res.academyHeroes['athlete-education']);
        }
      })
      .catch(() => {});
    const unsubCloud = educationService.subscribeAllSitePagesContent((all) => {
      if (active && all.home.academyHeroes?.['athlete-education']) {
        setHero(all.home.academyHeroes['athlete-education']);
      }
    });
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (active && all.home.academyHeroes?.['athlete-education']) {
        setHero(all.home.academyHeroes['athlete-education']);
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
        imageUrl={resolveInnovationsImage(hero.imageUrl, 'community')}
        imageAlt={hero.title || 'Sportech Athlete Academy'}
        serviceLogo={<SportechLogo format="icon-only" size="md" activeService="athlete-education" />}
        eyebrow={hero.eyebrow}
        title={hero.title || 'Sportech Athlete Academy'}
        subtitle={hero.subtitle}
      />

      {/* Clean Action Bar Below Hero */}
      <div className="border-b border-slate-200 bg-slate-50/80">
        <div className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-slate-600">
            Sportech Athlete Academy ({athleteCourses.length} Courses)
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={openEnquiryModal}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs uppercase tracking-wider shadow-xs transition-all flex items-center gap-2 cursor-pointer"
            >
              <span>Consult an Advisor</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#athlete-courses"
              className="px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-xs transition-colors shadow-xs"
            >
              Browse Courses
            </a>
          </div>
        </div>
      </div>

      <div className="space-y-12 sm:space-y-16 py-10 sm:py-12 pb-16 sm:pb-20 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12">

      {/* Courses List */}
      <div id="athlete-courses" className="space-y-6 pt-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            Athlete Education Courses
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Live courses published by Sportech Athlete Academy administrators.
          </p>
        </div>

        {athleteCourses.length === 0 ? (
          <div className="p-10 text-center rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <GraduationCap className="w-10 h-10 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-800">No Athlete Courses Published Yet</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              This space is ready for real athlete education courses added by the Admin.
            </p>
            <button
              onClick={openEnquiryModal}
              className="mt-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer"
            >
              Register Interest
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {athleteCourses.map((course) => (
              <AcademyCourseCard
                key={course.id}
                course={course}
                ugxPerUsd={rateData.ugxPerUsd}
                onOpen={setSelectedCourse}
              />
          ))}
        </div>
        )}
      </div>
      </div>
    </div>
  );
};
