import React, { useState, useEffect } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Trophy,
  ShieldCheck,
  Code2,
  GraduationCap,
  Zap,
  Scale,
} from 'lucide-react';
import { BillboardSlideContent, ServiceId } from '../../types';

export type AdvertisementSlide = BillboardSlideContent;

interface CourseAdvertisementBillboardProps {
  slides?: BillboardSlideContent[];
  onSelectCourse?: (courseId: string, serviceId: ServiceId) => void;
  onExploreService?: (serviceId: ServiceId) => void;
  openAuthModal?: (mode?: 'signin' | 'signup', service?: ServiceId) => void;
  className?: string;
}

export const CourseAdvertisementBillboard: React.FC<CourseAdvertisementBillboardProps> = ({
  slides: propSlides,
  onExploreService,
  openAuthModal,
  className = '',
}) => {
  const slides = propSlides && propSlides.length > 0 ? propSlides : [];

  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (slides.length > 0 && currentIndex >= slides.length) {
      setCurrentIndex(0);
    }
  }, [currentIndex, slides.length]);

  // Auto-slide every 5.5 seconds continuously
  useEffect(() => {
    if (slides.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => clearInterval(interval);
  }, [slides.length]);

  if (slides.length === 0) {
    return null;
  }

  const handlePrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  };

  const safeIndex = currentIndex < slides.length ? currentIndex : 0;
  const currentSlide = slides[safeIndex];
  if (!currentSlide) return null;

  const handleAction = () => {
    if (onExploreService) {
      onExploreService(currentSlide.targetService);
    } else if (openAuthModal) {
      openAuthModal('signin', currentSlide.targetService);
    }
  };

  const renderBadgeIcon = (icon: BillboardSlideContent['certificationBadge']['icon']) => {
    if (icon === 'trophy') {
      return <Trophy className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />;
    }
    if (icon === 'shield') {
      return <ShieldCheck className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />;
    }
    if (icon === 'code') {
      return <Code2 className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />;
    }
    if (icon === 'scale') {
      return <Scale className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />;
    }
    return <GraduationCap className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />;
  };

  return (
    <section className={`w-full text-slate-900 ${className}`}>
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch gap-6 lg:gap-10">
        {/* Left Editorial Column (Clean Light Background Canvas — matches Sportech Talks) */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-6 py-2 min-w-0">
          <div className="space-y-4">
            {/* Editorial Kicker */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-blue-700">
              {renderBadgeIcon(currentSlide.certificationBadge.icon)}
              <span>{currentSlide.dropTag}</span>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span>{currentSlide.badgeLabel}</span>
            </div>

            {/* Bold Two-Line Editorial Headline */}
            <h2 className="text-[clamp(1.35rem,2.7vw,2.35rem)] font-extrabold tracking-[0.02em] leading-[1.16] text-slate-950 wrap-break-word">
              <span className="block">{currentSlide.titleLine1}</span>
              <span className="block text-slate-800">{currentSlide.titleLine2}</span>
            </h2>

            {/* Cohort / Offer Subtitle Line */}
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              <span className="font-semibold text-slate-800">
                {currentSlide.kicker.split('|')[0]?.trim()}
              </span>
              {currentSlide.kicker.includes('|') && (
                <>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="font-bold text-[#245BFF] uppercase text-xs sm:text-sm tracking-wide">
                    {currentSlide.kicker.split('|')[1]?.trim()}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="space-y-5">
            {/* Action Buttons Row */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleAction}
                className="max-w-full px-5 py-3 rounded-xl bg-slate-950 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold flex items-center gap-2.5 shadow-sm transition-colors cursor-pointer"
              >
                <span className="text-left">{currentSlide.pillButtonText}</span>
                <span className="text-slate-400">|</span>
                <span className="text-sky-300 font-black whitespace-nowrap shrink-0">
                  {currentSlide.pillButtonPrice}
                </span>
              </button>

              <button
                type="button"
                onClick={handleAction}
                className="px-4 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-stone-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <span>{currentSlide.exploreLinkText}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* Editorial Footer Strip: T&Cs + Quick Slide Selector Dots */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-stone-200 text-xs text-slate-500">
              <div className="flex items-center gap-2 font-medium min-w-0">
                <Zap className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                <span className="min-w-0 wrap-break-word">{currentSlide.dispatchFooter}</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="shrink-0">{currentSlide.termsText || 'T&Cs apply'}</span>
              </div>

              {slides.length > 1 && (
                <div className="flex items-center gap-1.5 shrink-0">
                  {slides.map((slide, idx) => (
                    <button
                      key={slide.id || idx}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      aria-label={`Go to slide ${idx + 1}: ${slide.titleLine1}`}
                      className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                        idx === safeIndex
                          ? 'w-7 bg-[#245BFF]'
                          : 'w-2 bg-stone-300 hover:bg-blue-300'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Framed White Card with Vivid Blue & White Gradient Border */}
        <div
          onClick={handleAction}
          className="lg:col-span-6 h-full p-[3px] rounded-[26px] bg-linear-to-br from-[#245BFF] via-white to-[#00A3FF] shadow-[0_20px_48px_-18px_rgba(36,91,255,0.38)] group cursor-pointer select-none"
        >
          <div className="relative h-full min-h-[340px] sm:min-h-[400px] lg:min-h-[430px] w-full rounded-[23px] overflow-hidden bg-white flex flex-col">
            {/* Image Stage */}
            <div className="relative flex-1 min-h-[220px] w-full bg-white overflow-hidden">
              {slides.map((slide, idx) => {
                const isActive = idx === safeIndex;
                return (
                  <div
                    key={slide.id || idx}
                    aria-hidden={!isActive}
                    className={`absolute inset-0 bg-white transition-all duration-500 ease-out ${
                      isActive
                        ? 'opacity-100 translate-x-0 scale-100 z-[2]'
                        : 'opacity-0 translate-x-4 scale-[0.985] pointer-events-none z-0'
                    }`}
                  >
                    {slide.imageSrc ? (
                      <img
                        src={slide.imageSrc}
                        alt={`${slide.titleLine1} ${slide.titleLine2}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full bg-linear-to-br from-slate-900 via-[#172554] to-[#245BFF]" />
                    )}
                  </div>
                );
              })}

              {/* Top Controls Bar on White */}
              <div className="absolute top-3 left-3.5 right-3.5 z-[4] flex items-center justify-between gap-2 text-xs">
                <span className="px-3 py-1 rounded-lg bg-white/95 text-slate-900 font-bold uppercase tracking-wider inline-flex items-center gap-1.5 backdrop-blur-xs border border-blue-200/80 shadow-xs max-w-[65%] min-w-0 wrap-break-word">
                  {renderBadgeIcon(currentSlide.certificationBadge.icon)}
                  <span className="min-w-0 wrap-break-word">{currentSlide.certificationBadge.title}</span>
                </span>

                {slides.length > 1 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center gap-1 bg-white/95 border border-blue-200/80 rounded-xl px-1.5 py-1 backdrop-blur-xs shadow-xs shrink-0"
                  >
                    <button
                      type="button"
                      onClick={handlePrev}
                      aria-label="Previous slide"
                      className="p-1 rounded-lg hover:bg-blue-50 text-slate-800 hover:text-[#245BFF] cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[11px] font-bold text-slate-800 px-1 tabular-nums">
                      {String(safeIndex + 1).padStart(2, '0')}/
                      {String(slides.length).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={handleNext}
                      aria-label="Next slide"
                      className="p-1 rounded-lg hover:bg-blue-50 text-slate-800 hover:text-[#245BFF] cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Clean White Footer Bar */}
            <div className="shrink-0 bg-white border-t border-blue-100 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#245BFF] min-w-0 wrap-break-word">
                  {currentSlide.certificationBadge.subtitle}
                </div>
                <h2 className="text-base sm:text-lg font-extrabold leading-snug wrap-break-word text-slate-950">
                  {currentSlide.titleLine1} · {currentSlide.badgeLabel}
                </h2>
                <ReadMore lines={1} className="text-xs text-slate-600">
                  {currentSlide.dispatchFooter}
                </ReadMore>
              </div>

              <span className="w-9 h-9 rounded-full bg-[#245BFF] group-hover:bg-[#1A46D6] text-white flex items-center justify-center shrink-0 shadow-sm group-hover:translate-x-0.5 transition-all">
                <ArrowRight className="w-4 h-4" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

