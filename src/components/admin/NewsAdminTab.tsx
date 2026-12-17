import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FolderOpen,
  Image as ImageIcon,
  LayoutTemplate,
  Newspaper,
  Plus,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  NewsArticle,
  NewsCategory,
  NewsPublicationStatus,
  NewsTargetPlatform,
  NewsTemplateId,
} from '../../types';
import { educationService } from '../../services/educationService';
import {
  NEWS_TEMPLATES,
  NewsTemplatePreset,
  estimateReadTimeMinutes,
  getNewsTemplateMeta,
  getTargetPlatformLabel,
  slugifyNewsText,
} from '../../utils/newsDefaults';
import {
  resolveInnovationsImage,
} from '../../utils/siteContent';
import { readAndCompressImage } from '../../utils/fileUpload';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice } from '../../utils/safeHelpers';
import { ConfirmDialogModal } from '../ConfirmDialogModal';

interface NewsAdminTabProps {
  adminUid?: string;
  adminName?: string;
  onPreviewNewsPage?: () => void;
}

type NewsAdminSubTab = 'articles' | 'categories';

const TARGET_PLATFORM_OPTIONS: { value: NewsTargetPlatform; label: string }[] = [
  { value: 'education', label: 'Sportech Education Gateway' },
  { value: 'code-academy', label: 'Sportech Code Academy' },
  { value: 'athlete-education', label: 'Sportech Athlete Education' },
  { value: 'coach-education', label: 'Sportech Coaches Academy' },
  { value: 'referees-academy', label: 'Sportech Referees Academy' },
  { value: 'podcast', label: 'Sportech Podcast' },
  { value: 'verify-certificate', label: 'QR Certificate & Transcript Verify' },
  { value: 'enquiry', label: 'Direct Partnerships / Enquiry Desk' },
  { value: 'innovations', label: 'Sportech Innovations Overview' },
];

const getTodayDateLabel = () =>
  new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });

const makeEmptyArticleForm = (
  categories: NewsCategory[],
  defaultAuthor = 'Editorial Desk'
): Omit<NewsArticle, 'id' | 'slug'> & { id?: string; slug?: string } => {
  const firstCat = categories[0];
  return {
    title: '',
    templateType: 'press_release',
    categoryId: firstCat?.id || '',
    categoryName: firstCat?.name || '',
    eyebrow: '',
    summary: '',
    body: '',
    pullQuote: '',
    highlights: [],
    coverImageUrl: '',
    imageCaption: '',
    authorName: defaultAuthor,
    authorRole: 'Editorial Desk',
    readTimeMinutes: 3,
    publishedAtLabel: getTodayDateLabel(),
    targetPlatform: 'education',
    ctaLabel: '',
    externalUrl: '',
    isFeatured: false,
    isBreaking: false,
    publicationStatus: 'published',
    sortOrder: 1,
  };
};

const EMPTY_CATEGORY_FORM: Omit<NewsCategory, 'id' | 'slug'> & {
  id?: string;
  slug?: string;
} = {
  name: '',
  description: '',
  sortOrder: 10,
  isActive: true,
};

export const NewsAdminTab: React.FC<NewsAdminTabProps> = ({
  adminUid,
  adminName,
  onPreviewNewsPage,
}) => {
  const [subTab, setSubTab] = useState<NewsAdminSubTab>('articles');
  const [categories, setCategories] = useState<NewsCategory[]>([]);
  const [articles, setArticles] = useState<NewsArticle[]>([]);

  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [articleForm, setArticleForm] = useState(() =>
    makeEmptyArticleForm([], adminName || 'Editorial Desk')
  );
  const [savingArticle, setSavingArticle] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [previewArticle, setPreviewArticle] = useState<NewsArticle | null>(null);

  const [filterCategoryId, setFilterCategoryId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | NewsPublicationStatus>('all');
  const [articleSearch, setArticleSearch] = useState('');

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catForm, setCatForm] = useState(EMPTY_CATEGORY_FORM);
  const [savingCat, setSavingCat] = useState(false);

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  useEffect(() => {
    const unsubCats = educationService.subscribeNewsCategories((list) => {
      setCategories(list);
    });
    const unsubArts = educationService.subscribeNewsArticles(true, (list) => {
      setArticles(list);
    });
    return () => {
      unsubCats();
      unsubArts();
    };
  }, []);

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [categories]
  );

  const sortedArticles = useMemo(
    () => [...articles].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [articles]
  );

  const filteredArticles = useMemo(() => {
    const q = articleSearch.trim().toLowerCase();
    return sortedArticles.filter((art) => {
      if (filterCategoryId !== 'all' && art.categoryId !== filterCategoryId) return false;
      if (filterStatus !== 'all' && art.publicationStatus !== filterStatus) return false;
      if (!q) return true;
      return (
        art.title.toLowerCase().includes(q) ||
        art.summary.toLowerCase().includes(q) ||
        art.categoryName.toLowerCase().includes(q) ||
        art.authorName.toLowerCase().includes(q)
      );
    });
  }, [sortedArticles, filterCategoryId, filterStatus, articleSearch]);

  const showNotice = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const reportErr = (err: unknown, fallback: string) => {
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Newsroom CMS Error',
      message: getReadableErrorMessage(err, fallback),
      userTaskPrompt: 'Verify your Administrator permissions and payload limits, then try again.',
      source: 'NewsAdminTab',
      dedupeKey: 'news-admin-error',
    });
  };

  // ================= EDITORIAL TEMPLATE PICKER =================
  const applyEditorialTemplate = (preset: NewsTemplatePreset) => {
    const matchedCat =
      sortedCategories.find((c) => c.id === preset.recommendedCategoryId) ||
      sortedCategories[0];

    setArticleForm((prev) => ({
      ...prev,
      templateType: preset.id,
      categoryId: matchedCat?.id || '',
      categoryName: matchedCat?.name || '',
      eyebrow: preset.eyebrow,
      title: editingArticleId ? prev.title : preset.titleScaffold,
      summary: editingArticleId && prev.summary.trim() ? prev.summary : preset.summaryScaffold,
      body: editingArticleId && prev.body.trim() ? prev.body : preset.bodyScaffold,
      pullQuote:
        editingArticleId && prev.pullQuote?.trim()
          ? prev.pullQuote
          : preset.pullQuoteScaffold,
      highlights:
        editingArticleId && prev.highlights && prev.highlights.length > 0
          ? prev.highlights
          : [...preset.highlightsScaffold],
      authorRole: prev.authorRole?.trim() || preset.defaultAuthorRole,
      coverImageUrl: editingArticleId ? prev.coverImageUrl : preset.defaultCoverToken,
      targetPlatform: preset.defaultTargetPlatform,
      ctaLabel: preset.defaultCtaLabel,
      readTimeMinutes: estimateReadTimeMinutes(
        editingArticleId && prev.body.trim() ? prev.body : preset.bodyScaffold,
        editingArticleId && prev.summary.trim() ? prev.summary : preset.summaryScaffold
      ),
    }));
    showNotice(`Loaded "${preset.label}" editorial template.`);
  };

  // ================= ARTICLES CRUD =================
  const handleStartEditArticle = (art: NewsArticle) => {
    setEditingArticleId(art.id);
    setArticleForm({
      ...art,
      highlights: art.highlights ? [...art.highlights] : [],
    });
    setSubTab('articles');
  };

  const handleDuplicateArticle = (art: NewsArticle) => {
    setEditingArticleId(null);
    setArticleForm({
      ...art,
      id: undefined,
      slug: undefined,
      title: `${art.title} (Copy)`,
      publicationStatus: 'draft',
      isFeatured: false,
      sortOrder: sortedArticles.length + 1,
      highlights: art.highlights ? [...art.highlights] : [],
    });
    showNotice('Article duplicated into composer as a Draft. Edit and publish when ready.');
  };

  const handleUploadCoverImage = async (file?: File | null) => {
    if (!file) return;
    setUploadingCover(true);
    try {
      const uploaded = await readAndCompressImage(file, 920, 0.74);
      setArticleForm((prev) => ({ ...prev, coverImageUrl: uploaded.dataUrl }));
    } catch (err) {
      reportErr(err, 'Could not compress or upload cover photograph.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!articleForm.title.trim()) return;
    setSavingArticle(true);
    try {
      const matchedCat = sortedCategories.find((c) => c.id === articleForm.categoryId);
      const saved = await educationService.saveNewsArticle({
        ...articleForm,
        id: editingArticleId || undefined,
        categoryName: matchedCat?.name || articleForm.categoryName || '',
        createdBy: articleForm.createdBy || adminUid,
      });
      setEditingArticleId(null);
      setArticleForm({
        ...makeEmptyArticleForm(sortedCategories, adminName || 'Editorial Desk'),
        sortOrder: sortedArticles.length + 1,
      });
      showNotice(
        editingArticleId
          ? `Updated "${saved.title}" (${saved.publicationStatus}).`
          : `Saved "${saved.title}" to Sportech Newsroom.`
      );
    } catch (err) {
      reportErr(err, 'Could not save news article.');
    } finally {
      setSavingArticle(false);
    }
  };

  const handleToggleArticleStatus = async (art: NewsArticle) => {
    const nextStatus: NewsPublicationStatus =
      art.publicationStatus === 'published' ? 'draft' : 'published';
    try {
      await educationService.saveNewsArticle({
        ...art,
        publicationStatus: nextStatus,
      });
      showNotice(
        `"${art.title}" is now ${nextStatus === 'published' ? 'Published live' : 'saved as Draft'}.`
      );
    } catch (err) {
      reportErr(err, 'Could not change article publication status.');
    }
  };

  const handleToggleArticleFeatured = async (art: NewsArticle) => {
    try {
      await educationService.saveNewsArticle({
        ...art,
        isFeatured: !art.isFeatured,
      });
      showNotice(
        !art.isFeatured
          ? `"${art.title}" pinned as Featured Lead Story.`
          : `Unpinned "${art.title}" from Featured Lead slot.`
      );
    } catch (err) {
      reportErr(err, 'Could not update featured priority.');
    }
  };

  const handleMoveArticleOrder = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= sortedArticles.length) return;
    const current = sortedArticles[index];
    const swap = sortedArticles[targetIdx];
    try {
      await Promise.all([
        educationService.saveNewsArticle({ ...current, sortOrder: targetIdx + 1 }),
        educationService.saveNewsArticle({ ...swap, sortOrder: index + 1 }),
      ]);
      showNotice('Updated news display order.');
    } catch (err) {
      reportErr(err, 'Could not reorder news stories.');
    }
  };

  // ================= CATEGORIES CRUD =================
  const handleStartEditCat = (cat: NewsCategory) => {
    setEditingCatId(cat.id);
    setCatForm({ ...cat });
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    setSavingCat(true);
    try {
      const saved = await educationService.saveNewsCategory({
        ...catForm,
        id: editingCatId || undefined,
      });
      setEditingCatId(null);
      setCatForm({ ...EMPTY_CATEGORY_FORM, sortOrder: sortedCategories.length + 1 });
      showNotice(
        editingCatId
          ? `Category "${saved.name}" updated.`
          : `New news category "${saved.name}" created.`
      );
    } catch (err) {
      reportErr(err, 'Could not save news category.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleToggleCatActive = async (cat: NewsCategory) => {
    try {
      await educationService.saveNewsCategory({
        ...cat,
        isActive: !cat.isActive,
      });
      showNotice(`Category "${cat.name}" is now ${!cat.isActive ? 'active' : 'hidden'}.`);
    } catch (err) {
      reportErr(err, 'Could not toggle category visibility.');
    }
  };

  const handleMoveCatOrder = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= sortedCategories.length) return;
    const current = sortedCategories[index];
    const swap = sortedCategories[targetIdx];
    try {
      await Promise.all([
        educationService.saveNewsCategory({ ...current, sortOrder: targetIdx + 1 }),
        educationService.saveNewsCategory({ ...swap, sortOrder: index + 1 }),
      ]);
      showNotice('Updated news category order.');
    } catch (err) {
      reportErr(err, 'Could not reorder news categories.');
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500';
  const labelClass = 'block text-[11px] font-bold text-slate-700 mb-1';

  return (
    <div className="space-y-6">
      {/* HEADER BANNER */}
      <div className="p-5 sm:p-6 rounded-2xl bg-slate-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">
            <span>Sportech Newsroom CMS</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span>Templates, Categories &amp; Publishing</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold mt-1.5">
            News Articles &amp; Editorial Categories CRUD
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl">
            Publish structured stories from professional editorial templates, manage News categories, feature lead dispatches, and link directly to academies, Sportech Podcast, or QR Verification.
          </p>
        </div>

        {onPreviewNewsPage && (
          <button
            type="button"
            onClick={onPreviewNewsPage}
            className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-[#245BFF] hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>View Live News Page</span>
          </button>
        )}
      </div>

      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* SUB-TAB SWITCHER */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
        <button
          type="button"
          onClick={() => setSubTab('articles')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'articles'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Newspaper className="w-3.5 h-3.5" />
          <span>Articles &amp; Templates ({sortedArticles.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('categories')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'categories'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>News Categories CRUD ({sortedCategories.length})</span>
        </button>
      </div>

      {/* ================= SUBTAB 1: ARTICLES & TEMPLATES CRUD ================= */}
      {subTab === 'articles' && (
        <div className="space-y-6">
          {/* ONE-CLICK EDITORIAL TEMPLATE STRIP */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <LayoutTemplate className="w-4 h-4 text-[#245BFF]" />
                  <span>Editorial Story Templates (Click to Populate Composer)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Choose a newsroom template tailored to Sportech’s ecosystem — auto-fills headline format, summary deck, body sections, pull quote, highlights, and portal CTA.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingArticleId(null);
                  setArticleForm({
                    ...makeEmptyArticleForm(sortedCategories, adminName || 'Editorial Desk'),
                    sortOrder: sortedArticles.length + 1,
                  });
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-400 text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                Start Blank Story
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {NEWS_TEMPLATES.map((tpl) => {
                const isSelected = articleForm.templateType === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyEditorialTemplate(tpl)}
                    className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#EEF2FF] border-[#245BFF] shadow-xs'
                        : 'bg-[#faf8f5] hover:bg-white border-stone-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-950">{tpl.label}</span>
                      <Sparkles
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? 'text-[#245BFF]' : 'text-slate-400'
                        }`}
                      />
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1 line-clamp-2 leading-relaxed">
                      {tpl.shortDesc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* LEFT: ARTICLE COMPOSER */}
            <form
              onSubmit={handleSaveArticle}
              className="xl:col-span-7 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {editingArticleId ? 'Edit News Story' : 'Compose New Story'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Template: <span className="font-semibold text-slate-800">{getNewsTemplateMeta(articleForm.templateType).label}</span>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewArticle({
                        id: editingArticleId || 'preview',
                        slug: slugifyNewsText(articleForm.title) || 'preview',
                        ...articleForm,
                        title: articleForm.title.trim() || 'Untitled News Story Preview',
                      })
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#245BFF] text-slate-700 hover:text-[#245BFF] text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Preview Reader</span>
                  </button>
                  {editingArticleId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingArticleId(null);
                        setArticleForm({
                          ...makeEmptyArticleForm(sortedCategories, adminName || 'Editorial Desk'),
                          sortOrder: sortedArticles.length + 1,
                        });
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className={labelClass}>Headline *</label>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    placeholder="Clear, journalistic headline..."
                    value={articleForm.title}
                    onChange={(e) => setArticleForm((p) => ({ ...p, title: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Eyebrow / Desk Kicker</label>
                  <input
                    type="text"
                    maxLength={80}
                    placeholder="e.g. Official Release"
                    value={articleForm.eyebrow || ''}
                    onChange={(e) => setArticleForm((p) => ({ ...p, eyebrow: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-slate-700">News Category *</label>
                    <button
                      type="button"
                      onClick={() => setSubTab('categories')}
                      className="text-[10px] font-bold text-[#245BFF] hover:underline cursor-pointer"
                    >
                      Manage Categories
                    </button>
                  </div>
                  <select
                    value={articleForm.categoryId}
                    onChange={(e) => {
                      const cat = sortedCategories.find((c) => c.id === e.target.value);
                      setArticleForm((p) => ({
                        ...p,
                        categoryId: e.target.value,
                        categoryName: cat?.name || '',
                      }));
                    }}
                    className={inputClass}
                  >
                    {sortedCategories.length === 0 && (
                      <option value="">-- Create a News Category first --</option>
                    )}
                    {sortedCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} {!cat.isActive ? '(Hidden)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Template Type</label>
                  <select
                    value={articleForm.templateType}
                    onChange={(e) =>
                      setArticleForm((p) => ({
                        ...p,
                        templateType: e.target.value as NewsTemplateId,
                      }))
                    }
                    className={inputClass}
                  >
                    {NEWS_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Publish Status</label>
                  <select
                    value={articleForm.publicationStatus}
                    onChange={(e) =>
                      setArticleForm((p) => ({
                        ...p,
                        publicationStatus: e.target.value as NewsPublicationStatus,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="published">Published (Live Publicly)</option>
                    <option value="draft">Draft (Admin Only)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className={labelClass}>Summary Deck (Shown on News Cards &amp; Lead) *</label>
                <textarea
                  rows={2}
                  required
                  maxLength={500}
                  placeholder="Concise 1–2 sentence editorial deck summarizing the story..."
                  value={articleForm.summary}
                  onChange={(e) => setArticleForm((p) => ({ ...p, summary: e.target.value }))}
                  className={inputClass}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700">
                    Full Article Body (Separate paragraphs with blank lines) *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setArticleForm((p) => ({
                        ...p,
                        readTimeMinutes: estimateReadTimeMinutes(p.body, p.summary),
                      }))
                    }
                    className="text-[10px] font-bold text-[#245BFF] hover:underline cursor-pointer"
                  >
                    Auto-calc Read Time ({estimateReadTimeMinutes(articleForm.body, articleForm.summary)}m)
                  </button>
                </div>
                <textarea
                  rows={7}
                  required
                  maxLength={12000}
                  placeholder="Write full dispatch paragraphs here..."
                  value={articleForm.body}
                  onChange={(e) => setArticleForm((p) => ({ ...p, body: e.target.value }))}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Editorial Pull Quote (Optional)</label>
                <input
                  type="text"
                  maxLength={400}
                  placeholder="Optional highlighted quote rendered inside the article reader..."
                  value={articleForm.pullQuote || ''}
                  onChange={(e) => setArticleForm((p) => ({ ...p, pullQuote: e.target.value }))}
                  className={inputClass}
                />
              </div>

              {/* KEY HIGHLIGHTS BUILDER */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900">
                    Key Highlights / Takeaways ({(articleForm.highlights || []).length}/8)
                  </span>
                  {(articleForm.highlights || []).length < 8 && (
                    <button
                      type="button"
                      onClick={() =>
                        setArticleForm((p) => ({
                          ...p,
                          highlights: [...(p.highlights || []), ''],
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-[#245BFF] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Bullet</span>
                    </button>
                  )}
                </div>

                {(articleForm.highlights || []).length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    No highlights added yet. Click "+ Add Bullet" to include scannable takeaways.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(articleForm.highlights || []).map((item, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={200}
                          placeholder={`Takeaway #${idx + 1}`}
                          value={item}
                          onChange={(e) =>
                            setArticleForm((p) => ({
                              ...p,
                              highlights: (p.highlights || []).map((val, i) =>
                                i === idx ? e.target.value : val
                              ),
                            }))
                          }
                          className={inputClass}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setArticleForm((p) => ({
                              ...p,
                              highlights: (p.highlights || []).filter((_, i) => i !== idx),
                            }))
                          }
                          className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* COVER PHOTOGRAPH & CAPTION */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <span className="text-xs font-bold text-slate-900 block">
                  Cover Photograph &amp; Caption
                </span>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                  {resolveInnovationsImage(articleForm.coverImageUrl, 'education') ? (
                    <img
                      src={resolveInnovationsImage(articleForm.coverImageUrl, 'education')}
                      alt="Article cover preview"
                      className="w-24 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-24 h-14 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                      <ImageIcon className="w-4 h-4 text-slate-400" />
                    </div>
                  )}
                  <input
                    type="url"
                    placeholder="Paste article image URL or upload"
                    value={(articleForm.coverImageUrl || '').startsWith('__DEFAULT_') ? '' : articleForm.coverImageUrl || ''}
                    onChange={(e) => setArticleForm((p) => ({ ...p, coverImageUrl: e.target.value }))}
                    className={inputClass}
                  />
                  <label className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 shrink-0 cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingCover ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleUploadCoverImage(e.target.files?.[0])}
                    />
                  </label>
                </div>
                <input
                  type="text"
                  maxLength={240}
                  placeholder="Archival photo caption (e.g. Sportech field clinic in Kampala)..."
                  value={articleForm.imageCaption || ''}
                  onChange={(e) => setArticleForm((p) => ({ ...p, imageCaption: e.target.value }))}
                  className={inputClass}
                />
              </div>

              {/* BYLINE, DATE, READ TIME & ECOSYSTEM DESTINATION */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className={labelClass}>Author / Desk Name *</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={articleForm.authorName}
                    onChange={(e) => setArticleForm((p) => ({ ...p, authorName: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Author Role</label>
                  <input
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Editorial Desk"
                    value={articleForm.authorRole || ''}
                    onChange={(e) => setArticleForm((p) => ({ ...p, authorRole: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Publish Date Label *</label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    placeholder="e.g. Nov 28, 2026"
                    value={articleForm.publishedAtLabel}
                    onChange={(e) =>
                      setArticleForm((p) => ({ ...p, publishedAtLabel: e.target.value }))
                    }
                    className={inputClass}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelClass}>Read Min</label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={articleForm.readTimeMinutes}
                      onChange={(e) =>
                        setArticleForm((p) => ({
                          ...p,
                          readTimeMinutes: Math.max(1, Math.min(30, Number(e.target.value) || 2)),
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Order</label>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={articleForm.sortOrder}
                      onChange={(e) =>
                        setArticleForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 1 }))
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Connected Sportech Destination</label>
                  <select
                    value={articleForm.targetPlatform || 'education'}
                    onChange={(e) => {
                      const nextTarget = e.target.value as NewsTargetPlatform;
                      setArticleForm((p) => ({
                        ...p,
                        targetPlatform: nextTarget,
                        ctaLabel: p.ctaLabel || getTargetPlatformLabel(nextTarget),
                      }));
                    }}
                    className={inputClass}
                  >
                    {TARGET_PLATFORM_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>CTA Button Label</label>
                  <input
                    type="text"
                    maxLength={60}
                    placeholder="e.g. Open Code Academy"
                    value={articleForm.ctaLabel || ''}
                    onChange={(e) => setArticleForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={articleForm.isFeatured}
                    onChange={(e) =>
                      setArticleForm((p) => ({ ...p, isFeatured: e.target.checked }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Feature in Lead Hero Slot</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(articleForm.isBreaking)}
                    onChange={(e) =>
                      setArticleForm((p) => ({ ...p, isBreaking: e.target.checked }))
                    }
                    className="rounded border-slate-300"
                  />
                  <span>Mark as Priority Dispatch</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingArticle}
                className="w-full py-3 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>
                  {savingArticle
                    ? 'Saving to Cloud Firestore...'
                    : editingArticleId
                    ? 'Update News Article'
                    : articleForm.publicationStatus === 'draft'
                    ? 'Save Story as Draft'
                    : 'Publish Story to Newsroom'}
                </span>
              </button>
            </form>

            {/* RIGHT: NEWS ARTICLES DIRECTORY */}
            <div className="xl:col-span-5 space-y-4">
              <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Published &amp; Draft Dispatches ({filteredArticles.length})
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="relative sm:col-span-3">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search stories..."
                      value={articleSearch}
                      onChange={(e) => setArticleSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                    />
                  </div>
                  <select
                    value={filterCategoryId}
                    onChange={(e) => setFilterCategoryId(e.target.value)}
                    className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  >
                    <option value="all">All Categories</option>
                    {sortedCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filterStatus}
                    onChange={(e) =>
                      setFilterStatus(e.target.value as 'all' | NewsPublicationStatus)
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                  >
                    <option value="all">All Status</option>
                    <option value="published">Published</option>
                    <option value="draft">Drafts</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3 max-h-[920px] overflow-y-auto pr-1">
                {filteredArticles.map((art, idx) => (
                  <div
                    key={art.id}
                    className={`p-4 rounded-2xl border transition-all space-y-3 ${
                      editingArticleId === art.id
                        ? 'bg-blue-50/70 border-[#245BFF]'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {resolveInnovationsImage(art.coverImageUrl, 'education') ? (
                        <img
                          src={resolveInnovationsImage(art.coverImageUrl, 'education')}
                          alt={art.title}
                          className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                          <Newspaper className="w-4 h-4 text-slate-400" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold">
                          <span className="text-[#245BFF] uppercase">{art.categoryName}</span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={
                              art.publicationStatus === 'published'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }
                          >
                            {art.publicationStatus === 'published' ? 'Published' : 'Draft'}
                          </span>
                          {art.isFeatured && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="text-amber-600">Featured Lead</span>
                            </>
                          )}
                        </div>
                        <div className="text-xs font-extrabold text-slate-950 leading-snug line-clamp-2">
                          {art.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {art.publishedAtLabel} · {art.readTimeMinutes} min · {art.authorName}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveArticleOrder(idx, -1)}
                          title="Move up"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === filteredArticles.length - 1}
                          onClick={() => void handleMoveArticleOrder(idx, 1)}
                          title="Move down"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleArticleFeatured(art)}
                          title="Toggle Featured Lead"
                          className={`p-1.5 rounded-lg border cursor-pointer ${
                            art.isFeatured
                              ? 'border-amber-300 bg-amber-50 text-amber-700'
                              : 'border-slate-200 text-slate-500 hover:text-amber-700'
                          }`}
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleArticleStatus(art)}
                          title={
                            art.publicationStatus === 'published'
                              ? 'Move to Draft'
                              : 'Publish Live'
                          }
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          {art.publicationStatus === 'published' ? (
                            <Eye className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                          )}
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewArticle(art)}
                          title="Preview Reader"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#245BFF] cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateArticle(art)}
                          title="Duplicate story"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-[#245BFF] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEditArticle(art)}
                          className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-[#245BFF] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              title: `Delete "${art.title}"?`,
                              message:
                                'This permanently deletes the news story from Firestore and removes it from the public Newsroom page.',
                              confirmLabel: 'Delete Article',
                              onConfirm: async () => {
                                await educationService.deleteNewsArticle(art.id);
                                if (editingArticleId === art.id) setEditingArticleId(null);
                                showNotice(`Deleted "${art.title}".`);
                              },
                            })
                          }
                          title="Delete story"
                          className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUBTAB 2: NEWS CATEGORIES CRUD ================= */}
      {subTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveCategory}
            className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingCatId ? 'Edit News Category' : 'Add News Category'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Categories appear live as filter tabs on the public Newsroom page and composer.
                </p>
              </div>
              {editingCatId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCatId(null);
                    setCatForm({ ...EMPTY_CATEGORY_FORM, sortOrder: sortedCategories.length + 1 });
                  }}
                  className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>

            <div>
              <label className={labelClass}>Category Name *</label>
              <input
                type="text"
                required
                maxLength={60}
                placeholder="e.g. Latest, New Sportech Features, Announcements, Events"
                value={catForm.name}
                onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Desk Description</label>
              <textarea
                rows={3}
                maxLength={260}
                placeholder="Concise subtitle displayed when a reader selects this category..."
                value={catForm.description || ''}
                onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label className={labelClass}>Display Order</label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={catForm.sortOrder}
                  onChange={(e) =>
                    setCatForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 1 }))
                  }
                  className={inputClass}
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={catForm.isActive}
                  onChange={(e) => setCatForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="rounded border-slate-300"
                />
                <span>Visible on Newsroom</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingCat}
              className="w-full py-2.5 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {savingCat
                  ? 'Saving Category...'
                  : editingCatId
                  ? 'Update Category'
                  : 'Create News Category'}
              </span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                News Sections &amp; Categories ({sortedCategories.length})
              </h3>
            </div>

            {sortedCategories.map((cat, idx) => {
              const count = sortedArticles.filter((a) => a.categoryId === cat.id).length;
              return (
                <div
                  key={cat.id}
                  className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    editingCatId === cat.id
                      ? 'bg-blue-50/70 border-[#245BFF]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-950">{cat.name}</span>
                      <span className="text-[11px] text-slate-400">
                        /{cat.slug} · {count} {count === 1 ? 'story' : 'stories'} ·{' '}
                        {cat.isActive ? 'Visible' : 'Hidden'}
                      </span>
                    </div>
                    {cat.description && (
                      <p className="text-xs text-slate-600 line-clamp-2">{cat.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveCatOrder(idx, -1)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sortedCategories.length - 1}
                      onClick={() => void handleMoveCatOrder(idx, 1)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleCatActive(cat)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      {cat.isActive ? (
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStartEditCat(cat)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-[#245BFF] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          title: `Delete category "${cat.name}"?`,
                          message:
                            count > 0
                              ? `${count} article(s) currently reference this category. Reassign them before or after deleting.`
                              : 'This removes the category from the public Newsroom filter strip.',
                          confirmLabel: 'Delete Category',
                          onConfirm: async () => {
                            await educationService.deleteNewsCategory(cat.id);
                            if (editingCatId === cat.id) setEditingCatId(null);
                            showNotice(`Deleted news category "${cat.name}".`);
                          },
                        })
                      }
                      className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ADMIN LIVE PREVIEW MODAL */}
      {previewArticle && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs overflow-y-auto p-4 sm:p-8 flex justify-center items-start"
          onClick={() => setPreviewArticle(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-white rounded-3xl border border-stone-200 shadow-2xl overflow-hidden my-4"
          >
            <div className="px-6 py-4 bg-[#faf8f5] border-b border-stone-200 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-700">
                Editorial Reader Preview · {getNewsTemplateMeta(previewArticle.templateType).label}
              </div>
              <button
                type="button"
                onClick={() => setPreviewArticle(null)}
                className="w-8 h-8 rounded-lg border border-stone-200 bg-white text-slate-600 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 sm:p-10 space-y-6">
              <div className="space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                  {previewArticle.eyebrow || previewArticle.categoryName} ·{' '}
                  {previewArticle.categoryName}
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-950 leading-tight">
                  {previewArticle.title}
                </h2>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  {previewArticle.summary}
                </p>
                <div className="text-xs text-slate-500 pt-2 border-t border-stone-200">
                  <span className="font-bold text-slate-900">{previewArticle.authorName}</span>
                  {previewArticle.authorRole ? ` · ${previewArticle.authorRole}` : ''} ·{' '}
                  {previewArticle.publishedAtLabel} · {previewArticle.readTimeMinutes} min read
                </div>
              </div>
              {resolveInnovationsImage(previewArticle.coverImageUrl, 'education') && (
                <div className="aspect-[16/9] rounded-2xl overflow-hidden bg-slate-900">
                  <img
                    src={resolveInnovationsImage(previewArticle.coverImageUrl, 'education')}
                    alt={previewArticle.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="space-y-4 text-sm sm:text-[15px] text-slate-800 leading-[1.8]">
                {(previewArticle.body || '')
                  .split(/\n\s*\n/)
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .map((p, idx) => (
                    <React.Fragment key={idx}>
                      <p>{p}</p>
                      {idx === 0 && previewArticle.pullQuote && (
                        <blockquote className="border-y border-stone-200 py-5 my-5 text-center font-['Cormorant_Garamond'] text-2xl italic font-semibold text-slate-950">
                          “{previewArticle.pullQuote}”
                        </blockquote>
                      )}
                    </React.Fragment>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialogModal
        isOpen={Boolean(confirmAction)}
        title={confirmAction?.title || ''}
        message={confirmAction?.message || ''}
        confirmLabel={confirmAction?.confirmLabel || 'Confirm'}
        isProcessing={confirmLoading}
        onClose={() => {
          if (!confirmLoading) setConfirmAction(null);
        }}
        onConfirm={async () => {
          if (!confirmAction) return;
          setConfirmLoading(true);
          try {
            await confirmAction.onConfirm();
            setConfirmAction(null);
          } catch (err) {
            reportErr(err, 'Action could not be completed.');
          } finally {
            setConfirmLoading(false);
          }
        }}
      />
    </div>
  );
};
