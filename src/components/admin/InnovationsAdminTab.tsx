import React, { useEffect, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Menu,
  Newspaper,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import {
  InnovationsGallerySlide,
  InnovationsNavActionType,
  InnovationsNavItem,
  InnovationsNavSubItem,
  InnovationsNavSubItemAction,
  InnovationsServiceItem,
  InnovationsServiceStatus,
  InnovationsVisualCard,
  SportechInnovationsPageContent,
} from '../../types';
import { educationService } from '../../services/educationService';
import {
  DEFAULT_INNOVATIONS_PAGE_CONTENT,
  getCachedSiteContent,
  hydrateInnovationsNavItemVisuals,
  resolveInnovationsImage,
} from '../../utils/siteContent';
import { readAndCompressImage } from '../../utils/fileUpload';
import { getReadableErrorMessage } from '../../firebase/errors';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { dispatchRuntimeNotice } from '../../utils/safeHelpers';
import { InnovationsLogoCrudSection } from './InnovationsLogoCrudSection';
import { PartnerLogosAdminTab } from './PartnerLogosAdminTab';
import { SportLogosAdminTab } from './SportLogosAdminTab';
import { ServiceCarouselsAdminTab } from './ServiceCarouselsAdminTab';
import { NewsAdminTab } from './NewsAdminTab';
import { CompanyAdminTab } from './CompanyAdminTab';

interface InnovationsAdminTabProps {
  adminUid?: string;
  isSuperAdmin?: boolean;
  onPreviewLanding?: () => void;
  onPreviewNewsPage?: () => void;
  onPreviewCompanyPage?: () => void;
}

type InnerSubTab =
  | 'nav-crud'
  | 'company-crud'
  | 'news-crud'
  | 'services-crud'
  | 'service-carousels-crud'
  | 'logo-crud'
  | 'partner-logos-crud'
  | 'sport-logos-crud'
  | 'copy-cms';

const EMPTY_NAV_FORM: Omit<InnovationsNavItem, 'id' | 'slug'> & { id?: string; slug?: string } = {
  label: '',
  eyebrow: '',
  headline: '',
  summary: '',
  body: '',
  heroImageUrl: '',
  subItems: [],
  gallerySlides: [],
  visualCards: [],
  ctaLabel: '',
  actionType: 'section',
  targetValue: '',
  sortOrder: 10,
  isActive: true,
};

const EMPTY_SERVICE_FORM: Omit<InnovationsServiceItem, 'id'> & { id?: string } = {
  title: '',
  tagline: '',
  description: '',
  badgeText: '',
  status: 'coming_soon',
  imageUrl: '',
  ctaLabel: '',
  actionType: 'open_details',
  targetUrl: '',
  isFeatured: false,
  sortOrder: 10,
  isActive: true,
};

export const InnovationsAdminTab: React.FC<InnovationsAdminTabProps> = ({
  adminUid,
  isSuperAdmin = false,
  onPreviewLanding,
  onPreviewNewsPage,
  onPreviewCompanyPage,
}) => {
  const [subTab, setSubTab] = useState<InnerSubTab>('nav-crud');
  const [navItems, setNavItems] = useState<InnovationsNavItem[]>([]);
  const [services, setServices] = useState<InnovationsServiceItem[]>([]);
  const [pageContent, setPageContent] = useState<SportechInnovationsPageContent>(
    () => getCachedSiteContent().innovations || DEFAULT_INNOVATIONS_PAGE_CONTENT
  );

  const [navForm, setNavForm] = useState(EMPTY_NAV_FORM);
  const [editingNavId, setEditingNavId] = useState<string | null>(null);
  const [savingNav, setSavingNav] = useState(false);
  const [uploadingNavSlot, setUploadingNavSlot] = useState<string | null>(null);

  const [serviceForm, setServiceForm] = useState(EMPTY_SERVICE_FORM);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [savingService, setSavingService] = useState(false);
  const [uploadingServiceImg, setUploadingServiceImg] = useState(false);

  const [savingCopy, setSavingCopy] = useState(false);
  const [dirtyCopy, setDirtyCopy] = useState(false);
  const [uploadingCopySlot, setUploadingCopySlot] = useState<string | null>(null);

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  useEffect(() => {
    const unsubNav = educationService.subscribeInnovationsNavItems((items) => {
      setNavItems(items.map(hydrateInnovationsNavItemVisuals));
    });
    const unsubSvc = educationService.subscribeInnovationsServices((list) => {
      setServices(list);
    });
    void educationService.getSitePageContent('innovations').then((res) => {
      setPageContent(res);
    });
    return () => {
      unsubNav();
      unsubSvc();
    };
  }, []);

  const showNotice = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 5000);
  };

  const reportErr = (err: unknown, fallback: string) => {
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Sportech Innovations CMS Error',
      message: getReadableErrorMessage(err, fallback),
      userTaskPrompt: 'Verify your Administrator permissions and image sizes, then try again.',
      source: 'InnovationsAdminTab',
      dedupeKey: 'innovations-admin-error',
    });
  };

  // ================= TAB 1: MENU PAGES, CAROUSELS & VISUAL CARDS CRUD =================
  const handleStartEditNav = (item: InnovationsNavItem) => {
    const hydrated = hydrateInnovationsNavItemVisuals(item);
    setEditingNavId(hydrated.id);
    setNavForm({
      ...hydrated,
      subItems: hydrated.subItems ? [...hydrated.subItems] : [],
      gallerySlides: hydrated.gallerySlides ? [...hydrated.gallerySlides] : [],
      visualCards: hydrated.visualCards ? [...hydrated.visualCards] : [],
    });
  };

  const handleSaveNav = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!navForm.label.trim()) return;
    setSavingNav(true);
    try {
      await educationService.saveInnovationsNavItem({
        ...navForm,
        id: editingNavId || undefined,
      });
      setNavForm({ ...EMPTY_NAV_FORM, sortOrder: navItems.length + 1 });
      setEditingNavId(null);
      showNotice(
        editingNavId
          ? 'Standalone menu page & carousel saved.'
          : 'New standalone menu page added to 3-line navigation.'
      );
    } catch (err) {
      reportErr(err, 'Could not save menu page.');
    } finally {
      setSavingNav(false);
    }
  };

  const handleToggleNavActive = async (item: InnovationsNavItem) => {
    try {
      await educationService.saveInnovationsNavItem({
        ...item,
        isActive: !item.isActive,
      });
      showNotice(`"${item.label}" is now ${!item.isActive ? 'visible' : 'hidden'} in the 3-line menu.`);
    } catch (err) {
      reportErr(err, 'Could not toggle menu visibility.');
    }
  };

  const handleMoveNavOrder = async (index: number, delta: -1 | 1) => {
    const sorted = [...navItems].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const current = sorted[index];
    const swap = sorted[targetIdx];
    try {
      await Promise.all([
        educationService.saveInnovationsNavItem({ ...current, sortOrder: targetIdx + 1 }),
        educationService.saveInnovationsNavItem({ ...swap, sortOrder: index + 1 }),
      ]);
      showNotice('Updated menu display order.');
    } catch (err) {
      reportErr(err, 'Could not reorder menu items.');
    }
  };

  const handleUploadNavHero = async (file?: File | null) => {
    if (!file) return;
    setUploadingNavSlot('hero');
    try {
      const uploaded = await readAndCompressImage(file, 880, 0.72);
      setNavForm((prev) => ({ ...prev, heroImageUrl: uploaded.dataUrl }));
    } catch (err) {
      reportErr(err, 'Could not upload page hero image.');
    } finally {
      setUploadingNavSlot(null);
    }
  };

  const handleUploadNavSlideImage = async (slideIndex: number, file?: File | null) => {
    if (!file) return;
    setUploadingNavSlot(`slide-${slideIndex}`);
    try {
      const uploaded = await readAndCompressImage(file, 720, 0.7);
      setNavForm((prev) => ({
        ...prev,
        gallerySlides: (prev.gallerySlides || []).map((s, idx) =>
          idx === slideIndex ? { ...s, imageUrl: uploaded.dataUrl } : s
        ),
      }));
    } catch (err) {
      reportErr(err, 'Could not upload carousel slide image.');
    } finally {
      setUploadingNavSlot(null);
    }
  };

  const handleUploadNavCardImage = async (cardIndex: number, file?: File | null) => {
    if (!file) return;
    setUploadingNavSlot(`card-${cardIndex}`);
    try {
      const uploaded = await readAndCompressImage(file, 640, 0.7);
      setNavForm((prev) => ({
        ...prev,
        visualCards: (prev.visualCards || []).map((c, idx) =>
          idx === cardIndex ? { ...c, imageUrl: uploaded.dataUrl } : c
        ),
      }));
    } catch (err) {
      reportErr(err, 'Could not upload highlight card image.');
    } finally {
      setUploadingNavSlot(null);
    }
  };

  const addNavSlide = () => {
    const newSlide: InnovationsGallerySlide = {
      id: `slide-${Date.now().toString(36)}`,
      title: '',
      caption: '',
      metaLabel: navForm.label || '',
      imageUrl: '',
    };
    setNavForm((prev) => ({
      ...prev,
      gallerySlides: [...(prev.gallerySlides || []), newSlide],
    }));
  };

  const moveNavSlide = (index: number, delta: -1 | 1) => {
    setNavForm((prev) => {
      const list = [...(prev.gallerySlides || [])];
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= list.length) return prev;
      [list[index], list[nextIdx]] = [list[nextIdx], list[index]];
      return { ...prev, gallerySlides: list };
    });
  };

  const addNavSubItem = (preset?: 'education' | 'podcast' | 'shop' | boolean) => {
    const mode = preset === true ? 'education' : preset;
    setNavForm((prev) => {
      const current = prev.subItems || [];
      const newSub: InnovationsNavSubItem =
        mode === 'education'
          ? {
              id: `sub-edu-${Date.now().toString(36)}`,
              label: 'Sportech Education',
              actionType: 'enter_education',
              sortOrder: current.length + 1,
            }
          : mode === 'podcast'
          ? {
              id: `sub-pod-${Date.now().toString(36)}`,
              label: 'Sportech Podcast',
              actionType: 'enter_podcast',
              sortOrder: current.length + 1,
            }
          : mode === 'shop'
          ? {
              id: `sub-shop-${Date.now().toString(36)}`,
              label: 'Sportech Shop',
              actionType: 'enter_shop',
              sortOrder: current.length + 1,
            }
          : {
              id: `sub-${Date.now().toString(36)}`,
              label: 'Overview',
              actionType: 'nav_page',
              targetValue: prev.slug || '',
              sortOrder: current.length + 1,
            };
      return {
        ...prev,
        subItems: [...current, newSub],
      };
    });
  };

  const moveNavSubItem = (index: number, delta: -1 | 1) => {
    setNavForm((prev) => {
      const list = [...(prev.subItems || [])];
      const nextIdx = index + delta;
      if (nextIdx < 0 || nextIdx >= list.length) return prev;
      [list[index], list[nextIdx]] = [list[nextIdx], list[index]];
      return {
        ...prev,
        subItems: list.map((it, idx) => ({ ...it, sortOrder: idx + 1 })),
      };
    });
  };

  const addNavCard = () => {
    const newCard: InnovationsVisualCard = {
      id: `card-${Date.now().toString(36)}`,
      title: '',
      caption: '',
      metricValue: '',
      imageUrl: '',
    };
    setNavForm((prev) => ({
      ...prev,
      visualCards: [...(prev.visualCards || []), newCard],
    }));
  };

  // ================= TAB 2: SERVICES CRUD =================
  const handleStartEditService = (svc: InnovationsServiceItem) => {
    setEditingServiceId(svc.id);
    setServiceForm({ ...svc });
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceForm.title.trim()) return;
    setSavingService(true);
    try {
      await educationService.saveInnovationsService({
        ...serviceForm,
        id: editingServiceId || undefined,
      });
      setServiceForm({ ...EMPTY_SERVICE_FORM, sortOrder: services.length + 1 });
      setEditingServiceId(null);
      showNotice(editingServiceId ? 'Service updated cleanly.' : 'New Sportech Innovations service published.');
    } catch (err) {
      reportErr(err, 'Could not save service item.');
    } finally {
      setSavingService(false);
    }
  };

  const handleUploadServiceImage = async (file?: File | null) => {
    if (!file) return;
    setUploadingServiceImg(true);
    try {
      const uploaded = await readAndCompressImage(file, 820, 0.74);
      setServiceForm((prev) => ({ ...prev, imageUrl: uploaded.dataUrl }));
    } catch (err) {
      reportErr(err, 'Could not process service image upload.');
    } finally {
      setUploadingServiceImg(false);
    }
  };

  // ================= TAB 3: LANDING CAROUSELS & WORDS CMS =================
  const updateCopy = (
    updater: (prev: SportechInnovationsPageContent) => SportechInnovationsPageContent
  ) => {
    setPageContent((prev) => updater(prev));
    setDirtyCopy(true);
  };

  const handleSaveCopy = async () => {
    setSavingCopy(true);
    try {
      const approxBytes = JSON.stringify(pageContent).length;
      if (approxBytes > 900000) {
        throw new Error(
          'Landing page total image payload exceeds ~900 KB. Please switch some uploaded carousel photos to lighter images or presets.'
        );
      }
      const saved = await educationService.saveSitePageContent('innovations', pageContent, adminUid);
      setPageContent(saved);
      setDirtyCopy(false);
      showNotice('Sportech Innovations landing carousels & words saved.');
    } catch (err) {
      reportErr(err, 'Could not save landing page content.');
    } finally {
      setSavingCopy(false);
    }
  };

  const syncSingleHeroPatch = (
    p: SportechInnovationsPageContent,
    patch: {
      heroBackdropUrl?: string;
      heroEyebrow?: string;
      heroTitle?: string;
      heroSubtitle?: string;
    }
  ): SportechInnovationsPageContent => {
    const existingSlides = p.heroSlides || [];
    const baseSlide = existingSlides[0] || {
      id: 'hero-1',
      eyebrow: p.heroEyebrow,
      title: p.heroTitle,
      subtitle: p.heroSubtitle,
      imageUrl: p.heroBackdropUrl,
      ctaText: p.heroPrimaryCtaText || 'Open Sportech Education',
      ctaAction: 'enter_education' as const,
    };
    const nextSlide = {
      ...baseSlide,
      ...(patch.heroBackdropUrl !== undefined ? { imageUrl: patch.heroBackdropUrl } : {}),
      ...(patch.heroEyebrow !== undefined ? { eyebrow: patch.heroEyebrow } : {}),
      ...(patch.heroTitle !== undefined ? { title: patch.heroTitle } : {}),
      ...(patch.heroSubtitle !== undefined ? { subtitle: patch.heroSubtitle } : {}),
    };
    return {
      ...p,
      ...patch,
      heroSlides: [nextSlide, ...existingSlides.slice(1)],
    };
  };

  const handleUploadSingleHeroImg = async (file?: File | null) => {
    if (!file) return;
    setUploadingCopySlot('hero-single');
    try {
      const uploaded = await readAndCompressImage(file, 840, 0.72);
      updateCopy((p) => syncSingleHeroPatch(p, { heroBackdropUrl: uploaded.dataUrl }));
    } catch (err) {
      reportErr(err, 'Could not upload opening hero background image.');
    } finally {
      setUploadingCopySlot(null);
    }
  };

  const handleUploadShowcaseSlideImg = async (idx: number, file?: File | null) => {
    if (!file) return;
    setUploadingCopySlot(`show-${idx}`);
    try {
      const uploaded = await readAndCompressImage(file, 800, 0.72);
      updateCopy((p) => ({
        ...p,
        showcaseSlides: (p.showcaseSlides || []).map((s, sIdx) =>
          sIdx === idx ? { ...s, imageUrl: uploaded.dataUrl } : s
        ),
      }));
    } catch (err) {
      reportErr(err, 'Could not upload showcase slide image.');
    } finally {
      setUploadingCopySlot(null);
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500';
  const labelClass = 'block text-[11px] font-bold text-slate-700 mb-1';

  const sortedNavItems = [...navItems].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  const sortedServices = [...services].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  const showcaseSlides = pageContent.showcaseSlides || [];

  return (
    <div className="space-y-6">
      {/* HEADER BAR */}
      <div className="p-5 sm:p-6 rounded-2xl bg-slate-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-md">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-sm border border-white/75 text-[10px] font-extrabold uppercase tracking-[0.16em]">
              SPORTECH INNOVATIONS
            </span>
            <span className="text-xs text-rose-400 font-bold">Parent Portal &amp; Pages CMS</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold mt-2 text-white">
            3-Line Menu Pages, Visual Carousels &amp; Services CRUD
          </h2>
          <p className="text-xs text-slate-300 mt-1">
            Manage each standalone menu page (Company, Our Services, News, Membership, Join Our Team, Events, Support Us), its gallery carousels, visual cards, and landing slides.
          </p>
        </div>

        {onPreviewLanding && (
          <button
            type="button"
            onClick={onPreviewLanding}
            className="self-start md:self-auto px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Open Sportech Innovations</span>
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
          onClick={() => setSubTab('nav-crud')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'nav-crud'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Menu className="w-3.5 h-3.5" />
          <span>Menu Pages &amp; Carousels ({sortedNavItems.length})</span>
        </button>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setSubTab('company-crud')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              subTab === 'company-crud'
                ? 'bg-slate-950 text-amber-300 shadow-xs'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Company Sub-Tabs CRUD</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubTab('news-crud')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'news-crud'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Newspaper className="w-3.5 h-3.5" />
          <span>News &amp; Categories CRUD</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('services-crud')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'services-crud'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Our Services CRUD ({sortedServices.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('service-carousels-crud')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'service-carousels-crud'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Service Carousels CRUD</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('logo-crud')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'logo-crud'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Logo CRUD</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('partner-logos-crud')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'partner-logos-crud'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Partner Logos CRUD</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('sport-logos-crud')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'sport-logos-crud'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          <span>Sports Logos CRUD</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('copy-cms')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
            subTab === 'copy-cms'
              ? 'bg-slate-950 text-white shadow-xs'
              : 'text-slate-700 hover:bg-white'
          }`}
        >
          <LayoutTemplate className="w-3.5 h-3.5" />
          <span>Landing Carousels &amp; Copy{dirtyCopy ? ' *' : ''}</span>
        </button>
      </div>

      {/* ================= TAB 1: MENU PAGES & PER-PAGE CAROUSELS CRUD ================= */}
      {subTab === 'nav-crud' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: PAGE + CAROUSEL FORM */}
          <form
            onSubmit={handleSaveNav}
            className="xl:col-span-6 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editingNavId ? `Editing Page: ${navForm.label || 'Page'}` : 'Add New Menu Page'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Each menu item renders as its own dedicated visual page with carousels.
                </p>
              </div>
              {editingNavId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingNavId(null);
                    setNavForm({ ...EMPTY_NAV_FORM, sortOrder: sortedNavItems.length + 1 });
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Page / Menu Label *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Company, News"
                  value={navForm.label}
                  onChange={(e) => setNavForm((p) => ({ ...p, label: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Eyebrow</label>
                <input
                  type="text"
                  placeholder="e.g. Parent Group"
                  value={navForm.eyebrow || ''}
                  onChange={(e) => setNavForm((p) => ({ ...p, eyebrow: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Order</label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={navForm.sortOrder}
                  onChange={(e) => setNavForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 1 }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Centered Hero Heading *</label>
                <input
                  type="text"
                  placeholder="Short punchy 3-7 word centered page heading"
                  value={navForm.headline || ''}
                  onChange={(e) => setNavForm((p) => ({ ...p, headline: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Click Behavior</label>
                <select
                  value={navForm.actionType}
                  onChange={(e) =>
                    setNavForm((p) => ({ ...p, actionType: e.target.value as InnovationsNavActionType }))
                  }
                  className={inputClass}
                >
                  <option value="section">Open Dedicated Page</option>
                  <option value="enter_education">Launch Sportech Education</option>
                  <option value="enter_podcast">Launch Sportech Podcast</option>
                  <option value="enter_shop">Launch Sportech Shop</option>
                  <option value="external_url">External URL</option>
                </select>
              </div>
            </div>

            {navForm.actionType === 'external_url' && (
              <div>
                <label className={labelClass}>External URL</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={navForm.targetValue || ''}
                  onChange={(e) => setNavForm((p) => ({ ...p, targetValue: e.target.value }))}
                  className={inputClass}
                />
              </div>
            )}

            <div>
              <label className={labelClass}>Short 1-Line Summary *</label>
              <input
                type="text"
                required
                placeholder="Concise subtitle shown on the page hero and menu card"
                value={navForm.summary}
                onChange={(e) => setNavForm((p) => ({ ...p, summary: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Optional Short Note</label>
              <textarea
                rows={2}
                placeholder="Keep concise (optional short closing note below visuals)"
                value={navForm.body}
                onChange={(e) => setNavForm((p) => ({ ...p, body: e.target.value }))}
                className={inputClass}
              />
            </div>

            {/* DROPDOWN MENU SUB-ITEMS CRUD (CONCISE WORD LIST, NO IMAGES) */}
            <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Menu Sub-Items List ({(navForm.subItems || []).length})
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Clean concise word links shown in the dropdown flyout (no images). Example: "Sportech Education".
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => addNavSubItem('education')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-300 hover:bg-blue-50 text-blue-700 text-[11px] font-bold cursor-pointer"
                  >
                    + Sportech Education
                  </button>
                  <button
                    type="button"
                    onClick={() => addNavSubItem('podcast')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-indigo-300 hover:bg-indigo-50 text-indigo-700 text-[11px] font-bold cursor-pointer"
                  >
                    + Sportech Podcast
                  </button>
                  <button
                    type="button"
                    onClick={() => addNavSubItem('shop')}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-sky-300 hover:bg-sky-50 text-sky-700 text-[11px] font-bold cursor-pointer"
                  >
                    + Sportech Shop
                  </button>
                  <button
                    type="button"
                    onClick={() => addNavSubItem()}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Sub-Item</span>
                  </button>
                </div>
              </div>

              {(navForm.subItems || []).length === 0 && (
                <p className="text-[11px] text-slate-500 italic">
                  No sub-items added yet. Click "+ Add Sub-Item" to add concise word links under {navForm.label || 'this menu item'}.
                </p>
              )}

              <div className="space-y-2">
                {(navForm.subItems || []).map((sub, subIdx) => (
                  <div
                    key={sub.id}
                    className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700">
                        Sub-Item #{subIdx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={subIdx === 0}
                          onClick={() => moveNavSubItem(subIdx, -1)}
                          title="Move up"
                          className="p-1 rounded border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={subIdx === (navForm.subItems || []).length - 1}
                          onClick={() => moveNavSubItem(subIdx, 1)}
                          title="Move down"
                          className="p-1 rounded border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNavForm((p) => ({
                              ...p,
                              subItems: (p.subItems || [])
                                .filter((_, i) => i !== subIdx)
                                .map((it, idx) => ({ ...it, sortOrder: idx + 1 })),
                            }))
                          }
                          title="Delete sub-item"
                          className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Sub-Item Label (concise) *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Sportech Education, Overview"
                          value={sub.label}
                          onChange={(e) =>
                            setNavForm((p) => ({
                              ...p,
                              subItems: (p.subItems || []).map((it, i) =>
                                i === subIdx ? { ...it, label: e.target.value } : it
                              ),
                            }))
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Links To
                        </label>
                        <select
                          value={sub.actionType}
                          onChange={(e) => {
                            const nextAction = e.target.value as InnovationsNavSubItemAction;
                            setNavForm((p) => ({
                              ...p,
                              subItems: (p.subItems || []).map((it, i) =>
                                i === subIdx
                                  ? {
                                      ...it,
                                      actionType: nextAction,
                                      targetValue:
                                        nextAction === 'nav_page'
                                          ? it.targetValue || p.slug || sortedNavItems[0]?.slug || ''
                                          : nextAction === 'external_url'
                                          ? it.targetValue || ''
                                          : undefined,
                                    }
                                  : it
                              ),
                            }));
                          }}
                          className={inputClass}
                        >
                          <option value="enter_education">Sportech Education Landing Page</option>
                          <option value="enter_podcast">Sportech Podcast Landing Page</option>
                          <option value="enter_shop">Sportech Shop Storefront</option>
                          <option value="nav_page">Division Standalone Page</option>
                          <option value="enquiry">Direct Enquiry Modal</option>
                          <option value="external_url">External URL</option>
                        </select>
                      </div>
                    </div>

                    {sub.actionType === 'nav_page' && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          Target Menu Page
                        </label>
                        <select
                          value={sub.targetValue || navForm.slug || ''}
                          onChange={(e) =>
                            setNavForm((p) => ({
                              ...p,
                              subItems: (p.subItems || []).map((it, i) =>
                                i === subIdx ? { ...it, targetValue: e.target.value } : it
                              ),
                            }))
                          }
                          className={inputClass}
                        >
                          {sortedNavItems.map((navPageOption) => (
                            <option key={navPageOption.id} value={navPageOption.slug}>
                              {navPageOption.label} ({navPageOption.slug})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {sub.actionType === 'external_url' && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                          External Destination URL
                        </label>
                        <input
                          type="url"
                          placeholder="https://..."
                          value={sub.targetValue || ''}
                          onChange={(e) =>
                            setNavForm((p) => ({
                              ...p,
                              subItems: (p.subItems || []).map((it, i) =>
                                i === subIdx ? { ...it, targetValue: e.target.value } : it
                              ),
                            }))
                          }
                          className={inputClass}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Single Opening Hero Background Photo */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                    <span>Single Opening Hero Background Photo</span>
                  </span>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Shown once at the top behind the centered page heading (zero overlays/buttons). Works for News, Company, Services &amp; all menu pages.
                  </p>
                </div>
                <label className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 flex items-center gap-1 cursor-pointer shrink-0">
                  <Upload className="w-3 h-3" />
                  <span>{uploadingNavSlot === 'hero' ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleUploadNavHero(e.target.files?.[0])}
                  />
                </label>
              </div>
              <div className="flex items-center gap-3">
                {resolveInnovationsImage(navForm.heroImageUrl, 'hero') ? (
                  <img
                    src={resolveInnovationsImage(navForm.heroImageUrl, 'hero')}
                    alt="Hero preview"
                    className="w-24 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-24 h-14 rounded-lg bg-slate-200 border border-slate-200 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-4 h-4 text-slate-400" />
                  </div>
                )}
                <input
                  type="url"
                  placeholder="Image address"
                  value={(navForm.heroImageUrl || '').startsWith('__DEFAULT_') ? '' : navForm.heroImageUrl || ''}
                  onChange={(e) => setNavForm((p) => ({ ...p, heroImageUrl: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            {/* PER-PAGE VISUAL CAROUSEL SLIDES CRUD */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Page Gallery Carousel Slides ({(navForm.gallerySlides || []).length})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Visual slides shown in the horizontal carousel on this standalone page.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={addNavSlide}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Slide</span>
                </button>
              </div>

              {(navForm.gallerySlides || []).length === 0 && (
                <p className="text-[11px] text-slate-500 italic">
                  No gallery slides yet. Click "Add Slide" to build this page's carousel.
                </p>
              )}

              <div className="space-y-2.5">
                {(navForm.gallerySlides || []).map((slide, sIdx) => (
                  <div
                    key={slide.id}
                    className="p-3 rounded-xl bg-white border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700">Slide #{sIdx + 1}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={sIdx === 0}
                          onClick={() => moveNavSlide(sIdx, -1)}
                          className="p-1 rounded border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={sIdx === (navForm.gallerySlides || []).length - 1}
                          onClick={() => moveNavSlide(sIdx, 1)}
                          className="p-1 rounded border border-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNavForm((p) => ({
                              ...p,
                              gallerySlides: (p.gallerySlides || []).filter((_, i) => i !== sIdx),
                            }))
                          }
                          className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Remove slide"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      {resolveInnovationsImage(slide.imageUrl, 'hero') ? (
                        <img
                          src={resolveInnovationsImage(slide.imageUrl, 'hero')}
                          alt={slide.title}
                          className="w-16 h-11 rounded-md object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-11 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                          <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      )}
                      <input
                        type="url"
                        placeholder="Paste slide image URL or upload"
                        value={(slide.imageUrl || '').startsWith('__DEFAULT_') ? '' : slide.imageUrl || ''}
                        onChange={(e) =>
                          setNavForm((p) => ({
                            ...p,
                            gallerySlides: (p.gallerySlides || []).map((it, i) =>
                              i === sIdx ? { ...it, imageUrl: e.target.value } : it
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                      <label className="px-2.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 shrink-0 cursor-pointer">
                        {uploadingNavSlot === `slide-${sIdx}` ? '...' : 'Upload'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleUploadNavSlideImage(sIdx, e.target.files?.[0])}
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Slide Title"
                        value={slide.title}
                        onChange={(e) =>
                          setNavForm((p) => ({
                            ...p,
                            gallerySlides: (p.gallerySlides || []).map((it, i) =>
                              i === sIdx ? { ...it, title: e.target.value } : it
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                      <input
                        type="text"
                        placeholder="Meta Label (e.g. Kampala · Live)"
                        value={slide.metaLabel || ''}
                        onChange={(e) =>
                          setNavForm((p) => ({
                            ...p,
                            gallerySlides: (p.gallerySlides || []).map((it, i) =>
                              i === sIdx ? { ...it, metaLabel: e.target.value } : it
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="Short 1-line visual caption"
                      value={slide.caption}
                      onChange={(e) =>
                        setNavForm((p) => ({
                          ...p,
                          gallerySlides: (p.gallerySlides || []).map((it, i) =>
                            i === sIdx ? { ...it, caption: e.target.value } : it
                          ),
                        }))
                      }
                      className={inputClass}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Optional CTA Label"
                        value={slide.ctaLabel || ''}
                        onChange={(e) =>
                          setNavForm((p) => ({
                            ...p,
                            gallerySlides: (p.gallerySlides || []).map((it, i) =>
                              i === sIdx ? { ...it, ctaLabel: e.target.value } : it
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                      <select
                        value={slide.ctaAction || ''}
                        onChange={(e) =>
                          setNavForm((p) => ({
                            ...p,
                            gallerySlides: (p.gallerySlides || []).map((it, i) =>
                              i === sIdx
                                ? {
                                    ...it,
                                    ctaAction: (e.target.value || undefined) as InnovationsGallerySlide['ctaAction'],
                                  }
                                : it
                            ),
                          }))
                        }
                        className={inputClass}
                      >
                        <option value="">No CTA Button</option>
                        <option value="enter_education">Open Sportech Education</option>
                        <option value="enter_podcast">Open Sportech Podcast</option>
                        <option value="enter_shop">Open Sportech Shop</option>
                        <option value="signup">Create Free Account</option>
                        <option value="enquiry">Direct Enquiry Modal</option>
                        <option value="external_url">External URL</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* PER-PAGE VISUAL HIGHLIGHT CARDS CRUD */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    Visual Highlight Cards ({(navForm.visualCards || []).length})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Compact visual stat/photo cards displayed below the carousel.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={addNavCard}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Card</span>
                </button>
              </div>

              <div className="space-y-2">
                {(navForm.visualCards || []).map((card, cIdx) => (
                  <div
                    key={card.id}
                    className="p-3 rounded-xl bg-white border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700">Card #{cIdx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setNavForm((p) => ({
                            ...p,
                            visualCards: (p.visualCards || []).filter((_, i) => i !== cIdx),
                          }))
                        }
                        className="p-1 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                        title="Remove card"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      {resolveInnovationsImage(card.imageUrl, 'education') ? (
                        <img
                          src={resolveInnovationsImage(card.imageUrl, 'education')}
                          alt={card.title}
                          className="w-14 h-10 rounded-md object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-10 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                          <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                        </div>
                      )}
                      <input
                        type="url"
                        placeholder="Paste card image URL or upload"
                        value={(card.imageUrl || '').startsWith('__DEFAULT_') ? '' : card.imageUrl || ''}
                        onChange={(e) =>
                          setNavForm((p) => ({
                            ...p,
                            visualCards: (p.visualCards || []).map((it, i) =>
                              i === cIdx ? { ...it, imageUrl: e.target.value } : it
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                      <label className="px-2.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 shrink-0 cursor-pointer">
                        {uploadingNavSlot === `card-${cIdx}` ? '...' : 'Upload'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => void handleUploadNavCardImage(cIdx, e.target.files?.[0])}
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        placeholder="Metric (e.g. 04, Live)"
                        value={card.metricValue || ''}
                        onChange={(e) =>
                          setNavForm((p) => ({
                            ...p,
                            visualCards: (p.visualCards || []).map((it, i) =>
                              i === cIdx ? { ...it, metricValue: e.target.value } : it
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                      <input
                        type="text"
                        placeholder="Card Title"
                        value={card.title}
                        onChange={(e) =>
                          setNavForm((p) => ({
                            ...p,
                            visualCards: (p.visualCards || []).map((it, i) =>
                              i === cIdx ? { ...it, title: e.target.value } : it
                            ),
                          }))
                        }
                        className={`sm:col-span-2 ${inputClass}`}
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="Short 1-line caption"
                      value={card.caption}
                      onChange={(e) =>
                        setNavForm((p) => ({
                          ...p,
                          visualCards: (p.visualCards || []).map((it, i) =>
                            i === cIdx ? { ...it, caption: e.target.value } : it
                          ),
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className={labelClass}>Page Primary CTA Label</label>
                <input
                  type="text"
                  placeholder="e.g. Open Sportech Education"
                  value={navForm.ctaLabel || ''}
                  onChange={(e) => setNavForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={navForm.isActive}
                  onChange={(e) => setNavForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="rounded border-slate-300"
                />
                <span>Visible in 3-line menu</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingNav}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {editingNavId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {savingNav
                  ? 'Saving Page...'
                  : editingNavId
                  ? 'Save Page & Carousel Updates'
                  : 'Create Standalone Menu Page'}
              </span>
            </button>
          </form>

          {/* RIGHT: EXISTING MENU PAGES */}
          <div className="xl:col-span-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-4 rounded-2xl border border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  3-Line Navigation Pages ({sortedNavItems.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Click Edit on any page to customize its hero photo, carousel slides, and visual cards.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {sortedNavItems.map((item, idx) => {
                const thumb = resolveInnovationsImage(item.heroImageUrl, 'hero');
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl border bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all ${
                      item.isActive ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.label}
                          className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                          <ImageIcon className="w-4 h-4 text-slate-400" />
                        </div>
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-bold text-slate-500 tabular-nums">
                            #{idx + 1}
                          </span>
                          <span className="text-sm font-bold text-slate-900">{item.label}</span>
                          <span className="text-[10px] font-semibold text-blue-700">
                            · {(item.subItems || []).length} sub-items · {(item.gallerySlides || []).length} slides · {(item.visualCards || []).length} cards
                          </span>
                          {!item.isActive && (
                            <span className="text-[10px] font-semibold text-amber-700">
                              · Hidden
                            </span>
                          )}
                        </div>
                        <ReadMore lines={1} className="text-xs text-slate-500">{item.summary}</ReadMore>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveNavOrder(idx, -1)}
                        title="Move up"
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sortedNavItems.length - 1}
                        onClick={() => void handleMoveNavOrder(idx, 1)}
                        title="Move down"
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-30 cursor-pointer"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleNavActive(item)}
                        title={item.isActive ? 'Hide from menu' : 'Show in menu'}
                        className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                      >
                        {item.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartEditNav(item)}
                        title="Edit page & carousels"
                        className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({
                            title: `Delete "${item.label}"?`,
                            message: 'This removes the page from the Sportech Innovations 3-line menu.',
                            confirmLabel: 'Delete Page',
                            onConfirm: async () => {
                              await educationService.deleteInnovationsNavItem(item.id);
                              if (editingNavId === item.id) {
                                setEditingNavId(null);
                                setNavForm(EMPTY_NAV_FORM);
                              }
                              showNotice(`Deleted "${item.label}".`);
                            },
                          })
                        }
                        title="Delete menu page"
                        className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: OUR SERVICES CRUD ================= */}
      {subTab === 'services-crud' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveService}
            className="lg:col-span-5 p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {editingServiceId ? 'Edit Service' : 'Add New Service'}
              </h3>
              {editingServiceId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingServiceId(null);
                    setServiceForm({ ...EMPTY_SERVICE_FORM, sortOrder: sortedServices.length + 1 });
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Service Name *</label>
                <input
                  type="text"
                  required
                  value={serviceForm.title}
                  onChange={(e) => setServiceForm((p) => ({ ...p, title: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Badge Label *</label>
                <input
                  type="text"
                  required
                  value={serviceForm.badgeText}
                  onChange={(e) => setServiceForm((p) => ({ ...p, badgeText: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Short Tagline *</label>
              <input
                type="text"
                required
                value={serviceForm.tagline}
                onChange={(e) => setServiceForm((p) => ({ ...p, tagline: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Concise Caption *</label>
              <textarea
                rows={2}
                required
                value={serviceForm.description}
                onChange={(e) => setServiceForm((p) => ({ ...p, description: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelClass}>Status</label>
                <select
                  value={serviceForm.status}
                  onChange={(e) =>
                    setServiceForm((p) => ({ ...p, status: e.target.value as InnovationsServiceStatus }))
                  }
                  className={inputClass}
                >
                  <option value="live">Live (In Login/Signup Chooser)</option>
                  <option value="beta">Beta</option>
                  <option value="coming_soon">Coming Soon</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Click Action</label>
                <select
                  value={serviceForm.actionType}
                  onChange={(e) =>
                    setServiceForm((p) => ({
                      ...p,
                      actionType: e.target.value as 'enter_education' | 'enter_podcast' | 'enter_shop' | 'open_details' | 'external_url',
                    }))
                  }
                  className={inputClass}
                >
                  <option value="enter_education">Open Sportech Education</option>
                  <option value="enter_podcast">Open Sportech Podcast</option>
                  <option value="enter_shop">Open Sportech Shop</option>
                  <option value="open_details">Open Service Preview</option>
                  <option value="external_url">External URL</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Order</label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={serviceForm.sortOrder}
                  onChange={(e) => setServiceForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 1 }))}
                  className={inputClass}
                />
              </div>
            </div>

            {serviceForm.actionType === 'external_url' && (
              <div>
                <label className={labelClass}>External Service URL</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={serviceForm.targetUrl || ''}
                  onChange={(e) => setServiceForm((p) => ({ ...p, targetUrl: e.target.value }))}
                  className={inputClass}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Button Text *</label>
                <input
                  type="text"
                  required
                  value={serviceForm.ctaLabel}
                  onChange={(e) => setServiceForm((p) => ({ ...p, ctaLabel: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Cover Image URL</label>
                <input
                  type="url"
                  placeholder="Paste cover image URL or upload"
                  value={(serviceForm.imageUrl || '').startsWith('__DEFAULT_') ? '' : serviceForm.imageUrl || ''}
                  onChange={(e) => setServiceForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-slate-300 hover:border-blue-500 text-xs font-semibold text-slate-700 cursor-pointer bg-slate-50">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingServiceImg ? 'Uploading...' : 'Or Upload Custom Cover'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleUploadServiceImage(e.target.files?.[0])}
                />
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={serviceForm.isActive}
                  onChange={(e) => setServiceForm((p) => ({ ...p, isActive: e.target.checked }))}
                />
                <span>Visible</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingService}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {editingServiceId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{savingService ? 'Saving...' : editingServiceId ? 'Save Service' : 'Add Service'}</span>
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {sortedServices.map((svc) => {
              const thumb = resolveInnovationsImage(
                svc.imageUrl || '',
                svc.actionType === 'enter_education' ? 'education' : 'hero'
              );
              return (
                <div
                  key={svc.id}
                  className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={svc.title}
                        className="w-20 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-20 h-14 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                        <Layers className="w-5 h-5 text-slate-400" />
                      </div>
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 min-w-0 wrap-break-word">{svc.title}</span>
                        <span className="text-[10px] font-bold text-rose-700">· {svc.badgeText}</span>
                      </div>
                      <p className="text-xs text-slate-500 min-w-0 wrap-break-word">{svc.tagline}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEditService(svc)}
                      className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          title: `Delete "${svc.title}"?`,
                          message: 'This removes the service card from Sportech Innovations.',
                          confirmLabel: 'Delete Service',
                          onConfirm: async () => {
                            await educationService.deleteInnovationsService(svc.id);
                            showNotice(`Deleted "${svc.title}".`);
                          },
                        })
                      }
                      className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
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

      {/* ================= TAB 3: LANDING HERO CAROUSEL, SHOWCASE CAROUSEL & WORDS ================= */}
      {subTab === 'copy-cms' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200">
            <p className="text-xs text-slate-600">
              Manage the landing page Hero Visual Carousel, Multi-Device Carousel, rectangular worded logo, and concise copy.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setConfirmAction({
                    title: 'Clear Landing Carousels & Words?',
                    message: 'This clears custom hero slides, showcase slides, and copy back to a blank state.',
                    confirmLabel: 'Clear Landing Copy',
                    onConfirm: async () => {
                      const reset = await educationService.resetSitePageContent('innovations', adminUid);
                      setPageContent(reset);
                      setDirtyCopy(false);
                      showNotice('Cleared Sportech Innovations landing carousels and copy.');
                    },
                  })
                }
                className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Landing Copy</span>
              </button>
              <button
                type="button"
                disabled={savingCopy}
                onClick={() => void handleSaveCopy()}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingCopy ? 'Publishing...' : 'Publish Changes'}</span>
              </button>
            </div>
          </div>

          {/* SINGLE OPENING HERO IMAGE & CENTERED HEADING */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Single Opening Hero Image &amp; Centered Heading
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Displays ONE clear static background photograph with the centered page heading introducing Sportech Innovations (zero rotating slides or overlaid buttons). To edit the hero for News, Company, or Services, use the Menu Pages &amp; Carousels tab.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-5 space-y-2.5">
                <div className="aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 bg-slate-900 flex items-center justify-center">
                  {resolveInnovationsImage(pageContent.heroBackdropUrl, 'hero') ? (
                    <img
                      src={resolveInnovationsImage(pageContent.heroBackdropUrl, 'hero')}
                      alt={pageContent.heroTitle || 'Sportech Innovations'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-7 h-7 text-slate-500" />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    placeholder="Paste hero backdrop URL or upload"
                    value={(pageContent.heroBackdropUrl || '').startsWith('__DEFAULT_') ? '' : pageContent.heroBackdropUrl || ''}
                    onChange={(e) =>
                      updateCopy((p) => syncSingleHeroPatch(p, { heroBackdropUrl: e.target.value }))
                    }
                    className={inputClass}
                  />
                  <label className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 shrink-0 cursor-pointer flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingCopySlot === 'hero-single' ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadSingleHeroImg(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-3">
                <div>
                  <label className={labelClass}>Centered Hero Eyebrow</label>
                  <input
                    type="text"
                    placeholder="e.g. SPORTECH INNOVATIONS"
                    value={pageContent.heroEyebrow}
                    onChange={(e) =>
                      updateCopy((p) => syncSingleHeroPatch(p, { heroEyebrow: e.target.value }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Centered Hero Heading *</label>
                  <input
                    type="text"
                    placeholder="e.g. Sportech Innovations"
                    value={pageContent.heroTitle}
                    onChange={(e) =>
                      updateCopy((p) => syncSingleHeroPatch(p, { heroTitle: e.target.value }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Short 1-Line Subtitle</label>
                  <textarea
                    rows={2}
                    placeholder="Concise introduction shown centered under the page heading"
                    value={pageContent.heroSubtitle}
                    onChange={(e) =>
                      updateCopy((p) => syncSingleHeroPatch(p, { heroSubtitle: e.target.value }))
                    }
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* MULTI-DEVICE SHOWCASE CAROUSEL + NAVBAR LOGO/FOOTER */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Showcase Frame Carousel ({showcaseSlides.length})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    updateCopy((p) => ({
                      ...p,
                      showcaseSlides: [
                        ...(p.showcaseSlides || showcaseSlides),
                        {
                          id: `show-${Date.now().toString(36)}`,
                          title: '',
                          caption: '',
                          metaLabel: '',
                          imageUrl: '',
                        },
                      ],
                    }))
                  }
                  className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Frame</span>
                </button>
              </div>
              {showcaseSlides.map((s, idx) => (
                <div key={s.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600">Frame #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCopy((p) => ({
                          ...p,
                          showcaseSlides: (p.showcaseSlides || showcaseSlides).filter(
                            (_, i) => i !== idx
                          ),
                        }))
                      }
                      className="text-red-600 cursor-pointer"
                      title="Remove frame"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    {resolveInnovationsImage(s.imageUrl, 'devices') ? (
                      <img
                        src={resolveInnovationsImage(s.imageUrl, 'devices')}
                        alt={s.title}
                        className="w-16 h-10 rounded-md object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-10 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                        <ImageIcon className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                    )}
                    <input
                      type="url"
                      placeholder="Paste frame image URL or upload"
                      value={(s.imageUrl || '').startsWith('__DEFAULT_') ? '' : s.imageUrl || ''}
                      onChange={(e) =>
                        updateCopy((p) => ({
                          ...p,
                          showcaseSlides: (p.showcaseSlides || showcaseSlides).map((it, i) =>
                            i === idx ? { ...it, imageUrl: e.target.value } : it
                          ),
                        }))
                      }
                      className={inputClass}
                    />
                    <label className="px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-700 shrink-0 cursor-pointer">
                      {uploadingCopySlot === `show-${idx}` ? '...' : 'Upload'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleUploadShowcaseSlideImg(idx, e.target.files?.[0])}
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    placeholder="Frame Title"
                    value={s.title}
                    onChange={(e) =>
                      updateCopy((p) => ({
                        ...p,
                        showcaseSlides: (p.showcaseSlides || showcaseSlides).map((it, i) =>
                          i === idx ? { ...it, title: e.target.value } : it
                        ),
                      }))
                    }
                    className={inputClass}
                  />
                  <input
                    type="text"
                    placeholder="Short Caption"
                    value={s.caption}
                    onChange={(e) =>
                      updateCopy((p) => ({
                        ...p,
                        showcaseSlides: (p.showcaseSlides || showcaseSlides).map((it, i) =>
                          i === idx ? { ...it, caption: e.target.value } : it
                        ),
                      }))
                    }
                    className={inputClass}
                  />
                </div>
              ))}
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Navigation Actions, Headings &amp; Footer
                </h3>
                <button
                  type="button"
                  onClick={() => setSubTab('logo-crud')}
                  className="text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  Open Rectangular Logo CRUD &rarr;
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Log In Word Link</label>
                  <input
                    type="text"
                    value={pageContent.loginLinkText}
                    onChange={(e) => updateCopy((p) => ({ ...p, loginLinkText: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Sign Up Button</label>
                  <input
                    type="text"
                    value={pageContent.signupButtonText}
                    onChange={(e) => updateCopy((p) => ({ ...p, signupButtonText: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className={labelClass}>Services Section Title</label>
                  <input
                    type="text"
                    value={pageContent.servicesSectionTitle}
                    onChange={(e) => updateCopy((p) => ({ ...p, servicesSectionTitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Pages Section Title</label>
                  <input
                    type="text"
                    value={pageContent.sectionsHubTitle}
                    onChange={(e) => updateCopy((p) => ({ ...p, sectionsHubTitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>Bottom CTA Headline</label>
                <input
                  type="text"
                  value={pageContent.bottomCtaTitle}
                  onChange={(e) => updateCopy((p) => ({ ...p, bottomCtaTitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Footer Email</label>
                  <input
                    type="email"
                    value={pageContent.footerContactEmail}
                    onChange={(e) => updateCopy((p) => ({ ...p, footerContactEmail: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Footer Location</label>
                  <input
                    type="text"
                    value={pageContent.footerLocation}
                    onChange={(e) => updateCopy((p) => ({ ...p, footerLocation: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 4: SPORTECH INNOVATIONS RECTANGULAR LOGO CRUD ================= */}
      {subTab === 'logo-crud' && <InnovationsLogoCrudSection />}

      {/* ================= TAB 5: PARTNER LOGOS CRUD ================= */}
      {subTab === 'partner-logos-crud' && <PartnerLogosAdminTab />}

      {/* ================= TAB 6: SPORTS LOGOS CRUD ================= */}
      {subTab === 'sport-logos-crud' && <SportLogosAdminTab />}

      {/* ================= TAB 7: PER-SERVICE CAROUSELS CRUD ================= */}
      {subTab === 'service-carousels-crud' && (
        <ServiceCarouselsAdminTab
          adminUid={adminUid}
          onPreviewInnovations={onPreviewLanding}
        />
      )}

      {/* ================= TAB 8: NEWSROOM & CATEGORIES CRUD ================= */}
      {subTab === 'news-crud' && (
        <NewsAdminTab
          adminUid={adminUid}
          onPreviewNewsPage={onPreviewNewsPage || onPreviewLanding}
        />
      )}

      {/* ================= TAB 9: SUPER ADMIN COMPANY SUB-TABS & ENTRIES CRUD ================= */}
      {isSuperAdmin && subTab === 'company-crud' && (
        <CompanyAdminTab
          isSuperAdmin={isSuperAdmin}
          adminUid={adminUid}
          onPreviewCompanyPage={onPreviewCompanyPage || onPreviewLanding}
        />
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
