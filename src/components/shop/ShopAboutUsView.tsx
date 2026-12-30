import { useShopSports } from '../../hooks/useShopSports';
import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Target,
  Eye,
  ShieldCheck,
  MapPin,
  CheckCircle2,
  Users,
  Award,
  Edit3,
  ArrowRight,
  Clock,
} from 'lucide-react';
import {
  shopSiteContentService,
  AboutUsContent,
  DEFAULT_ABOUT_CONTENT,
} from '../../services/shop/shopSiteContent';
import { useAuth } from '../../context/AuthContext';
import { ShopSportIcon } from './ShopSportIcon';
import { SportechShopLogo } from '../SportechShopLogo';

interface ShopAboutUsViewProps {
  onNavigateToCatalog: () => void;
  onNavigateToContact: () => void;
  onOpenAdmin?: () => void;
}

export const ShopAboutUsView: React.FC<ShopAboutUsViewProps> = ({
  onNavigateToCatalog,
  onNavigateToContact,
  onOpenAdmin,
}) => {
  const ourShopSports = useShopSports();
  const { user, isAdmin } = useAuth();
  const [content, setContent] = useState<AboutUsContent>(
    () => shopSiteContentService.getSiteContent().about || DEFAULT_ABOUT_CONTENT
  );

  useEffect(() => {
    const handleUpdate = () => {
      setContent(shopSiteContentService.getSiteContent().about || DEFAULT_ABOUT_CONTENT);
    };
    window.addEventListener('sportech_shop_site_content_updated', handleUpdate);
    shopSiteContentService
      .syncFromFirestore()
      .then((c) => {
        if (c && c.about) setContent(c.about);
      })
      .catch(() => {});
    return () => window.removeEventListener('sportech_shop_site_content_updated', handleUpdate);
  }, []);

  const previewSports = ourShopSports.slice(0, 6);

  const heroTitle = content?.heroTitle || DEFAULT_ABOUT_CONTENT.heroTitle;
  const heroSubtitle = (content?.heroSubtitle || '').trim();
  const story = (content?.story || '').trim();
  const mission = (content?.mission || '').trim();
  const vision = (content?.vision || '').trim();
  const facilityLocation = (content?.facilityLocation || '').trim();
  const facilityDescription = (content?.facilityDescription || '').trim();
  const stats = content?.stats || DEFAULT_ABOUT_CONTENT.stats;
  const pillars = Array.isArray(content?.pillars)
    ? content.pillars.filter((p) => p.title?.trim() || p.description?.trim())
    : [];

  const statItems = [
    {
      value: (stats.disciplines || '').trim(),
      label: 'Sports Covered',
      icon: <Trophy className="w-4 h-4" />,
      barClass: 'bg-[#245BFF]',
      iconBg: 'bg-[#EEF3FF] text-[#245BFF]',
      valueClass: 'text-[#245BFF]',
    },
    {
      value: (stats.athletesEquipped || '').trim(),
      label: 'Athletes & Clubs',
      icon: <Users className="w-4 h-4" />,
      barClass: 'bg-slate-800',
      iconBg: 'bg-slate-100 text-slate-800',
      valueClass: 'text-slate-900',
    },
    {
      value: (stats.fulfillmentRate || '').trim(),
      label: 'Dispatch Speed',
      icon: <Clock className="w-4 h-4" />,
      barClass: 'bg-emerald-500',
      iconBg: 'bg-emerald-50 text-emerald-600',
      valueClass: 'text-emerald-600',
    },
    {
      value: (stats.genuineGuarantee || '').trim(),
      label: 'Authenticity',
      icon: <ShieldCheck className="w-4 h-4" />,
      barClass: 'bg-amber-500',
      iconBg: 'bg-amber-50 text-amber-600',
      valueClass: 'text-slate-900',
    },
  ].filter((item) => Boolean(item.value));

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-12">
      {/* Top Hero Banner */}
      <div className="bg-white rounded-2xl p-6 sm:p-10 lg:p-12 relative overflow-hidden shadow-xs border border-stone-200 text-slate-900">
        <div className="absolute -top-24 -right-24 w-80 h-80 bg-gradient-to-br from-[#245BFF]/10 to-sky-300/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-gradient-to-tr from-amber-200/15 to-blue-200/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5 text-left">
            <div className="flex flex-wrap items-center gap-4">
              <SportechShopLogo variant="light" size="sm" showBorder={false} />
              <span className="text-xs font-bold uppercase tracking-wider text-[#245BFF]">
                About Sportech Shop
              </span>

              {user && isAdmin && onOpenAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold flex items-center gap-1 hover:bg-amber-100 transition-all cursor-pointer"
                  title="Edit this text in Admin Console"
                >
                  <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                  <span>Edit in Admin</span>
                </button>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-black tracking-tight leading-tight text-slate-900">
              {heroTitle}
            </h1>

            {heroSubtitle && (
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed font-normal max-w-xl">
                {heroSubtitle}
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onNavigateToCatalog}
                className="btn-primary px-6 py-3 rounded-xl text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer"
              >
                <span>Browse Catalog</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onNavigateToContact}
                className="btn-secondary px-6 py-3 rounded-xl text-xs uppercase tracking-wider cursor-pointer"
              >
                Contact Us
              </button>
            </div>

            {facilityLocation && (
              <div className="pt-4 border-t border-stone-100 flex flex-wrap items-center gap-4 text-xs text-slate-500 font-medium">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#245BFF]" />
                  <span>{facilityLocation}</span>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="bg-[#FAF8F5] border border-stone-200 rounded-2xl p-5 shadow-2xs relative overflow-hidden group">
              <div className="absolute top-0 inset-x-0 h-1 bg-[#245BFF]" />

              <div className="flex items-center justify-between pb-3.5 border-b border-stone-200">
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#245BFF]" />
                  <span>Sport Disciplines</span>
                </span>
              </div>

              <div className="space-y-3 pt-4 text-left">
                <div className="grid grid-cols-6 gap-2">
                  {previewSports.map((sport) => (
                    <button
                      type="button"
                      key={sport.id}
                      onClick={onNavigateToCatalog}
                      title={`Explore ${sport.name}`}
                      className="p-2 rounded-lg bg-white hover:bg-[#245BFF] hover:text-white border border-stone-200 hover:border-[#245BFF] transition-all flex items-center justify-center cursor-pointer"
                    >
                      <ShopSportIcon sportId={sport.id} size="sm" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-stone-200 flex items-center justify-between text-xs">
                <span className="text-slate-600 text-[11px] font-medium">
                  {facilityLocation || 'Storefront Information'}
                </span>
                <button
                  type="button"
                  onClick={onNavigateToContact}
                  className="text-[#245BFF] hover:text-[#1A46D6] font-bold text-[11px] uppercase tracking-wider flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <span>Contact</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Row */}
      {statItems.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {statItems.map((item) => (
            <div
              key={item.label}
              className="bg-white p-5 rounded-2xl border border-stone-200 transition-all relative overflow-hidden text-left"
            >
              <div className={`absolute top-0 inset-x-0 h-1 ${item.barClass}`} />
              <div className="flex items-center justify-between">
                <div className={`text-lg sm:text-xl md:text-2xl font-black tracking-tight tabular-nums ${item.valueClass}`}>
                  {item.value}
                </div>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${item.iconBg}`}>
                  {item.icon}
                </div>
              </div>
              <div className="text-xs text-slate-500 font-bold uppercase tracking-wider mt-2">
                {item.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Story, Mission & Vision */}
      {story || mission || vision ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-10 shadow-2xs space-y-6 text-left">
          <div className="text-xs font-bold uppercase tracking-wider text-[#245BFF]">
            Our Story &amp; Direction
          </div>

          {story && (
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{story}</p>
          )}

          {(mission || vision) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              {mission && (
                <div className="p-6 rounded-2xl bg-[#FAF8F5] border border-stone-200 space-y-3 relative overflow-hidden text-left">
                  <div className="absolute top-0 inset-x-0 h-1 bg-[#245BFF]" />
                  <div className="w-11 h-11 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center font-bold">
                    <Target className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Our Mission</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{mission}</p>
                </div>
              )}

              {vision && (
                <div className="p-6 rounded-2xl bg-[#FAF8F5] border border-stone-200 space-y-3 relative overflow-hidden text-left">
                  <div className="absolute top-0 inset-x-0 h-1 bg-slate-800" />
                  <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-800 flex items-center justify-center font-bold">
                    <Eye className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">Our Vision</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{vision}</p>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center space-y-2">
          <p className="text-sm font-bold text-slate-900">More about our Shop is coming soon</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Sportech Shop is part of Sportech Innovations, in Kampala, Uganda. You can already write to us with any question.
          </p>
        </div>
      )}

      {/* Core Operational Pillars */}
      {pillars.length > 0 && (
        <div className="space-y-6 text-left">
          <h2 className="text-xl font-black text-slate-900 tracking-tight">Service Standards</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pillars.map((pillar, idx) => (
              <div
                key={idx}
                className="bg-white p-6 rounded-2xl border border-stone-200 hover:border-[#245BFF]/50 transition-all space-y-2 text-left"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#245BFF] shrink-0" />
                  <h3 className="text-sm font-bold text-slate-900">{pillar.title}</h3>
                </div>
                {pillar.description && (
                  <p className="text-xs text-slate-600 leading-relaxed pl-6">{pillar.description}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Facilities & Showroom */}
      {(facilityLocation || facilityDescription) && (
        <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-left shadow-2xs relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-1 bg-[#245BFF]" />
          <div className="relative z-10 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#245BFF]">
              <MapPin className="w-4 h-4 text-[#245BFF]" />
              <span>Store Location</span>
            </div>
            {facilityLocation && <h3 className="text-lg font-black text-slate-900">{facilityLocation}</h3>}
            {facilityDescription && (
              <p className="text-xs text-slate-600 max-w-xl">{facilityDescription}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onNavigateToContact}
            className="btn-primary relative z-10 px-5 py-3 rounded-xl text-xs uppercase tracking-wider shrink-0 flex items-center gap-2 cursor-pointer"
          >
            <span>Contact Showroom</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
