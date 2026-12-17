import React, { useState, useEffect } from 'react';
import {
  Code2,
  GraduationCap,
  Trophy,
  CheckCircle2,
  Award,
  Globe,
  Sparkles,
  ArrowRight,
  Target,
  ShieldCheck,
  Scale,
  Compass,
} from 'lucide-react';
import { AboutUsPageContent, ServiceId } from '../types';
import {
  BrandingConfig,
  getCustomBranding,
  getLogoTransformStyle,
  subscribeToBrandingChanges,
} from '../utils/branding';
import { educationService } from '../services/educationService';
import {
  getCachedSiteContent,
  resolveInnovationsImage,
  subscribeToSiteContentChanges,
} from '../utils/siteContent';
import { PageHeroBanner } from '../components/common/PageHeroBanner';
import { SportechLogo } from '../components/SportechLogo';

interface AboutUsPageProps {
  setCurrentView: (view: string) => void;
  openEnquiryModal: () => void;
  openAuthModal: (mode?: 'signin' | 'signup', service?: ServiceId) => void;
}

export const AboutUsPage: React.FC<AboutUsPageProps> = ({
  setCurrentView,
  openEnquiryModal,
  openAuthModal,
}) => {
  const [branding, setBranding] = useState<BrandingConfig>(() => getCustomBranding());
  const [content, setContent] = useState<AboutUsPageContent>(() => getCachedSiteContent().about);

  useEffect(() => {
    let active = true;
    educationService
      .getSitePageContent('about')
      .then((res) => {
        if (active) setContent(res);
      })
      .catch(() => {});

    const unsubBrand = subscribeToBrandingChanges((cfg) => {
      if (active) setBranding(cfg);
    });
    const unsubFirestore = educationService.subscribeAllSitePagesContent((all) => {
      if (active) setContent(all.about);
    });
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (active) setContent(all.about);
    });

    return () => {
      active = false;
      unsubBrand();
      unsubFirestore();
      unsubLocal();
    };
  }, []);

  const renderPillarIcon = (icon: string) => {
    if (icon === 'globe') {
      return (
        <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200 flex items-center justify-center">
          <Globe className="w-6 h-6" />
        </div>
      );
    }
    if (icon === 'shield') {
      return (
        <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 flex items-center justify-center">
          <ShieldCheck className="w-6 h-6" />
        </div>
      );
    }
    if (icon === 'award') {
      return (
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center">
          <Award className="w-6 h-6" />
        </div>
      );
    }
    if (icon === 'compass') {
      return (
        <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 border border-sky-200 flex items-center justify-center">
          <Compass className="w-6 h-6" />
        </div>
      );
    }
    return (
      <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center">
        <Target className="w-6 h-6" />
      </div>
    );
  };

  const getAcademyCardTheme = (serviceId: ServiceId) => {
    if (serviceId === 'athlete-education') {
      return {
        borderHover: 'hover:border-indigo-400',
        iconBg: 'bg-indigo-600 text-white',
        checkColor: 'text-indigo-600',
        priceColor: 'text-indigo-700',
        buttonColor: 'text-indigo-600 hover:text-indigo-800',
        fallbackLogo: '/assets/sportech_athlete_logo.svg',
        icon: <GraduationCap className="w-6 h-6" />,
      };
    }
    if (serviceId === 'coach-education') {
      return {
        borderHover: 'hover:border-teal-400',
        iconBg: 'bg-teal-700 text-white',
        checkColor: 'text-teal-600',
        priceColor: 'text-teal-800',
        buttonColor: 'text-teal-700 hover:text-teal-900',
        fallbackLogo: '/assets/aistudio/Sportech_Coach_Education_No_BG_99fe7aea.png',
        icon: <Trophy className="w-6 h-6" />,
      };
    }
    if (serviceId === 'referees-academy') {
      return {
        borderHover: 'hover:border-amber-400',
        iconBg: 'bg-amber-600 text-white',
        checkColor: 'text-amber-600',
        priceColor: 'text-amber-800',
        buttonColor: 'text-amber-700 hover:text-amber-900',
        fallbackLogo: '/assets/aistudio/logo_format_faf5db88.png',
        icon: <Scale className="w-6 h-6" />,
      };
    }
    return {
      borderHover: 'hover:border-blue-400',
      iconBg: 'bg-blue-600 text-white',
      checkColor: 'text-blue-600',
      priceColor: 'text-blue-700',
      buttonColor: 'text-blue-600 hover:text-blue-800',
      fallbackLogo: '/assets/aistudio/Code_Academy_No_BG_a3a491cc.png',
      icon: <Code2 className="w-6 h-6" />,
    };
  };

  const getStatTextColor = (accent: string) => {
    if (accent === 'emerald') return 'text-emerald-600';
    if (accent === 'amber') return 'text-amber-600';
    if (accent === 'sky') return 'text-sky-600';
    return 'text-[#245BFF]';
  };

  return (
    <div className="min-h-screen bg-[#faf8f5] text-slate-900 pb-20">
      {/* Opening Single-Image Centered Hero Banner (Zero Buttons on Image) */}
      <PageHeroBanner
        variant="section"
        imageUrl={resolveInnovationsImage(content.heroImageUrl, 'company')}
        imageAlt={content.heroTitle || 'About Sportech'}
        serviceLogo={<SportechLogo format="icon-only" size="md" activeService={null} />}
        eyebrow={content.heroBadge}
        title={content.heroTitle || 'About Sportech'}
        subtitle={content.heroSubtitle}
      />

      {/* Action Buttons Strip Below Hero */}
      {(content.heroPrimaryButtonText || content.heroSecondaryButtonText) && (
        <section className="bg-white border-b border-stone-200 py-5 px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-center gap-3">
            {content.heroPrimaryButtonText && (
              <button
                type="button"
                onClick={() => setCurrentView('courses')}
                className="px-6 py-2.5 rounded-xl bg-slate-950 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm transition-colors shadow-sm flex items-center gap-2 cursor-pointer"
              >
                <span>{content.heroPrimaryButtonText}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            {content.heroSecondaryButtonText && (
              <button
                type="button"
                onClick={openEnquiryModal}
                className="px-6 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-stone-300 text-slate-800 font-semibold text-xs sm:text-sm transition-colors flex items-center gap-2 cursor-pointer"
              >
                <span>{content.heroSecondaryButtonText}</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Mission & Vision Pillars */}
      {content.pillars.length > 0 && (
        <section className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-10 sm:pt-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {content.pillars.map((pillar) => (
              <div key={pillar.id} className="p-5 sm:p-8 rounded-2xl bg-white border border-slate-200 shadow-md space-y-3">
                {renderPillarIcon(pillar.icon)}
                <h2 className="text-lg font-bold text-slate-900 font-['Azonix']">{pillar.title}</h2>
                <p className="text-xs text-slate-600 leading-relaxed">{pillar.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Educational Offerings In Depth */}
      {(content.academyCards.length > 0 || content.academiesTitle) && (
      <section className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 py-12 sm:py-16 space-y-10 sm:space-y-12">
        {(content.academiesKicker || content.academiesTitle || content.academiesSubtitle) && (
          <div className="text-center space-y-3 max-w-2xl mx-auto">
            {content.academiesKicker && (
              <div className="text-xs font-bold uppercase tracking-wider text-blue-600 font-['Space_Grotesk']">
                {content.academiesKicker}
              </div>
            )}
            {content.academiesTitle && (
              <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-['Azonix']">
                {content.academiesTitle}
              </h2>
            )}
            {content.academiesSubtitle && (
              <p className="text-xs sm:text-sm text-slate-600">
                {content.academiesSubtitle}
              </p>
            )}
          </div>
        )}

        {content.academyCards.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {content.academyCards.map((card) => {
            const theme = getAcademyCardTheme(card.serviceId);
            return (
              <div
                key={card.id}
                className={`relative overflow-hidden p-6 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between ${theme.borderHover} transition-all shadow-xs group`}
              >
                {/* Dynamic Brand Logo Background (Updated via Admin Panel) */}
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center opacity-[0.07] group-hover:opacity-[0.12] transition-opacity p-6 overflow-hidden">
                  <img
                    src={branding[card.serviceId]?.logoUrl || theme.fallbackLogo}
                    alt=""
                    style={getLogoTransformStyle(
                      branding[card.serviceId]?.logoScale,
                      branding[card.serviceId]?.offsetX,
                      branding[card.serviceId]?.offsetY
                    )}
                    className="block w-full h-full object-contain object-center filter grayscale select-none"
                  />
                </div>

                <div className="relative z-10 space-y-4">
                  <div className={`w-12 h-12 rounded-xl ${theme.iconBg} flex items-center justify-center shadow-xs`}>
                    {theme.icon}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 font-['Azonix']">
                    {card.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {card.description}
                  </p>
                  <ul className="space-y-2 text-xs text-slate-700">
                    {card.bullets.map((b, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <CheckCircle2 className={`w-4 h-4 ${theme.checkColor} shrink-0 mt-0.5`} />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="relative z-10 pt-4 border-t border-slate-200 mt-6 flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-xs font-extrabold ${theme.priceColor} font-['Space_Grotesk']`}>
                    {card.priceLabel}
                  </span>
                  <button
                    onClick={() => setCurrentView(card.targetView || 'courses')}
                    className={`text-xs font-bold ${theme.buttonColor} flex items-center gap-1 cursor-pointer`}
                  >
                    <span>{card.buttonText}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </section>
      )}

      {/* Key Numbers / Institutional Trust */}
      {content.stats.length > 0 && (
        <section className="max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 py-4">
          <div className="p-[3px] rounded-[26px] bg-linear-to-br from-[#245BFF] via-white to-[#00A3FF] shadow-[0_20px_48px_-18px_rgba(36,91,255,0.28)]">
            <div className="rounded-[23px] bg-white px-6 py-10 sm:py-12">
              <div className="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-8 text-center">
                {content.stats.map((stat) => (
                  <div key={stat.id} className="space-y-1">
                    <div className={`text-3xl sm:text-4xl font-extrabold ${getStatTextColor(stat.accentColor)} font-['Space_Grotesk'] tabular-nums`}>
                      {stat.value}
                    </div>
                    <div className="text-xs text-slate-600 uppercase tracking-wider font-semibold">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Neutral Empty State when Admin has not populated About CMS */}
      {content.pillars.length === 0 && content.academyCards.length === 0 && content.stats.length === 0 && !content.ctaTitle && (
        <section className="max-w-3xl mx-auto px-4 py-14 text-center">
          <div className="p-8 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2">
            <p className="text-sm font-bold text-slate-800">About Page Content Ready</p>
            <p className="text-xs text-slate-500">
              Admins can publish pillars, academy summaries, stats, and call-to-action sections from the Site Pages Editor.
            </p>
          </div>
        </section>
      )}

      {/* Call to Action */}
      {(content.ctaTitle || content.ctaDescription || content.ctaPrimaryButtonText || content.ctaSecondaryButtonText) && (
        <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center space-y-6">
          {content.ctaTitle && (
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-['Azonix']">
              {content.ctaTitle}
            </h3>
          )}
          {content.ctaDescription && (
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
              {content.ctaDescription}
            </p>
          )}
          {(content.ctaPrimaryButtonText || content.ctaSecondaryButtonText) && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              {content.ctaPrimaryButtonText && (
                <button
                  onClick={() => openAuthModal('signup')}
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-wider shadow-md transition-colors cursor-pointer"
                >
                  {content.ctaPrimaryButtonText}
                </button>
              )}
              {content.ctaSecondaryButtonText && (
                <button
                  onClick={() => setCurrentView('contact')}
                  className="px-6 py-2.5 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs uppercase tracking-wider shadow-xs transition-colors cursor-pointer"
                >
                  {content.ctaSecondaryButtonText}
                </button>
              )}
            </div>
          )}
        </section>
      )}

    </div>
  );
};
