import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Edit3,
  Mail,
  MapPin,
  Newspaper,
  Phone,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CompanyCategory,
  CompanyEntry,
  CompanyEntryActionType,
  PartnerLogo,
} from '../../types';
import { educationService } from '../../services/educationService';
import {
  CAREER_TRACK_SECTIONS,
  LEADERSHIP_GROUP_SECTIONS,
  LeadershipGroupType,
  classifyCareerTrack,
  classifyLeadershipGroup,
} from '../../utils/companyDefaults';
import { resolveInnovationsImage } from '../../utils/siteContent';
import { PartnerLogosMarquee } from '../PartnerLogosMarquee';
import { openSafeExternalUrl } from '../../utils/safeHelpers';

interface CompanyPortalViewProps {
  isSuperAdmin?: boolean;
  initialSubTabSlug?: string | null;
  partnerLogos?: PartnerLogo[];
  loadingPartnerLogos?: boolean;
  onSubTabChange?: (slug: string) => void;
  onBackToOverview?: () => void;
  onManageCompany?: () => void;
  onOpenEnquiryModal?: () => void;
  onOpenNewsroom?: () => void;
  onEnterEducation?: () => void;
  onEnterPodcast?: () => void;
  onEnterShop?: () => void;
}

export const CompanyPortalView: React.FC<CompanyPortalViewProps> = ({
  isSuperAdmin = false,
  initialSubTabSlug,
  partnerLogos = [],
  loadingPartnerLogos = false,
  onBackToOverview,
  onManageCompany,
  onOpenEnquiryModal,
  onOpenNewsroom,
  onEnterEducation,
  onEnterPodcast,
  onEnterShop,
}) => {
  const [categories, setCategories] = useState<CompanyCategory[]>([]);
  const [entries, setEntries] = useState<CompanyEntry[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>(initialSubTabSlug || '');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeEntry, setActiveEntry] = useState<CompanyEntry | null>(null);

  useEffect(() => {
    const unsubCats = educationService.subscribeCompanyCategories((list) => {
      setCategories(list);
    });
    const unsubEntries = educationService.subscribeCompanyEntries(false, (list) => {
      setEntries(list);
    });
    return () => {
      unsubCats();
      unsubEntries();
    };
  }, []);

  const activeCategories = useMemo(
    () =>
      [...categories]
        .filter((c) => c.isActive !== false)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [categories]
  );

  // Sync external initialSubTabSlug changes (e.g. clicking sub-items from Explore flyout)
  useEffect(() => {
    if (!initialSubTabSlug) return;
    const matched = activeCategories.find(
      (c) => c.slug === initialSubTabSlug || c.id === initialSubTabSlug
    );
    if (matched) {
      setSelectedSlug(matched.slug);
    }
  }, [initialSubTabSlug, activeCategories]);

  // Fallback to first active category if active one was deactivated/deleted
  useEffect(() => {
    if (activeCategories.length === 0) return;
    const exists = activeCategories.some((c) => c.slug === selectedSlug);
    if (!exists) {
      setSelectedSlug(activeCategories[0].slug);
    }
  }, [activeCategories, selectedSlug]);

  useEffect(() => {
    if (!activeEntry) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveEntry(null);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [activeEntry]);

  const publishedEntries = useMemo(
    () =>
      [...entries]
        .filter((e) => e.publicationStatus !== 'draft')
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [entries]
  );

  const selectedCategory = useMemo(
    () =>
      activeCategories.find((c) => c.slug === selectedSlug) ||
      activeCategories[0] ||
      null,
    [activeCategories, selectedSlug]
  );

  const categoryEntries = useMemo(() => {
    if (!selectedCategory) return [];
    const q = searchTerm.trim().toLowerCase();
    const slugLower = selectedCategory.slug.trim().toLowerCase();
    const nameLower = selectedCategory.name.trim().toLowerCase();

    return publishedEntries.filter((entry) => {
      const belongs =
        entry.categoryId === selectedCategory.id ||
        entry.categorySlug.trim().toLowerCase() === slugLower ||
        entry.categoryName.trim().toLowerCase() === nameLower;
      if (!belongs) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        (entry.subtitle || '').toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.body.toLowerCase().includes(q) ||
        (entry.locationLabel || '').toLowerCase().includes(q)
      );
    });
  }, [publishedEntries, selectedCategory, searchTerm]);

  const handleEntryAction = (entry: CompanyEntry) => {
    const action: CompanyEntryActionType = entry.actionType || 'none';
    if (action === 'external_url' && entry.actionUrl && openSafeExternalUrl(entry.actionUrl)) {
      return;
    }
    if (action === 'open_newsroom') {
      onOpenNewsroom?.();
      return;
    }
    if (action === 'enter_education') {
      onEnterEducation?.();
      return;
    }
    if (action === 'enter_podcast') {
      onEnterPodcast?.();
      return;
    }
    if (action === 'enter_shop') {
      onEnterShop?.();
      return;
    }
    if (action === 'enquiry') {
      onOpenEnquiryModal?.();
      return;
    }
    setActiveEntry(entry);
  };

  const isLeadershipCategory = Boolean(
    selectedCategory &&
      (selectedCategory.slug.includes('leadership') ||
        selectedCategory.slug.includes('team') ||
        selectedCategory.id === 'cmp-cat-leadership-team')
  );
  const isCareersCategory = Boolean(selectedCategory && selectedCategory.slug.includes('career'));
  const isPressCategory = Boolean(selectedCategory && selectedCategory.slug.includes('press'));
  const isPartnersCategory = Boolean(selectedCategory && selectedCategory.slug.includes('partner'));
  const isContactCategory = Boolean(selectedCategory && selectedCategory.slug.includes('contact'));

  const leadershipTrackGroups = useMemo(() => {
    if (!isLeadershipCategory) return [];
    return LEADERSHIP_GROUP_SECTIONS.map((group) => ({
      ...group,
      items: categoryEntries.filter((entry) => classifyLeadershipGroup(entry) === group.id),
    }));
  }, [isLeadershipCategory, categoryEntries]);

  const careersTrackGroups = useMemo(() => {
    if (!isCareersCategory) return [];
    return CAREER_TRACK_SECTIONS.map((track) => ({
      ...track,
      items: categoryEntries.filter((entry) => classifyCareerTrack(entry) === track.id),
    }));
  }, [isCareersCategory, categoryEntries]);

  const displayedItemCount = isCareersCategory
    ? careersTrackGroups.reduce((acc, g) => acc + g.items.length, 0)
    : isLeadershipCategory
    ? leadershipTrackGroups.reduce((acc, g) => acc + g.items.length, 0)
    : categoryEntries.length;

  const leadershipTierStyles: Record<
    LeadershipGroupType,
    {
      gridClass: string;
      carouselCardWidthClass: string;
      carouselGapClass: string;
      cardClass: string;
      bodyClass: string;
      titleClass: string;
      btnClass: string;
    }
  > = {
    'sportech-brains': {
      gridClass: 'max-w-[960px] grid grid-cols-1 sm:grid-cols-2 gap-6',
      carouselCardWidthClass: '',
      carouselGapClass: 'gap-6 pr-6',
      cardClass: 'rounded-2xl',
      bodyClass: 'p-5 gap-3.5',
      titleClass: 'text-sm sm:text-base font-extrabold',
      btnClass: 'py-2.5 px-5 text-xs sm:text-sm',
    },
    'executive-directors': {
      gridClass: 'max-w-[1160px] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5',
      carouselCardWidthClass: 'w-[270px] sm:w-[330px] lg:w-[365px] shrink-0',
      carouselGapClass: 'gap-5 pr-5',
      cardClass: 'rounded-2xl',
      bodyClass: 'p-4 gap-3',
      titleClass: 'text-xs sm:text-sm font-extrabold',
      btnClass: 'py-2 px-4 text-xs',
    },
    directors: {
      gridClass: 'grid grid-cols-1 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4',
      carouselCardWidthClass: 'w-[240px] sm:w-[285px] lg:w-[315px] shrink-0',
      carouselGapClass: 'gap-4 pr-4',
      cardClass: 'rounded-xl',
      bodyClass: 'p-3.5 gap-2.5',
      titleClass: 'text-xs sm:text-[13px] font-bold',
      btnClass: 'py-2 px-4 text-xs',
    },
    'institutions-managers': {
      gridClass:
        'grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4',
      carouselCardWidthClass: 'w-[215px] sm:w-[245px] lg:w-[260px] shrink-0',
      carouselGapClass: 'gap-4 pr-4',
      cardClass: 'rounded-xl',
      bodyClass: 'p-3 gap-2.5',
      titleClass: 'text-xs font-bold',
      btnClass: 'py-2 px-3.5 text-xs',
    },
    'technical-team': {
      gridClass:
        'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5',
      carouselCardWidthClass: 'w-[185px] sm:w-[205px] lg:w-[215px] shrink-0',
      carouselGapClass: 'gap-3.5 pr-3.5',
      cardClass: 'rounded-xl',
      bodyClass: 'p-2.5 gap-2',
      titleClass: 'text-[11px] sm:text-xs font-bold',
      btnClass: 'py-1.5 px-3 text-[11px]',
    },
  };

  const renderLeadershipCard = (
    entry: CompanyEntry,
    groupId: LeadershipGroupType,
    options?: { keyOverride?: string; isCarousel?: boolean; isDuplicate?: boolean }
  ) => {
    const tier = leadershipTierStyles[groupId];
    const roleLabel =
      entry.title.replace(/\s*\(placeholder profile\)\s*$/i, '').trim() || entry.title;
    const imgSrc = resolveInnovationsImage(entry.imageUrl, 'company');
    return (
      <article
        key={options?.keyOverride || entry.id}
        className={`${tier.cardClass} ${
          options?.isCarousel ? tier.carouselCardWidthClass : ''
        } bg-white border border-stone-200 overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-sm`}
      >
        <div
          onClick={() => setActiveEntry(entry)}
          className="relative aspect-[4/3] bg-[#0f172a] overflow-hidden cursor-pointer"
        >
          {imgSrc && (
            <img
              src={imgSrc}
              alt={roleLabel}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-top transition-transform duration-300 hover:scale-[1.03]"
            />
          )}
        </div>

        <div className={`${tier.bodyClass} flex-1 flex flex-col justify-between min-w-0`}>
          <h4
            title={roleLabel}
            onClick={() => setActiveEntry(entry)}
            className={`${tier.titleClass} text-slate-950 tracking-tight leading-tight truncate whitespace-nowrap cursor-pointer hover:text-[#245BFF] transition-colors`}
          >
            {roleLabel}
          </h4>

          <button
            type="button"
            tabIndex={options?.isDuplicate ? -1 : undefined}
            onClick={() => setActiveEntry(entry)}
            className={`w-full ${tier.btnClass} rounded-lg bg-[#EEF2FF] hover:bg-[#245BFF] text-[#245BFF] hover:text-white font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap`}
          >
            <span>Full Profile</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </article>
    );
  };

  const renderLeadershipCarousel = (
    items: CompanyEntry[],
    groupId: LeadershipGroupType,
    groupLabel: string
  ) => {
    const tier = leadershipTierStyles[groupId];
    const minSlots = 8;
    const repeats = Math.max(1, Math.ceil(minSlots / Math.max(1, items.length)));
    const unitSequence: CompanyEntry[] = [];
    for (let r = 0; r < repeats; r++) {
      unitSequence.push(...items);
    }
    const durationSeconds = Math.max(24, unitSequence.length * 4.2);

    return (
      <div
        aria-roledescription="carousel"
        aria-label={`${groupLabel} sliding profiles`}
        className="relative partner-marquee-viewport overflow-hidden py-1"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-8 sm:w-14 bg-linear-to-r from-[#faf8f5] to-transparent z-20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-8 sm:w-14 bg-linear-to-l from-[#faf8f5] to-transparent z-20"
        />

        <div
          className="partner-marquee-track-ltr items-stretch"
          style={{ ['--marquee-duration' as string]: `${durationSeconds}s` }}
        >
          {[0, 1].map((copyIndex) => (
            <div
              key={copyIndex}
              aria-hidden={copyIndex === 1}
              className={`flex items-stretch shrink-0 ${tier.carouselGapClass}`}
            >
              {unitSequence.map((entry, idx) =>
                renderLeadershipCard(entry, groupId, {
                  keyOverride: `${groupId}-${copyIndex}-${entry.id}-${idx}`,
                  isCarousel: true,
                  isDuplicate: copyIndex === 1,
                })
              )}
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderEntryCard = (entry: CompanyEntry, idx: number, totalCount: number) => {
    const isLead = entry.isFeatured && idx === 0 && totalCount >= 2;
    const hasAction = Boolean(entry.actionType && entry.actionType !== 'none');
    const cardImg = resolveInnovationsImage(entry.imageUrl, 'company');
    return (
      <article
        key={entry.id}
        className={`rounded-2xl bg-white border border-stone-200 overflow-hidden flex flex-col transition-shadow hover:shadow-md ${
          isLead ? 'md:col-span-2 lg:col-span-2' : ''
        }`}
      >
        {cardImg && (
          <div
            onClick={() => setActiveEntry(entry)}
            className={`relative bg-[#0f172a] overflow-hidden cursor-pointer ${
              isLead ? 'aspect-[16/8]' : 'aspect-[16/9]'
            }`}
          >
            <img
              src={cardImg}
              alt={entry.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.02]"
            />
          </div>
        )}

        <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            {/* Unboxed quiet metadata line */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500">
              {entry.badgeLabel && (
                <span className="text-[#245BFF] uppercase tracking-[0.12em]">
                  {entry.badgeLabel}
                </span>
              )}
              {entry.badgeLabel && (entry.metaText || entry.locationLabel) && (
                <span aria-hidden="true">·</span>
              )}
              {entry.metaText && <span>{entry.metaText}</span>}
              {!entry.metaText && entry.locationLabel && <span>{entry.locationLabel}</span>}
            </div>

            <h3
              onClick={() => setActiveEntry(entry)}
              className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight leading-snug cursor-pointer hover:text-[#245BFF] transition-colors"
            >
              {entry.title}
            </h3>

            {entry.subtitle && (
              <p className="text-xs font-semibold text-slate-500">{entry.subtitle}</p>
            )}

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-3">
              {entry.summary}
            </p>

            {Array.isArray(entry.highlights) && entry.highlights.length > 0 && (
              <ul className="pt-1 space-y-1 text-xs text-slate-600 border-t border-stone-100">
                {entry.highlights.slice(0, 3).map((hl, hIdx) => (
                  <li key={hIdx} className="flex items-start gap-2 pt-1">
                    <span className="text-[#245BFF] font-bold shrink-0">–</span>
                    <span>{hl}</span>
                  </li>
                ))}
              </ul>
            )}

            {(entry.locationLabel || entry.contactEmail || entry.contactPhone) && (
              <div className="pt-2 space-y-1 text-xs text-slate-600 border-t border-stone-100">
                {entry.locationLabel && (
                  <div className="flex items-start gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>{entry.locationLabel}</span>
                  </div>
                )}
                {entry.contactEmail && (
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{entry.contactEmail}</span>
                  </div>
                )}
                {entry.contactPhone && (
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="tabular-nums">{entry.contactPhone}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveEntry(entry)}
              className="text-xs font-bold text-slate-700 hover:text-[#245BFF] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>Read Full Details</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            {hasAction && entry.ctaLabel && (
              <button
                type="button"
                onClick={() => handleEntryAction(entry)}
                className="px-3.5 py-2 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{entry.ctaLabel}</span>
                <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  return (
    <section className="pt-8 sm:pt-12 pb-16 sm:pb-20 bg-[#faf8f5] border-t border-stone-200 flex-1">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8 sm:space-y-10">
        {/* SECTION MASTHEAD & CONTROLS (SUBSECTIONS NAVIGATED VIA EXPLORE MENU ONLY) */}
        <div className="border-b border-stone-200 pb-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2 max-w-3xl">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#245BFF]">
                {onBackToOverview && (
                  <>
                    <button
                      type="button"
                      onClick={onBackToOverview}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-[#245BFF] transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Overview</span>
                    </button>
                    <span className="text-stone-300" aria-hidden="true">·</span>
                  </>
                )}
                <span>{selectedCategory?.eyebrow || 'Company Profile'}</span>
                <span className="text-stone-300" aria-hidden="true">·</span>
                <span className="text-slate-600 tabular-nums">
                  {displayedItemCount}{' '}
                  {displayedItemCount === 1 ? 'Item' : 'Items'}
                </span>
              </div>

              <h2 className=" text-xl sm:text-3xl lg:text-4xl font-bold text-slate-950 leading-[1.14] tracking-[0.02em] line-clamp-2 text-balance">
                {selectedCategory?.headline || selectedCategory?.name || 'Company'}
              </h2>

              {selectedCategory?.description && (
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  {selectedCategory.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={`Search ${selectedCategory?.name || 'company entries'}...`}
                  aria-label={`Search ${selectedCategory?.name || 'company entries'}`}
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-stone-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
                />
              </div>

              {isPressCategory && onOpenNewsroom && (
                <button
                  type="button"
                  onClick={onOpenNewsroom}
                  className="px-3.5 py-2 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Newspaper className="w-3.5 h-3.5" />
                  <span>Open Full Newsroom</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}

              {isContactCategory && onOpenEnquiryModal && (
                <button
                  type="button"
                  onClick={onOpenEnquiryModal}
                  className="px-3.5 py-2 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Send Direct Enquiry</span>
                </button>
              )}

              {isSuperAdmin && onManageCompany && (
                <button
                  type="button"
                  onClick={onManageCompany}
                  className="px-3.5 py-2 rounded-lg border border-blue-200 bg-white hover:bg-[#245BFF] text-[#245BFF] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit in Super Admin</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ENTRIES EDITORIAL GRID */}
        {isLeadershipCategory ? (
          <div className="space-y-10">
            {leadershipTrackGroups.every((g) => g.items.length === 0) ? (
              <div className="p-10 rounded-2xl bg-white border border-stone-200 text-center space-y-3">
                <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
                <h3 className="text-base font-bold text-slate-900">
                  No leadership profiles match "{searchTerm}"
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                  Clear your search filter to view profiles across Sportech Brains, Executive Directors, Directors, Institutions Managers, and Technical Team.
                </p>
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="px-4 py-2 rounded-lg border border-stone-200 bg-[#faf8f5] text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    Reset Search
                  </button>
                )}
              </div>
            ) : (
              leadershipTrackGroups.map((group) => (
                <div key={group.id} className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-stone-200 pb-3">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                        {group.eyebrow}
                      </div>
                      <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight">
                        {group.label}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600">{group.description}</p>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                      {group.items.length} {group.items.length === 1 ? 'Profile' : 'Profiles'}
                    </span>
                  </div>

                  {group.items.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-white border border-stone-200 text-xs text-slate-500">
                      No matching {group.label.toLowerCase()} profiles for your current search filter.
                    </div>
                  ) : group.id === 'sportech-brains' ? (
                    <div className={leadershipTierStyles[group.id].gridClass}>
                      {group.items.map((entry) => renderLeadershipCard(entry, group.id))}
                    </div>
                  ) : (
                    renderLeadershipCarousel(group.items, group.id, group.label)
                  )}
                </div>
              ))
            )}
          </div>
        ) : isCareersCategory ? (
          <div className="space-y-10">
            {careersTrackGroups.every((g) => g.items.length === 0) ? (
              <div className="p-10 rounded-2xl bg-white border border-stone-200 text-center space-y-3">
                <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
                <h3 className="text-base font-bold text-slate-900">
                  No opportunities match "{searchTerm}"
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                  Try clearing your search filter to view Jobs, Internships, and Volunteering openings.
                </p>
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="px-4 py-2 rounded-lg border border-stone-200 bg-[#faf8f5] text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                  >
                    Reset Search
                  </button>
                )}
              </div>
            ) : (
              careersTrackGroups.map((track) => (
                <div key={track.id} className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-stone-200 pb-3">
                    <div className="space-y-0.5">
                      <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                        {track.eyebrow}
                      </div>
                      <h3 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight">
                        {track.label}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600">{track.description}</p>
                    </div>
                    <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                      {track.items.length} {track.items.length === 1 ? 'Listing' : 'Listings'}
                    </span>
                  </div>

                  {track.items.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-white border border-stone-200 text-xs text-slate-500">
                      No matching {track.label.toLowerCase()} opportunities for your current search filter.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {track.items.map((entry, idx) =>
                        renderEntryCard(entry, idx, track.items.length)
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        ) : categoryEntries.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white border border-stone-200 text-center space-y-3">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-900">
              {selectedCategory ? `No published entries in ${selectedCategory.name}` : 'No Company Sections Published Yet'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
              {searchTerm
                ? 'Try clearing your search filter to see all published items in this section.'
                : 'Add or publish Company sections and entries from the Super User Admin Panel.'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  className="px-4 py-2 rounded-lg border border-stone-200 bg-[#faf8f5] text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  Reset Search
                </button>
              )}
              {isSuperAdmin && onManageCompany && (
                <button
                  type="button"
                  onClick={onManageCompany}
                  className="px-4 py-2 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold cursor-pointer"
                >
                  Manage Company Entries
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {categoryEntries.map((entry, idx) =>
              renderEntryCard(entry, idx, categoryEntries.length)
            )}
          </div>
        )}

        {/* LIVE PARTNER ORGANIZATIONS MARQUEE EMBEDDED UNDER PARTNERS / INVESTORS */}
        {isPartnersCategory && (
          <div className="pt-4 space-y-3 border-t border-stone-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#245BFF]">
                  Verified Ecosystem Network
                </p>
                <h3 className="text-lg font-extrabold text-slate-950 tracking-tight">
                  Partner &amp; Benchmark Organizations
                </h3>
              </div>
              {isSuperAdmin && onManageCompany && (
                <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#245BFF]" />
                  <span>Logos managed in Innovations Admin</span>
                </span>
              )}
            </div>
            <PartnerLogosMarquee
              ariaLabel="Partner Organizations"
              emptyMessage="Partner and benchmark organization logos will appear here once added in the Admin Console."
              visitorEmptyMessage="Our partner organizations will be shown here soon."
              addButtonLabel="Add Partner Logos"
              logos={partnerLogos}
              loading={loadingPartnerLogos}
              isAdmin={isSuperAdmin}
              onManageLogos={onManageCompany}
            />
          </div>
        )}
      </div>

      {/* FULL ENTRY READER MODAL */}
      {activeEntry && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={activeEntry.title}
          onClick={() => setActiveEntry(null)}
        >
          <div
            className="w-full max-w-2xl bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden my-auto max-h-[90dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/8] bg-[#0f172a] shrink-0 overflow-hidden">
              {(() => {
                const modalImg = resolveInnovationsImage(activeEntry.imageUrl, 'company');
                return modalImg ? (
                  <img
                    src={modalImg}
                    alt={activeEntry.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                ) : null;
              })()}
              <button
                type="button"
                onClick={() => setActiveEntry(null)}
                aria-label="Close detail view"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-950/75 hover:bg-slate-950 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 sm:p-8 overflow-y-auto space-y-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-500">
                  <span className="text-[#245BFF] uppercase tracking-[0.14em]">
                    {activeEntry.categoryName}
                  </span>
                  {activeEntry.badgeLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{activeEntry.badgeLabel}</span>
                    </>
                  )}
                  {activeEntry.metaText && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{activeEntry.metaText}</span>
                    </>
                  )}
                </div>

                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight leading-snug">
                  {activeEntry.title}
                </h3>

                {activeEntry.subtitle && (
                  <p className="text-xs sm:text-sm font-semibold text-slate-600">
                    {activeEntry.subtitle}
                  </p>
                )}
              </div>

              <div className="space-y-3 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {activeEntry.body || activeEntry.summary}
              </div>

              {Array.isArray(activeEntry.highlights) && activeEntry.highlights.length > 0 && (
                <div className="p-4 rounded-xl bg-[#faf8f5] border border-stone-200 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-[0.14em] text-slate-700">
                    Key Highlights
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                    {activeEntry.highlights.map((item, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-[#245BFF] font-bold shrink-0">–</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(activeEntry.locationLabel || activeEntry.contactEmail || activeEntry.contactPhone) && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs text-slate-700">
                  {activeEntry.locationLabel && (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                      <span>{activeEntry.locationLabel}</span>
                    </div>
                  )}
                  {activeEntry.contactEmail && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                      <span>{activeEntry.contactEmail}</span>
                    </div>
                  )}
                  {activeEntry.contactPhone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                      <span className="tabular-nums">{activeEntry.contactPhone}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setActiveEntry(null)}
                  className="px-4 py-2 rounded-lg border border-stone-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Close
                </button>

                {activeEntry.actionType &&
                  activeEntry.actionType !== 'none' &&
                  activeEntry.ctaLabel && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeEntry;
                        setActiveEntry(null);
                        handleEntryAction(target);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{activeEntry.ctaLabel}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
