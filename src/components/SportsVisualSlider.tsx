import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
  ArrowRight,
  Sparkles,
  Trophy,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
} from 'lucide-react';
import { SportIcon } from './SportIcon';
import { educationService } from '../services/educationService';
import { Sport } from '../types';

interface SportsVisualSliderProps {
  sports?: Sport[];
  onSelectSport?: (sportId: string) => void;
  onLaunchCoachEducation: () => void;
}

export const SportsVisualSlider: React.FC<SportsVisualSliderProps> = ({
  sports: propSports,
  onSelectSport,
  onLaunchCoachEducation,
}) => {
  const [loadedSports, setLoadedSports] = useState<Sport[]>(propSports || []);
  const sports = propSports ?? loadedSports;
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const filmstripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (propSports) return;
    let active = true;
    educationService
      .getSports()
      .then((list) => {
        if (active) setLoadedSports(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [propSports]);

  const SLIDE_DURATION = 5000; // 5 seconds per sport slide

  // Auto-slide effect
  useEffect(() => {
    if (!isPlaying || sports.length <= 1) return;

    const timer = setInterval(() => {
      setActiveIndex((current) => (current + 1) % sports.length);
    }, SLIDE_DURATION);

    return () => clearInterval(timer);
  }, [isPlaying, sports.length]);

  // Keep filmstrip in view as active sport changes
  useEffect(() => {
    if (filmstripRef.current) {
      const activeCard = filmstripRef.current.children[activeIndex] as HTMLElement;
      if (activeCard) {
        activeCard.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center',
        });
      }
    }
  }, [activeIndex]);

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + sports.length) % sports.length);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % sports.length);
  };

  const handleSelectSport = (index: number) => {
    setActiveIndex(index);
    if (onSelectSport) {
      onSelectSport(sports[index].id);
    }
  };

  const activeSport = sports[activeIndex] || sports[0];

  if (sports.length === 0 || !activeSport) {
    return (
      <div className="rounded-3xl bg-[#faf8f5] border border-stone-200 p-8 sm:p-12 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#245BFF] border border-blue-200 flex items-center justify-center mx-auto">
          <Trophy className="w-6 h-6" />
        </div>
        <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 font-['Azonix']">
          Coaching Sports Disciplines
        </h3>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
          No sports disciplines configured yet. Disciplines added from the Admin Panel will appear here.
        </p>
        <button
          type="button"
          onClick={onLaunchCoachEducation}
          className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-blue-700 text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer transition-colors"
        >
          <span>Open Coaches Academy</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full space-y-8">
      {/* Top Split Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-stone-200 pb-5">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700 font-['Space_Grotesk'] mb-1.5">
            <Trophy className="w-3.5 h-3.5 text-[#245BFF]" />
            <span>Sports Pathways · {sports.length} {sports.length === 1 ? 'Discipline' : 'Disciplines'}</span>
          </div>
          <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-950 font-['Azonix'] tracking-tight">
            Sports Coaching Disciplines
          </h3>
        </div>

        {/* Counter and Playback Controls */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="px-3 py-2 rounded-xl bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border border-stone-200 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            title={isPlaying ? 'Pause slideshow' : 'Play slideshow'}
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 text-slate-700" />
                <span className="hidden md:inline">Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-[#245BFF] fill-[#245BFF]" />
                <span className="hidden md:inline">Play</span>
              </>
            )}
          </button>

          <div className="px-3 py-1.5 rounded-xl bg-[#faf8f5] border border-stone-200 text-slate-800 text-xs font-mono font-bold tabular-nums">
            {String(activeIndex + 1).padStart(2, '0')} / {String(sports.length).padStart(2, '0')}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrev}
              className="p-2 rounded-xl bg-[#faf8f5] hover:bg-blue-50 border border-stone-200 text-slate-700 hover:text-[#245BFF] transition-colors cursor-pointer"
              aria-label="Previous sport"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="p-2 rounded-xl bg-[#faf8f5] hover:bg-blue-50 border border-stone-200 text-slate-700 hover:text-[#245BFF] transition-colors cursor-pointer"
              aria-label="Next sport"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Showcase (Matches Sportech Talks clean light aesthetic + vivid blue/white gradient card border) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-6 lg:gap-10">
        {/* Left Editorial Column */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-6 py-1 min-w-0">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700 font-['Space_Grotesk']">
              <SportIcon sportId={activeSport.id} size={15} />
              <span>Coaching Track &amp; Methodology</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>Sport {activeIndex + 1} of {sports.length}</span>
            </div>

            <h2 className="text-[clamp(1.85rem,3.8vw,3rem)] font-extrabold text-slate-950 font-['Azonix'] leading-[1.1] tracking-[0.02em]">
              {activeSport.name}
            </h2>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              {activeSport.description}
            </p>

            {/* Clean Light Curriculum & Competencies Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-4 rounded-2xl bg-[#faf8f5] border border-stone-200 space-y-2">
                <div className="text-[11px] font-bold text-blue-700 uppercase tracking-wider flex items-center gap-1.5 font-['Space_Grotesk']">
                  <GraduationCap className="w-3.5 h-3.5 text-[#245BFF]" />
                  <span>Core Curriculum Modules</span>
                </div>
                <ul className="text-xs text-slate-700 space-y-1.5">
                  {activeSport.coachingTopics.slice(0, 3).map((topic, i) => (
                    <li key={i} className="flex items-start gap-1.5 line-clamp-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#245BFF] shrink-0 mt-0.5" />
                      <span>{topic}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-2xl bg-[#faf8f5] border border-stone-200 space-y-2">
                <div className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5 font-['Space_Grotesk']">
                  <Sparkles className="w-3.5 h-3.5 text-[#245BFF]" />
                  <span>Coach Competencies</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {activeSport.keyCompetencies.map((comp, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-white text-slate-800 text-[11px] font-semibold border border-stone-200"
                    >
                      {comp}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {/* Action CTA Row */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (onSelectSport) onSelectSport(activeSport.id);
                  onLaunchCoachEducation();
                }}
                className="px-5 py-3 rounded-xl bg-slate-950 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition-colors flex items-center gap-2 shadow-sm cursor-pointer"
              >
                <span>Explore {activeSport.name} Track</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onLaunchCoachEducation}
                className="px-4 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-stone-300 font-semibold text-xs sm:text-sm flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Trophy className="w-4 h-4 text-[#245BFF] shrink-0" />
                <span>View All Curricula</span>
              </button>
            </div>

            {/* Editorial Divider Footer */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-stone-200 text-xs text-slate-500">
              <div className="flex items-center gap-1.5 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                <span>National &amp; Continental Accreditation</span>
              </div>

              <div className="flex items-center gap-1.5">
                {sports.map((sport, idx) => (
                  <button
                    key={sport.id}
                    type="button"
                    onClick={() => handleSelectSport(idx)}
                    aria-label={`Select ${sport.name}`}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      idx === activeIndex
                        ? 'w-6 bg-[#245BFF]'
                        : 'w-1.5 bg-stone-300 hover:bg-blue-300'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right White Card with Vivid Blue & White Gradient Border */}
        <div
          onClick={() => {
            if (onSelectSport) onSelectSport(activeSport.id);
            onLaunchCoachEducation();
          }}
          className="lg:col-span-6 h-full p-[3px] rounded-[26px] bg-linear-to-br from-[#245BFF] via-white to-[#00A3FF] shadow-[0_20px_48px_-18px_rgba(36,91,255,0.38)] group cursor-pointer select-none"
        >
          <div className="relative h-full min-h-[340px] sm:min-h-[400px] lg:min-h-[430px] w-full rounded-[23px] overflow-hidden bg-white flex flex-col">
            {/* Image Viewport */}
            <div className="relative flex-1 min-h-[230px] w-full bg-white overflow-hidden">
              {sports.map((sport, idx) => (
                <div
                  key={sport.id}
                  aria-hidden={idx !== activeIndex}
                  className={`absolute inset-0 bg-white transition-all duration-500 ease-out ${
                    idx === activeIndex
                      ? 'opacity-100 scale-100 z-[2]'
                      : 'opacity-0 scale-[1.03] pointer-events-none z-0'
                  }`}
                >
                  {sport.image ? (
                    <img
                      src={sport.image}
                      alt={sport.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-100 flex items-center justify-center text-slate-400">
                      <SportIcon sportId={sport.id} size={40} />
                    </div>
                  )}
                </div>
              ))}

              {/* Top Controls Bar on White */}
              <div className="absolute top-3 left-3.5 right-3.5 z-[4] flex items-center justify-between gap-2 text-xs">
                <span className="px-3 py-1 rounded-lg bg-white/95 text-slate-900 font-bold uppercase tracking-wider inline-flex items-center gap-1.5 backdrop-blur-xs border border-blue-200/80 shadow-xs max-w-[65%] truncate">
                  <SportIcon sportId={activeSport.id} size={14} />
                  <span className="truncate">
                    Sport {activeIndex + 1} of {sports.length}
                  </span>
                </span>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center gap-1 bg-white/95 border border-blue-200/80 rounded-xl px-1.5 py-1 backdrop-blur-xs shadow-xs shrink-0"
                >
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous sport slide"
                    className="p-1 rounded-lg hover:bg-blue-50 text-slate-800 hover:text-[#245BFF] cursor-pointer transition-colors"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-bold text-slate-800 px-1 tabular-nums">
                    {String(activeIndex + 1).padStart(2, '0')}/
                    {String(sports.length).padStart(2, '0')}
                  </span>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next sport slide"
                    className="p-1 rounded-lg hover:bg-blue-50 text-slate-800 hover:text-[#245BFF] cursor-pointer transition-colors"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Clean White Footer Bar */}
            <div className="shrink-0 bg-white border-t border-blue-100 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#245BFF] truncate">
                  Coaching Track &amp; Methodology
                </div>
                <h3 className="text-base sm:text-lg font-extrabold font-['Azonix'] leading-snug line-clamp-1 text-slate-950">
                  {activeSport.name}
                </h3>
                <p className="text-xs text-slate-600 line-clamp-1">
                  {activeSport.keyCompetencies.slice(0, 3).join(' · ')}
                </p>
              </div>

              <span className="w-9 h-9 rounded-full bg-[#245BFF] group-hover:bg-[#1A46D6] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:translate-x-0.5 transition-all">
                <ArrowRight className="w-4 h-4" />
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Horizontal Sliding Filmstrip */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-600 font-medium px-1">
          <span>Select a sport below:</span>
          <span className="text-[11px] text-[#245BFF] font-semibold hidden sm:inline">
            {sports.length} Disciplines
          </span>
        </div>

        <div
          ref={filmstripRef}
          className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none snap-x scroll-smooth"
        >
          {sports.map((sport, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={sport.id}
                type="button"
                onClick={() => handleSelectSport(index)}
                className={`group shrink-0 w-36 sm:w-44 text-left rounded-2xl overflow-hidden border transition-all duration-300 cursor-pointer snap-start relative ${
                  isActive
                    ? 'border-[#245BFF] ring-2 ring-[#245BFF]/25 shadow-md scale-[1.02] bg-white'
                    : 'border-slate-200 bg-slate-50 hover:border-blue-300 hover:bg-white'
                }`}
              >
                {/* Thumbnail Image */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                  {sport.image ? (
                    <img
                      src={sport.image}
                      alt={sport.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-200 flex items-center justify-center text-slate-400">
                      <SportIcon sportId={sport.id} size={24} />
                    </div>
                  )}
                  <div className={`absolute inset-0 ${isActive ? 'bg-blue-900/10' : 'bg-black/10 group-hover:bg-transparent'} transition-colors`} />
                  
                  {/* Sport Icon on thumbnail */}
                  <div className="absolute top-2 left-2 w-7 h-7 rounded-lg bg-white/95 text-slate-800 flex items-center justify-center shadow-xs">
                    <SportIcon sportId={sport.id} size={15} />
                  </div>

                  {isActive && (
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#245BFF] text-white uppercase tracking-wider">
                      Active
                    </span>
                  )}
                </div>

                {/* Card Title & Topics */}
                <div className="p-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className={`text-xs font-bold font-['Azonix'] truncate ${
                      isActive ? 'text-blue-900' : 'text-slate-800'
                    }`}>
                      {sport.name}
                    </h4>
                    <span className="text-[10px] font-mono text-slate-500">
                      #{index + 1}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-600 truncate mt-0.5">
                    {sport.keyCompetencies[0] || 'Technical Mastery'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
