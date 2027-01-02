import { useSearchCount } from '../../utils/useCounter';
import { searchFields, smartFilter } from '../../utils/smartSearch';
import React, { useEffect, useMemo, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  Clock,
  Edit3,
  Newspaper,
  Search,
  X,
} from 'lucide-react';
import {
  NewsArticle,
  NewsCategory,
  NewsTargetPlatform,
  NewsTemplateId,
} from '../../types';
import { educationService } from '../../services/educationService';
import {
  NEWS_TEMPLATES,
  getNewsTemplateMeta,
  getTargetPlatformLabel,
} from '../../utils/newsDefaults';
import { resolveInnovationsImage } from '../../utils/siteContent';
import { ShareButton } from '../common/ShareButton';
import { buildInnovationsSharePayload } from '../../utils/shareHelpers';

const ARTICLE_FIELDS = searchFields<NewsArticle>([10, (a) => a.title], [5, (a) => [a.categoryName, a.authorName, a.eyebrow]], [3, (a) => a.summary]);

interface NewsPortalViewProps {
  isAdmin?: boolean;
  initialSubTabSlug?: string | null;
  onBackToOverview?: () => void;
  onManageNews?: () => void;
  onNavigateTarget: (targetPlatform?: NewsTargetPlatform, externalUrl?: string) => void;
}

export const NewsPortalView: React.FC<NewsPortalViewProps> = ({
  isAdmin = false,
  initialSubTabSlug,
  onBackToOverview,
  onManageNews,
  onNavigateTarget,
}) => {
  const [categories, setCategories] = useState<NewsCategory[]>([]);
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [selectedTemplate, setSelectedTemplate] = useState<NewsTemplateId | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);

  useEffect(() => {
    const unsubCats = educationService.subscribeNewsCategories((list) => {
      setCategories(list);
    });
    const unsubArts = educationService.subscribeNewsArticles(false, (list) => {
      setArticles(list);
    });
    return () => {
      unsubCats();
      unsubArts();
    };
  }, []);

  // Support URL deep-link (?division=news&story=<slug>)
  useEffect(() => {
    if (typeof window === 'undefined' || articles.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const storySlug = params.get('story');
    if (!storySlug) return;
    const match = articles.find(
      (a) => a.slug === storySlug || a.id === storySlug
    );
    if (match) {
      setActiveArticle(match);
    }
  }, [articles]);

  useEffect(() => {
    if (!activeArticle) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveArticle(null);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [activeArticle]);

  const activeCategories = useMemo(
    () =>
      [...categories]
        .filter((c) => c.isActive !== false)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [categories]
  );

  // Sync active news section strictly from Explore subsection menu selection
  useEffect(() => {
    const clean = (initialSubTabSlug || '').trim().toLowerCase();
    if (!clean || clean === 'all' || clean === 'all-news') {
      setSelectedCategoryId('all');
      return;
    }
    const matched = activeCategories.find(
      (c) =>
        c.slug.trim().toLowerCase() === clean ||
        c.id.trim().toLowerCase() === clean ||
        c.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') === clean
    );
    setSelectedCategoryId(matched ? matched.id : 'all');
  }, [initialSubTabSlug, activeCategories]);

  const publishedArticles = useMemo(
    () =>
      [...articles]
        .filter((a) => a.publicationStatus !== 'draft')
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [articles]
  );

  const filteredArticles = useMemo(() => {
    const selectedCat = activeCategories.find((c) => c.id === selectedCategoryId) || null;

    return smartFilter(publishedArticles, searchTerm, ARTICLE_FIELDS).filter((art) => {
      if (selectedCat) {
        const matchesCat =
          art.categoryId === selectedCat.id ||
          art.categoryName.trim().toLowerCase() === selectedCat.name.trim().toLowerCase();
        if (!matchesCat) return false;
      }

      if (selectedTemplate !== 'all' && art.templateType !== selectedTemplate) {
        return false;
      }
      return true;
    });
  }, [
    publishedArticles,
    activeCategories,
    selectedCategoryId,
    selectedTemplate,
    searchTerm,
  ]);

  const isFilteredView =
    selectedCategoryId !== 'all' || selectedTemplate !== 'all' || searchTerm.trim().length > 0;
  useSearchCount('news', searchTerm, filteredArticles.length, publishedArticles.length > 0);

  // 3-Tier Editorial Salience Split
  const leadStory = useMemo(() => {
    if (filteredArticles.length === 0) return null;
    if (isFilteredView) return filteredArticles[0];
    return filteredArticles.find((a) => a.isFeatured) || filteredArticles[0];
  }, [filteredArticles, isFilteredView]);

  const spotlightStories = useMemo(() => {
    if (!leadStory) return [];
    const rest = filteredArticles.filter((a) => a.id !== leadStory.id);
    return rest.slice(0, 3);
  }, [filteredArticles, leadStory]);

  const archiveStories = useMemo(() => {
    if (!leadStory) return [];
    const usedIds = new Set([leadStory.id, ...spotlightStories.map((s) => s.id)]);
    return filteredArticles.filter((a) => !usedIds.has(a.id));
  }, [filteredArticles, leadStory, spotlightStories]);

  const selectedCategoryObj = activeCategories.find((c) => c.id === selectedCategoryId) || null;

  const activeDeskHeading = selectedCategoryObj?.name || 'All News';
  const activeDeskDescription =
    selectedCategoryObj?.description ||
    'Published announcements and articles from Sportech Newsroom.';

  const relatedArticles = useMemo(() => {
    if (!activeArticle) return [];
    const sameCat = publishedArticles.filter(
      (a) => a.id !== activeArticle.id && a.categoryId === activeArticle.categoryId
    );
    const others = publishedArticles.filter(
      (a) => a.id !== activeArticle.id && a.categoryId !== activeArticle.categoryId
    );
    return [...sameCat, ...others].slice(0, 3);
  }, [activeArticle, publishedArticles]);

  const openArticleReader = (article: NewsArticle) => {
    setActiveArticle(article);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('section', 'sportech-innovations');
      url.searchParams.set('division', 'news');
      url.searchParams.set('story', article.slug || article.id);
      window.history.replaceState({}, '', url.toString());
    }
  };

  const closeArticleReader = () => {
    setActiveArticle(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('story')) {
        url.searchParams.delete('story');
        window.history.replaceState({}, '', url.toString());
      }
    }
  };

  const renderArticleCtaLabel = (art: NewsArticle) =>
    art.ctaLabel?.trim() || getTargetPlatformLabel(art.targetPlatform);

  return (
    <section className="pt-8 sm:pt-12 pb-14 sm:pb-20 bg-[#faf8f5] border-t border-stone-200 flex-1">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-8 sm:space-y-10">
        {/* COMPACT EDITORIAL MASTHEAD & SEARCH TOOLBAR (SECTIONS CHOSEN VIA EXPLORE MENU) */}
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
                <span>Sportech Newsroom</span>
                <span className="text-stone-300" aria-hidden="true">·</span>
                <span className="text-slate-600 tabular-nums">
                  {filteredArticles.length}{' '}
                  {filteredArticles.length === 1 ? 'Dispatch' : 'Dispatches'}
                </span>
                <span className="text-stone-300" aria-hidden="true">·</span>
                <span className="text-slate-600 tabular-nums">
                  {activeCategories.length + 1} Sections
                </span>
              </div>

              <h1 className=" text-xl sm:text-3xl lg:text-4xl font-bold text-slate-950 leading-[1.14] tracking-[0.02em] wrap-break-word text-balance">
                {activeDeskHeading}
              </h1>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                {activeDeskDescription}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search news"
                  aria-label="Search news stories"
                  className="w-full pl-9 pr-8 py-2.5 rounded-xl bg-white border border-stone-200 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    aria-label="Clear news search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={selectedTemplate}
                onChange={(e) =>
                  setSelectedTemplate(e.target.value as NewsTemplateId | 'all')
                }
                aria-label="Filter by editorial format"
                className="px-3.5 py-2.5 rounded-xl bg-white border border-stone-200 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF] cursor-pointer"
              >
                <option value="all">All Editorial Formats</option>
                {NEWS_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.label}
                  </option>
                ))}
              </select>

              <ShareButton
                variant="outline"
                size="sm"
                label="Share News"
                title="Share Sportech Newsroom"
                payload={buildInnovationsSharePayload({
                  divisionLabel: 'Newsroom',
                  divisionSlug: 'news',
                  eyebrow: 'Sportech Newsroom',
                  headline: activeDeskHeading,
                  summary: activeDeskDescription,
                })}
              />

              {isAdmin && onManageNews && (
                <button
                  type="button"
                  onClick={onManageNews}
                  className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Manage News &amp; Categories</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* EMPTY STATE */}
        {filteredArticles.length === 0 && (
          <div className="p-10 sm:p-14 rounded-2xl bg-white border border-stone-200 text-center space-y-4">
            <Newspaper className="w-9 h-9 text-slate-400 mx-auto" />
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-slate-950">
                No dispatches match your current filter
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                {selectedTemplate !== 'all' || searchTerm.trim().length > 0
                  ? 'Clear your keyword or editorial format filter to view all stories in this News section.'
                  : 'No dispatches are published in this News section yet. Choose another section from the Explore menu or publish stories in News CMS.'}
              </p>
            </div>
            {(selectedTemplate !== 'all' || searchTerm.trim().length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTemplate('all');
                  setSearchTerm('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Clear Search &amp; Format Filters
              </button>
            )}
          </div>
        )}

        {/* TIER 1: LEAD EDITORIAL FEATURE */}
        {leadStory && (() => {
          const leadCoverImg = resolveInnovationsImage(leadStory.coverImageUrl, 'education');
          return (
          <article className="rounded-2xl overflow-hidden bg-white border border-stone-200 shadow-xs grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div
              onClick={() => openArticleReader(leadStory)}
              className="lg:col-span-7 relative aspect-[16/10] lg:aspect-auto lg:min-h-[420px] bg-slate-900 overflow-hidden cursor-pointer group"
            >
              {leadCoverImg && (
                <img
                  src={leadCoverImg}
                  alt={leadStory.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
              )}
              {leadStory.imageCaption && (
                <div className="hidden sm:block absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent px-5 py-3">
                  <ReadMore lines={1} onDark className="text-[11px] text-slate-200 leading-snug">
                    {leadStory.imageCaption}
                  </ReadMore>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#245BFF]">
                  <span>{leadStory.isBreaking ? 'Priority Dispatch' : leadStory.eyebrow || leadStory.categoryName}</span>
                  <span className="text-stone-300" aria-hidden="true">·</span>
                  <span className="text-slate-500">{leadStory.categoryName}</span>
                  <span className="text-stone-300" aria-hidden="true">·</span>
                  <span className="text-slate-500 tabular-nums">{leadStory.publishedAtLabel}</span>
                </div>

                <h2
                  onClick={() => openArticleReader(leadStory)}
                  className="font-extrabold text-slate-950 text-xl sm:text-2xl leading-[1.18] tracking-tight wrap-break-word text-balance cursor-pointer hover:text-[#245BFF] transition-colors"
                >
                  {leadStory.title}
                </h2>

                <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
                  {leadStory.summary}
                </p>

                {Array.isArray(leadStory.highlights) && leadStory.highlights.length > 0 && (
                  <ul className="space-y-1.5 pt-2 border-t border-stone-100">
                    {leadStory.highlights.slice(0, 3).map((point, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs text-slate-700 leading-relaxed"
                      >
                        <Check className="w-3.5 h-3.5 text-[#245BFF] shrink-0 mt-0.5" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-4 pt-3 border-t border-stone-100">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div>
                    <span className="font-bold text-slate-900">{leadStory.authorName}</span>
                    {leadStory.authorRole && (
                      <span> · {leadStory.authorRole}</span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {leadStory.readTimeMinutes} min read
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => openArticleReader(leadStory)}
                    className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>Read Full Story</span>
                  </button>

                  {leadStory.targetPlatform && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateTarget(leadStory.targetPlatform, leadStory.externalUrl)
                      }
                      className="px-4 py-2.5 rounded-xl bg-[#faf8f5] hover:bg-blue-50 border border-stone-200 text-slate-900 hover:text-[#245BFF] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>{renderArticleCtaLabel(leadStory)}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}

                  <ShareButton
                    variant="outline"
                    size="sm"
                    title={`Share "${leadStory.title}"`}
                    payload={buildInnovationsSharePayload({
                      divisionLabel: 'Newsroom',
                      divisionSlug: 'news',
                      storySlug: leadStory.slug || leadStory.id,
                      eyebrow: leadStory.categoryName,
                      headline: leadStory.title,
                      summary: leadStory.summary,
                      imageUrl: leadStory.coverImageUrl,
                    })}
                  />
                </div>
              </div>
            </div>
          </article>
          );
        })()}

        {/* TIER 2: SPOTLIGHT FEATURES GRID */}
        {spotlightStories.length > 0 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-950 tracking-tight">
                Featured Briefings
              </h2>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {spotlightStories.length} selected stories
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {spotlightStories.map((art) => {
                const artCoverImg = resolveInnovationsImage(art.coverImageUrl, 'education');
                return (
                <article
                  key={art.id}
                  className="rounded-2xl overflow-hidden bg-white border border-stone-200 hover:border-stone-300 transition-colors flex flex-col justify-between group"
                >
                  <div>
                    <div
                      onClick={() => openArticleReader(art)}
                      className="aspect-[16/10] bg-slate-900 overflow-hidden cursor-pointer"
                    >
                      {artCoverImg && (
                        <img
                          src={artCoverImg}
                          alt={art.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      )}
                    </div>

                    <div className="p-5 sm:p-6 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-slate-500">
                        <span className="text-[#245BFF] font-bold uppercase tracking-[0.1em]">
                          {art.categoryName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{art.publishedAtLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{art.readTimeMinutes} min</span>
                      </div>

                      <h3
                        onClick={() => openArticleReader(art)}
                        className="text-base sm:text-lg font-extrabold text-slate-950 leading-snug tracking-tight wrap-break-word cursor-pointer group-hover:text-[#245BFF] transition-colors"
                      >
                        {art.title}
                      </h3>

                      <ReadMore className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {art.summary}
                      </ReadMore>
                    </div>
                  </div>

                  <div className="px-5 sm:px-6 py-4 border-t border-stone-100 flex items-center justify-between gap-3">
                    <div className="min-w-0 text-[11px] text-slate-500 wrap-break-word">
                      <span className="font-semibold text-slate-800">{art.authorName}</span>
                      {' · '}
                      <span>{getNewsTemplateMeta(art.templateType).label.split('&')[0].trim()}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openArticleReader(art)}
                      className="text-xs font-bold text-[#245BFF] hover:text-slate-950 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <span>Read</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
                );
              })}
            </div>
          </div>
        )}

        {/* TIER 3: PRESS ARCHIVE & ADDITIONAL DISPATCHES */}
        {archiveStories.length > 0 && (
          <div className="rounded-2xl bg-white border border-stone-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-[#faf8f5]">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-950 tracking-tight">
                Latest Archive &amp; Ecosystem Wire
              </h2>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {archiveStories.length} more {archiveStories.length === 1 ? 'dispatch' : 'dispatches'}
              </span>
            </div>

            <div className="divide-y divide-stone-200">
              {archiveStories.map((art) => (
                <article
                  key={art.id}
                  onClick={() => openArticleReader(art)}
                  className="p-5 sm:p-6 hover:bg-[#faf8f5] transition-colors cursor-pointer grid grid-cols-1 md:grid-cols-12 gap-4 items-center group"
                >
                  <div className="md:col-span-3 space-y-1">
                    <div className="text-xs font-bold uppercase tracking-[0.12em] text-[#245BFF]">
                      {art.categoryName}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {art.publishedAtLabel} · {art.readTimeMinutes} min read
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {getNewsTemplateMeta(art.templateType).label}
                    </div>
                  </div>

                  <div className="md:col-span-7 space-y-1">
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-950 leading-snug wrap-break-word group-hover:text-[#245BFF] transition-colors">
                      {art.title}
                    </h3>
                    <ReadMore lines={2} className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {art.summary}
                    </ReadMore>
                  </div>

                  <div className="md:col-span-2 flex md:justify-end items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 group-hover:text-[#245BFF]">
                      <span>Open</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* EDITORIAL ARTICLE READER MODAL */}
      {activeArticle && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex justify-center items-start"
          onClick={closeArticleReader}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-white rounded-3xl border border-stone-200 shadow-2xl overflow-hidden my-4 sm:my-8"
          >
            {/* Sticky Reader Toolbar */}
            <div className="sticky top-0 z-20 px-5 sm:px-8 py-4 bg-[#faf8f5]/95 backdrop-blur-md border-b border-stone-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={closeArticleReader}
                className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 hover:text-[#245BFF] transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Newsroom</span>
              </button>

              <div className="flex items-center gap-2">
                {isAdmin && onManageNews && (
                  <button
                    type="button"
                    onClick={() => {
                      closeArticleReader();
                      onManageNews();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:border-[#245BFF] text-slate-800 hover:text-[#245BFF] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Edit in CMS</span>
                  </button>
                )}

                <ShareButton
                  variant="light"
                  size="sm"
                  label="Share"
                  title={`Share "${activeArticle.title}"`}
                  payload={buildInnovationsSharePayload({
                    divisionLabel: 'Newsroom',
                    divisionSlug: 'news',
                    storySlug: activeArticle.slug || activeArticle.id,
                    eyebrow: activeArticle.categoryName,
                    headline: activeArticle.title,
                    summary: activeArticle.summary,
                    imageUrl: activeArticle.coverImageUrl,
                  })}
                />

                <button
                  type="button"
                  onClick={closeArticleReader}
                  aria-label="Close article reader"
                  className="w-8 h-8 rounded-lg border border-stone-200 bg-white hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Editorial Body */}
            <div className="px-5 sm:px-10 lg:px-14 py-8 sm:py-12 space-y-8">
              <header className="max-w-2xl mx-auto space-y-4">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                  <span>{activeArticle.eyebrow || activeArticle.categoryName}</span>
                  <span className="text-stone-300" aria-hidden="true">·</span>
                  <span className="text-slate-600">{activeArticle.categoryName}</span>
                  <span className="text-stone-300" aria-hidden="true">·</span>
                  <span className="text-slate-500">
                    {getNewsTemplateMeta(activeArticle.templateType).label}
                  </span>
                </div>

                <h1 className="text-xl sm:text-3xl font-extrabold text-slate-950 leading-[1.16] tracking-tight wrap-break-word text-balance">
                  {activeArticle.title}
                </h1>

                <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
                  {activeArticle.summary}
                </p>

                <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div>
                    <span className="font-bold text-slate-950">{activeArticle.authorName}</span>
                    {activeArticle.authorRole && <span> · {activeArticle.authorRole}</span>}
                  </div>
                  <div className="tabular-nums">
                    {activeArticle.publishedAtLabel} · {activeArticle.readTimeMinutes} min read
                  </div>
                </div>
              </header>

              {/* Lead Cover Photograph */}
              {(() => {
                const modalCoverImg = resolveInnovationsImage(activeArticle.coverImageUrl, 'education');
                if (!modalCoverImg) return null;
                return (
                  <figure className="space-y-2.5">
                    <div className="aspect-[16/9] rounded-2xl overflow-hidden bg-slate-900 border border-stone-200">
                      <img
                        src={modalCoverImg}
                        alt={activeArticle.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    {activeArticle.imageCaption && (
                      <figcaption className="max-w-2xl mx-auto text-xs text-slate-500 italic">
                        {activeArticle.imageCaption}
                      </figcaption>
                    )}
                  </figure>
                );
              })()}

              {/* Main Editorial Column */}
              <div className="max-w-2xl mx-auto space-y-6">
                {Array.isArray(activeArticle.highlights) && activeArticle.highlights.length > 0 && (
                  <div className="p-5 sm:p-6 rounded-2xl bg-[#faf8f5] border border-stone-200 space-y-3">
                    <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">
                      Key Takeaways
                    </div>
                    <ul className="space-y-2">
                      {activeArticle.highlights.map((hl, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-800 leading-relaxed"
                        >
                          <Check className="w-4 h-4 text-[#245BFF] shrink-0 mt-0.5" />
                          <span>{hl}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="space-y-5 text-[15px] sm:text-base text-slate-800 leading-[1.82]">
                  {(activeArticle.body || '')
                    .split(/\n\s*\n/)
                    .map((para) => para.trim())
                    .filter(Boolean)
                    .map((para, pIdx) => (
                      <React.Fragment key={pIdx}>
                        <p
                          className={
                            pIdx === 0
                              ? "first-letter:text-4xl first-letter:font-bold first-letter:font-['Cormorant_Garamond'] first-letter:float-left first-letter:mr-2.5 first-letter:leading-[0.9] first-letter:text-[#245BFF]"
                              : ''
                          }
                        >
                          {para}
                        </p>

                        {pIdx === 0 && activeArticle.pullQuote && (
                          <blockquote className="border-y border-stone-200 py-6 my-7 text-center font-['Cormorant_Garamond'] text-2xl sm:text-3xl italic font-semibold text-slate-950 leading-snug">
                            “{activeArticle.pullQuote}”
                          </blockquote>
                        )}
                      </React.Fragment>
                    ))}
                </div>

                {/* Ecosystem Call-To-Action */}
                {activeArticle.targetPlatform && (
                  <div className="p-6 rounded-2xl bg-slate-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-8">
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">
                        Connected Sportech Destination
                      </div>
                      <div className="text-base font-bold">
                        {getTargetPlatformLabel(activeArticle.targetPlatform)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeArticle.targetPlatform;
                        const ext = activeArticle.externalUrl;
                        closeArticleReader();
                        onNavigateTarget(target, ext);
                      }}
                      className="px-5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-blue-500 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer shrink-0"
                    >
                      <span>{renderArticleCtaLabel(activeArticle)}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Related Stories Strip */}
              {relatedArticles.length > 0 && (
                <div className="pt-8 border-t border-stone-200 space-y-4">
                  <div className="text-xs font-extrabold uppercase tracking-[0.14em] text-slate-500">
                    More From Sportech Newsroom
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {relatedArticles.map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => openArticleReader(rel)}
                        className="text-left p-4 rounded-xl bg-[#faf8f5] hover:bg-white border border-stone-200 hover:border-[#245BFF] transition-all space-y-1.5 cursor-pointer"
                      >
                        <div className="text-[11px] font-bold text-[#245BFF]">
                          {rel.categoryName} · {rel.readTimeMinutes} min
                        </div>
                        <div className="text-sm font-bold text-slate-950 leading-snug wrap-break-word">
                          {rel.title}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {rel.publishedAtLabel}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
