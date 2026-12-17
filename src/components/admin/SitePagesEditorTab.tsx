import React, { useEffect, useState } from 'react';
import {
  LayoutTemplate,
  Home,
  Info,
  Mail,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  CheckCircle2,
  Upload,
  Sparkles,
  Image as ImageIcon,
} from 'lucide-react';
import {
  AcademyHeroContent,
  AboutUsPageContent,
  BillboardSlideContent,
  ContactUsPageContent,
  HomePageContent,
  ServiceId,
  SitePageContentMap,
  SitePageId,
} from '../../types';
import { educationService } from '../../services/educationService';
import {
  DEFAULT_HOME_PAGE_CONTENT,
  getCachedSiteContent,
  resolveInnovationsImage,
} from '../../utils/siteContent';
import { readAndCompressImage } from '../../utils/fileUpload';
import { getReadableErrorMessage } from '../../firebase/errors';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { dispatchRuntimeNotice } from '../../utils/safeHelpers';

interface SitePagesEditorTabProps {
  adminUid?: string;
  onOpenPage?: (view: string) => void;
}

const BADGE_COLOR_PRESETS = [
  { label: 'Blue (White Text)', value: 'bg-blue-600 text-white' },
  { label: 'Cyan (Dark Text)', value: 'bg-cyan-500 text-slate-950 font-black' },
  { label: 'Indigo (White Text)', value: 'bg-indigo-600 text-white' },
  { label: 'Amber (Dark Text)', value: 'bg-amber-500 text-slate-950 font-black' },
  { label: 'Emerald (White Text)', value: 'bg-emerald-600 text-white' },
  { label: 'Slate (White Text)', value: 'bg-slate-700 text-white' },
];

export const SitePagesEditorTab: React.FC<SitePagesEditorTabProps> = ({
  adminUid,
  onOpenPage,
}) => {
  const [activePage, setActivePage] = useState<SitePageId>('home');
  const [content, setContent] = useState<SitePageContentMap>(() => getCachedSiteContent());
  const [dirtyPages, setDirtyPages] = useState<Record<SitePageId, boolean>>({
    home: false,
    about: false,
    contact: false,
    innovations: false,
    podcast: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingSlideId, setUploadingSlideId] = useState<string | null>(null);
  const [uploadingHeroKey, setUploadingHeroKey] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    if (!errorMsg) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Site Page Editor Error',
      message: errorMsg,
      userTaskPrompt: 'Review your page content changes or image file format and try saving again.',
      source: 'SitePagesEditorTab',
      dedupeKey: 'site-pages-editor-error',
    });
    setErrorMsg(null);
  }, [errorMsg]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    educationService
      .getAllSitePagesContent()
      .then((res) => {
        if (active) setContent(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const markDirty = (pageId: SitePageId) => {
    setDirtyPages((prev) => ({ ...prev, [pageId]: true }));
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const updateHome = (updater: (prev: HomePageContent) => HomePageContent) => {
    setContent((prev) => ({ ...prev, home: updater(prev.home) }));
    markDirty('home');
  };

  const updateAbout = (updater: (prev: AboutUsPageContent) => AboutUsPageContent) => {
    setContent((prev) => ({ ...prev, about: updater(prev.about) }));
    markDirty('about');
  };

  const updateContact = (updater: (prev: ContactUsPageContent) => ContactUsPageContent) => {
    setContent((prev) => ({ ...prev, contact: updater(prev.contact) }));
    markDirty('contact');
  };

  const handleSaveCurrentPage = async () => {
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const saved = await educationService.saveSitePageContent(
        activePage,
        content[activePage],
        adminUid
      );
      setContent((prev) => ({ ...prev, [activePage]: saved }));
      setDirtyPages((prev) => ({ ...prev, [activePage]: false }));
      const label = activePage === 'home' ? 'Home Page' : activePage === 'about' ? 'About Us Page' : 'Contact Us Page';
      setSuccessMsg(`${label} changes saved cleanly to Cloud Firestore and published live.`);
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to save page changes. Please check your connection and Admin permissions.'));
    } finally {
      setSaving(false);
    }
  };

  const handleResetCurrentPage = async () => {
    setResetting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const resetData = await educationService.resetSitePageContent(activePage, adminUid);
      setContent((prev) => ({ ...prev, [activePage]: resetData }));
      setDirtyPages((prev) => ({ ...prev, [activePage]: false }));
      setResetConfirmOpen(false);
      const label = activePage === 'home' ? 'Home Page' : activePage === 'about' ? 'About Us Page' : 'Contact Us Page';
      setSuccessMsg(`${label} cleared to blank state.`);
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Unable to clear page content.'));
      setResetConfirmOpen(false);
    } finally {
      setResetting(false);
    }
  };

  const handleSlideImageUpload = async (slideIndex: number, slideId: string, file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please choose a valid image file (JPG, PNG, WEBP, or SVG).');
      return;
    }
    setUploadingSlideId(slideId);
    setErrorMsg(null);
    try {
      const compressed = await readAndCompressImage(file, 960, 0.78);
      updateHome((prev) => ({
        ...prev,
        billboardSlides: prev.billboardSlides.map((s, i) =>
          i === slideIndex ? { ...s, imageSrc: compressed.dataUrl } : s
        ),
      }));
    } catch {
      setErrorMsg('Could not process that image file. Try a smaller image or paste an image URL.');
    } finally {
      setUploadingSlideId(null);
    }
  };

  const handleHeroBackdropUpload = async (
    target: 'home' | 'about' | 'contact' | ServiceId,
    file: File
  ) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please choose a valid image file (JPG, PNG, WEBP, or SVG).');
      return;
    }
    setUploadingHeroKey(target);
    setErrorMsg(null);
    try {
      const compressed = await readAndCompressImage(file, 880, 0.75);
      if (target === 'home') {
        updateHome((prev) => ({ ...prev, heroBackdropUrl: compressed.dataUrl }));
      } else if (target === 'about') {
        updateAbout((prev) => ({ ...prev, heroImageUrl: compressed.dataUrl }));
      } else if (target === 'contact') {
        updateContact((prev) => ({ ...prev, heroImageUrl: compressed.dataUrl }));
      } else {
        updateHome((prev) => {
          const emptyHero: AcademyHeroContent = { eyebrow: '', title: '', subtitle: '', imageUrl: '' };
          const defaults = DEFAULT_HOME_PAGE_CONTENT.academyHeroes;
          const existing = prev.academyHeroes;
          const base = existing?.[target] || defaults?.[target] || emptyHero;
          const updated: Record<ServiceId, AcademyHeroContent> = {
            'code-academy': existing?.['code-academy'] || defaults?.['code-academy'] || emptyHero,
            'athlete-education': existing?.['athlete-education'] || defaults?.['athlete-education'] || emptyHero,
            'coach-education': existing?.['coach-education'] || defaults?.['coach-education'] || emptyHero,
            'referees-academy': existing?.['referees-academy'] || defaults?.['referees-academy'] || emptyHero,
          };
          updated[target] = { ...base, imageUrl: compressed.dataUrl };
          return {
            ...prev,
            academyHeroes: updated,
          };
        });
      }
    } catch {
      setErrorMsg('Could not process that hero background image. Try a smaller file.');
    } finally {
      setUploadingHeroKey(null);
    }
  };

  const addBillboardSlide = () => {
    const newSlide: BillboardSlideContent = {
      id: `ad-custom-${Date.now()}`,
      dropTag: '',
      badgeLabel: '',
      badgeColorClass: 'bg-blue-600 text-white',
      titleLine1: '',
      titleLine2: '',
      kicker: '',
      pillButtonText: '',
      pillButtonPrice: '',
      termsText: '',
      exploreLinkText: 'Explore',
      targetService: 'code-academy',
      dispatchFooter: '',
      imageSrc: '',
      certificationBadge: {
        icon: 'trophy',
        title: '',
        subtitle: '',
      },
    };
    updateHome((prev) => ({
      ...prev,
      billboardSlides: [...prev.billboardSlides, newSlide],
    }));
  };

  const moveSlide = (idx: number, dir: -1 | 1) => {
    updateHome((prev) => {
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.billboardSlides.length) return prev;
      const arr = [...prev.billboardSlides];
      [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
      return { ...prev, billboardSlides: arr };
    });
  };

  const removeSlide = (idx: number) => {
    updateHome((prev) => ({
      ...prev,
      billboardSlides: prev.billboardSlides.filter((_, i) => i !== idx),
    }));
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600';
  const labelClass = 'block text-[11px] font-bold text-slate-700 mb-1';

  const currentViewTarget =
    activePage === 'home' ? 'gateway' : activePage === 'about' ? 'about' : 'contact';

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <LayoutTemplate className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold text-slate-900 font-['Space_Grotesk']">
                Public Site Pages Editor (CMS)
              </h2>
              {dirtyPages[activePage] && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  Unsaved Changes
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed max-w-2xl">
              Edit headlines, billboard slides, academy cards, tuition guidance, campus contact details, and banners across the <strong>Home</strong>, <strong>About Us</strong>, and <strong>Contact Us</strong> pages directly from the Admin Panel.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenPage && (
            <button
              type="button"
              onClick={() => onOpenPage(currentViewTarget)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs flex items-center gap-1.5 border border-slate-300 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View Live Page</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            disabled={saving || resetting}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 font-semibold text-xs flex items-center gap-1.5 border border-rose-200 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Clear Page Content</span>
          </button>
          <button
            type="button"
            onClick={handleSaveCurrentPage}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving to Cloud...' : 'Save & Publish Page'}</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">{successMsg}</span>
        </div>
      )}

      {/* Page Selector Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-2xs">
        {[
          { id: 'home' as SitePageId, label: 'Home Page', icon: Home },
          { id: 'about' as SitePageId, label: 'About Us Page', icon: Info },
          { id: 'contact' as SitePageId, label: 'Contact Us Page', icon: Mail },
        ].map((tab) => {
          const Icon = tab.icon;
          const isSelected = activePage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActivePage(tab.id);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {dirtyPages[tab.id] && (
                <span className={`w-2 h-2 rounded-full ${isSelected ? 'bg-amber-300' : 'bg-amber-500'}`} />
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="p-12 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-500">
          Loading latest page content from Cloud Firestore...
        </div>
      ) : null}

      {/* ===================== 1. HOME PAGE EDITOR ===================== */}
      {activePage === 'home' && (
        <div className="space-y-6">
          {/* 0. Single Opening Hero Banner (Sportech Education) */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-blue-600" />
                <span>Opening Hero Banner (Single Photo &amp; Centered Heading)</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Displays ONE clear static opening photograph behind the centered heading at the top of Sportech Education (zero buttons on image).
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              <div className="lg:col-span-5 space-y-2.5">
                <div className="aspect-[16/9] rounded-xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center">
                  {resolveInnovationsImage(content.home.heroBackdropUrl, 'education') ? (
                    <img
                      src={resolveInnovationsImage(content.home.heroBackdropUrl, 'education')}
                      alt="Sportech Education Hero Preview"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-7 h-7 text-slate-500" />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    placeholder="Paste hero image URL or upload"
                    value={(content.home.heroBackdropUrl || '').startsWith('__DEFAULT_') ? '' : content.home.heroBackdropUrl || ''}
                    onChange={(e) => updateHome((p) => ({ ...p, heroBackdropUrl: e.target.value }))}
                    className={inputClass}
                  />
                  <label className="px-3 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingHeroKey === 'home' ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleHeroBackdropUpload('home', f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              <div className="lg:col-span-7 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Centered Hero Eyebrow</label>
                    <input
                      type="text"
                      value={content.home.heroEyebrow || ''}
                      onChange={(e) => updateHome((p) => ({ ...p, heroEyebrow: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Centered Hero Heading *</label>
                    <input
                      type="text"
                      value={content.home.heroTitle || ''}
                      onChange={(e) => updateHome((p) => ({ ...p, heroTitle: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelClass}>Short Hero Subtitle</label>
                  <textarea
                    rows={2}
                    value={content.home.heroSubtitle || ''}
                    onChange={(e) => updateHome((p) => ({ ...p, heroSubtitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 0B. Four Academies Single Opening Hero Banners */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk']">
                Four Academies Opening Hero Banners (Code · Athlete · Coaches · Referees)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Each academy landing page opens with ONE static background image and centered heading edited below.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['code-academy', 'athlete-education', 'coach-education', 'referees-academy'] as ServiceId[]).map(
                (srv) => {
                  const emptyHero: AcademyHeroContent = { eyebrow: '', title: '', subtitle: '', imageUrl: '' };
                  const defaultHero = DEFAULT_HOME_PAGE_CONTENT.academyHeroes?.[srv] || emptyHero;
                  const hero = content.home.academyHeroes?.[srv] || defaultHero;
                  const activeImg = hero.imageUrl || '';
                  const resolvedActiveImg = resolveInnovationsImage(activeImg, 'education');

                  const patchHero = (patch: Partial<AcademyHeroContent>) => {
                    updateHome((p) => {
                      const defaults = DEFAULT_HOME_PAGE_CONTENT.academyHeroes;
                      const existing = p.academyHeroes;
                      const updated: Record<ServiceId, AcademyHeroContent> = {
                        'code-academy': existing?.['code-academy'] || defaults?.['code-academy'] || emptyHero,
                        'athlete-education':
                          existing?.['athlete-education'] || defaults?.['athlete-education'] || emptyHero,
                        'coach-education':
                          existing?.['coach-education'] || defaults?.['coach-education'] || emptyHero,
                        'referees-academy':
                          existing?.['referees-academy'] || defaults?.['referees-academy'] || emptyHero,
                      };
                      updated[srv] = {
                        ...updated[srv],
                        ...patch,
                      };
                      return {
                        ...p,
                        academyHeroes: updated,
                      };
                    });
                  };

                  return (
                    <div
                      key={srv}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                    >
                      <div className="text-[11px] font-black uppercase tracking-wider text-blue-700">
                        {srv.replace('-', ' ')} Opening Hero
                      </div>
                      <div className="flex items-center gap-2.5">
                        {resolvedActiveImg ? (
                          <img
                            src={resolvedActiveImg}
                            alt={hero.title}
                            className="w-20 h-12 rounded-lg object-cover border border-slate-300 shrink-0"
                          />
                        ) : (
                          <div className="w-20 h-12 rounded-lg bg-slate-200 border border-slate-300 flex items-center justify-center shrink-0">
                            <ImageIcon className="w-4 h-4 text-slate-400" />
                          </div>
                        )}
                        <input
                          type="url"
                          placeholder="Paste hero image URL or upload"
                          value={activeImg.startsWith('__DEFAULT_') ? '' : activeImg}
                          onChange={(e) => patchHero({ imageUrl: e.target.value })}
                          className={inputClass}
                        />
                        <label className="px-2.5 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[11px] flex items-center gap-1 cursor-pointer shrink-0">
                          <Upload className="w-3 h-3" />
                          <span>{uploadingHeroKey === srv ? '...' : 'Upload'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleHeroBackdropUpload(srv, f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className={labelClass}>Eyebrow</label>
                          <input
                            type="text"
                            value={hero.eyebrow}
                            onChange={(e) => patchHero({ eyebrow: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>Centered Page Heading</label>
                          <input
                            type="text"
                            value={hero.title}
                            onChange={(e) => patchHero({ title: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                      </div>
                      <div>
                        <label className={labelClass}>Subtitle</label>
                        <input
                          type="text"
                          value={hero.subtitle}
                          onChange={(e) => patchHero({ subtitle: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          </div>

          {/* A. Hero Billboard Slides */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                  <span>Hero Advertisement Billboard Slides ({content.home.billboardSlides.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Customize every headline, price pill, certification badge, target academy, and photo on the homepage rotating billboard.
                </p>
              </div>
              <button
                type="button"
                onClick={addBillboardSlide}
                className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Billboard Slide</span>
              </button>
            </div>

            <div className="space-y-4">
              {content.home.billboardSlides.map((slide, idx) => (
                <div
                  key={slide.id}
                  className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-lg bg-blue-600 text-white text-xs font-bold flex items-center justify-center">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-xs text-slate-900">
                        {slide.dropTag || 'Slide'} — {slide.titleLine1}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveSlide(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                        title="Move slide earlier"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSlide(idx, 1)}
                        disabled={idx === content.home.billboardSlides.length - 1}
                        className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                        title="Move slide later"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSlide(idx)}
                        className="p-1.5 rounded-lg bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Remove slide"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>Drop Tag</label>
                      <input
                        type="text"
                        value={slide.dropTag}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, dropTag: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Badge Label</label>
                      <input
                        type="text"
                        value={slide.badgeLabel}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, badgeLabel: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Badge Style</label>
                      <select
                        value={slide.badgeColorClass}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, badgeColorClass: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      >
                        {BADGE_COLOR_PRESETS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Headline Line 1</label>
                      <input
                        type="text"
                        value={slide.titleLine1}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, titleLine1: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Headline Line 2</label>
                      <input
                        type="text"
                        value={slide.titleLine2}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, titleLine2: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>Kicker Line (use | for highlight)</label>
                      <input
                        type="text"
                        value={slide.kicker}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, kicker: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Pill Button Text</label>
                      <input
                        type="text"
                        value={slide.pillButtonText}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, pillButtonText: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelClass}>Price Tag</label>
                        <input
                          type="text"
                          value={slide.pillButtonPrice}
                          onChange={(e) =>
                            updateHome((prev) => ({
                              ...prev,
                              billboardSlides: prev.billboardSlides.map((s, i) =>
                                i === idx ? { ...s, pillButtonPrice: e.target.value } : s
                              ),
                            }))
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Terms Note</label>
                        <input
                          type="text"
                          value={slide.termsText || 'T&Cs apply'}
                          onChange={(e) =>
                            updateHome((prev) => ({
                              ...prev,
                              billboardSlides: prev.billboardSlides.map((s, i) =>
                                i === idx ? { ...s, termsText: e.target.value } : s
                              ),
                            }))
                          }
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>Explore Link Text</label>
                      <input
                        type="text"
                        value={slide.exploreLinkText}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, exploreLinkText: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Target Academy</label>
                      <select
                        value={slide.targetService}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, targetService: e.target.value as ServiceId } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      >
                        <option value="code-academy">Code Academy</option>
                        <option value="athlete-education">Athlete Academy</option>
                        <option value="coach-education">Coaches Academy</option>
                        <option value="referees-academy">Referees Academy</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Bottom Dispatch Footer</label>
                      <input
                        type="text"
                        value={slide.dispatchFooter}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, dispatchFooter: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className={labelClass}>Cert Badge Icon</label>
                      <select
                        value={slide.certificationBadge.icon}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx
                                ? {
                                    ...s,
                                    certificationBadge: {
                                      ...s.certificationBadge,
                                      icon: e.target.value as BillboardSlideContent['certificationBadge']['icon'],
                                    },
                                  }
                                : s
                            ),
                          }))
                        }
                        className={inputClass}
                      >
                        <option value="trophy">Trophy (Athletics / Coaching)</option>
                        <option value="shield">Shield (Certified Quality)</option>
                        <option value="code">Code (Software / AI)</option>
                        <option value="grad">Graduation (Dual Career)</option>
                        <option value="scale">Scale (Referees / Laws)</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Cert Badge Title</label>
                      <input
                        type="text"
                        value={slide.certificationBadge.title}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx
                                ? {
                                    ...s,
                                    certificationBadge: { ...s.certificationBadge, title: e.target.value },
                                  }
                                : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Cert Badge Subtitle</label>
                      <input
                        type="text"
                        value={slide.certificationBadge.subtitle}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx
                                ? {
                                    ...s,
                                    certificationBadge: { ...s.certificationBadge, subtitle: e.target.value },
                                  }
                                : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pt-1">
                    <div className="md:col-span-2">
                      <div className="aspect-[16/10] rounded-xl overflow-hidden bg-slate-900 border border-slate-300 flex items-center justify-center">
                        {slide.imageSrc ? (
                          <img src={slide.imageSrc} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-slate-400" />
                        )}
                      </div>
                    </div>
                    <div className="md:col-span-7">
                      <label className={labelClass}>Slide Image URL</label>
                      <input
                        type="text"
                        value={slide.imageSrc}
                        onChange={(e) =>
                          updateHome((prev) => ({
                            ...prev,
                            billboardSlides: prev.billboardSlides.map((s, i) =>
                              i === idx ? { ...s, imageSrc: e.target.value } : s
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="md:col-span-3 md:pt-5">
                      <label className="w-full px-3 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingSlideId === slide.id ? 'Uploading...' : 'Upload Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleSlideImageUpload(idx, slide.id, f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* B. Course Carousels Section Copy */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2.5">
              Course Carousels Section Headers (Guest &amp; Learner Views)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Guest Overview Kicker</label>
                <input
                  type="text"
                  value={content.home.guestSectionKicker}
                  onChange={(e) => updateHome((p) => ({ ...p, guestSectionKicker: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Guest Overview Main Title</label>
                <input
                  type="text"
                  value={content.home.guestSectionTitle}
                  onChange={(e) => updateHome((p) => ({ ...p, guestSectionTitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass}>Guest Overview Description</label>
              <textarea
                rows={2}
                value={content.home.guestSectionDescription}
                onChange={(e) => updateHome((p) => ({ ...p, guestSectionDescription: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              {(['code-academy', 'athlete-education', 'coach-education', 'referees-academy'] as ServiceId[]).map(
                (srv) => {
                  const meta = content.home.academyCarousels?.[srv] || {
                    title: '',
                    subtitle: '',
                    badgeText: '',
                  };
                  return (
                    <div key={srv} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <div className="text-[11px] font-black uppercase tracking-wider text-blue-700">
                        {srv.replace('-', ' ')} Carousel
                      </div>
                      <div>
                        <label className={labelClass}>Carousel Title</label>
                        <input
                          type="text"
                          value={meta.title}
                          onChange={(e) =>
                            updateHome((p) => ({
                              ...p,
                              academyCarousels: {
                                ...p.academyCarousels,
                                [srv]: {
                                  ...(p.academyCarousels?.[srv] || { title: '', subtitle: '', badgeText: '' }),
                                  title: e.target.value,
                                },
                              },
                            }))
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Carousel Subtitle</label>
                        <input
                          type="text"
                          value={meta.subtitle}
                          onChange={(e) =>
                            updateHome((p) => ({
                              ...p,
                              academyCarousels: {
                                ...p.academyCarousels,
                                [srv]: {
                                  ...(p.academyCarousels?.[srv] || { title: '', subtitle: '', badgeText: '' }),
                                  subtitle: e.target.value,
                                },
                              },
                            }))
                          }
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Ribbon Badge Text</label>
                        <input
                          type="text"
                          value={meta.badgeText}
                          onChange={(e) =>
                            updateHome((p) => ({
                              ...p,
                              academyCarousels: {
                                ...p.academyCarousels,
                                [srv]: {
                                  ...(p.academyCarousels?.[srv] || { title: '', subtitle: '', badgeText: '' }),
                                  badgeText: e.target.value,
                                },
                              },
                            }))
                          }
                          className={inputClass}
                        />
                      </div>
                    </div>
                  );
                }
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <label className={labelClass}>Signed-In Learner Kicker</label>
                <input
                  type="text"
                  value={content.home.learnerSectionKicker}
                  onChange={(e) => updateHome((p) => ({ ...p, learnerSectionKicker: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Signed-In Learner Description</label>
                <input
                  type="text"
                  value={content.home.learnerSectionDescription}
                  onChange={(e) => updateHome((p) => ({ ...p, learnerSectionDescription: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* C. Sign-In Card & Marquees Copy */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
                Integrated Sign-In Card Text
              </h3>
              <div>
                <label className={labelClass}>Card Heading</label>
                <input
                  type="text"
                  value={content.home.signInSectionTitle}
                  onChange={(e) => updateHome((p) => ({ ...p, signInSectionTitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Card Subtitle</label>
                <textarea
                  rows={2}
                  value={content.home.signInSectionSubtitle}
                  onChange={(e) => updateHome((p) => ({ ...p, signInSectionSubtitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Quick Demo Footer Heading</label>
                <input
                  type="text"
                  value={content.home.signInQuickDemoHeading}
                  onChange={(e) => updateHome((p) => ({ ...p, signInQuickDemoHeading: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
                Sports Offer &amp; Partner Marquee Sections
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Sports Offer Title</label>
                  <input
                    type="text"
                    value={content.home.sportsOfferTitle}
                    onChange={(e) => updateHome((p) => ({ ...p, sportsOfferTitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Partner Marquee Optional Title</label>
                  <input
                    type="text"
                    placeholder="Leave empty for logo-only marquee"
                    value={content.home.partnerMarqueeTitle}
                    onChange={(e) => updateHome((p) => ({ ...p, partnerMarqueeTitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>Sports Offer Empty Placeholder</label>
                <input
                  type="text"
                  value={content.home.sportsOfferEmptyMessage}
                  onChange={(e) => updateHome((p) => ({ ...p, sportsOfferEmptyMessage: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Partner Marquee Empty Placeholder</label>
                <input
                  type="text"
                  value={content.home.partnerMarqueeEmptyMessage}
                  onChange={(e) => updateHome((p) => ({ ...p, partnerMarqueeEmptyMessage: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 2. ABOUT US PAGE EDITOR ===================== */}
      {activePage === 'about' && (
        <div className="space-y-6">
          {/* A. Hero Header */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
              About Us Opening Hero Section (Single Photo &amp; Centered Heading)
            </h3>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
              {resolveInnovationsImage(content.about.heroImageUrl || '', 'company') ? (
                <img
                  src={resolveInnovationsImage(content.about.heroImageUrl || '', 'company')}
                  alt="About Us Hero Preview"
                  className="w-28 h-16 rounded-xl object-cover border border-slate-300 shrink-0"
                />
              ) : (
                <div className="w-28 h-16 rounded-xl bg-slate-200 border border-slate-300 flex items-center justify-center shrink-0">
                  <ImageIcon className="w-5 h-5 text-slate-400" />
                </div>
              )}
              <div className="flex-1 flex flex-wrap items-center gap-2">
                <input
                  type="url"
                  placeholder="Paste hero image URL or upload"
                  value={(content.about.heroImageUrl || '').startsWith('__DEFAULT_') ? '' : content.about.heroImageUrl || ''}
                  onChange={(e) => updateAbout((p) => ({ ...p, heroImageUrl: e.target.value }))}
                  className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                />
                <label className="px-3 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingHeroKey === 'about' ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleHeroBackdropUpload('about', f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Hero Badge</label>
                <input
                  type="text"
                  value={content.about.heroBadge}
                  onChange={(e) => updateAbout((p) => ({ ...p, heroBadge: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Hero Main Title</label>
                <input
                  type="text"
                  value={content.about.heroTitle}
                  onChange={(e) => updateAbout((p) => ({ ...p, heroTitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Hero Subtitle / Institutional Overview</label>
              <textarea
                rows={3}
                value={content.about.heroSubtitle}
                onChange={(e) => updateAbout((p) => ({ ...p, heroSubtitle: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Primary CTA Button Label</label>
                <input
                  type="text"
                  value={content.about.heroPrimaryButtonText}
                  onChange={(e) => updateAbout((p) => ({ ...p, heroPrimaryButtonText: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Secondary CTA Button Label</label>
                <input
                  type="text"
                  value={content.about.heroSecondaryButtonText}
                  onChange={(e) => updateAbout((p) => ({ ...p, heroSecondaryButtonText: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* B. Mission, Vision & Standard Pillars */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
              Mission, Vision &amp; Standard Pillars
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {content.about.pillars.map((pillar, idx) => (
                <div key={pillar.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div>
                    <label className={labelClass}>Pillar Icon</label>
                    <select
                      value={pillar.icon}
                      onChange={(e) =>
                        updateAbout((p) => ({
                          ...p,
                          pillars: p.pillars.map((item, i) =>
                            i === idx ? { ...item, icon: e.target.value as any } : item
                          ),
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="target">Target (Mission)</option>
                      <option value="globe">Globe (Vision)</option>
                      <option value="shield">Shield (Standard)</option>
                      <option value="award">Award (Excellence)</option>
                      <option value="compass">Compass (Guidance)</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelClass}>Pillar Title</label>
                    <input
                      type="text"
                      value={pillar.title}
                      onChange={(e) =>
                        updateAbout((p) => ({
                          ...p,
                          pillars: p.pillars.map((item, i) =>
                            i === idx ? { ...item, title: e.target.value } : item
                          ),
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Description</label>
                    <textarea
                      rows={4}
                      value={pillar.description}
                      onChange={(e) =>
                        updateAbout((p) => ({
                          ...p,
                          pillars: p.pillars.map((item, i) =>
                            i === idx ? { ...item, description: e.target.value } : item
                          ),
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* C. Four Academies Section */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
              The Four Academies Section &amp; Academy Cards
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Section Kicker</label>
                <input
                  type="text"
                  value={content.about.academiesKicker}
                  onChange={(e) => updateAbout((p) => ({ ...p, academiesKicker: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Section Title</label>
                <input
                  type="text"
                  value={content.about.academiesTitle}
                  onChange={(e) => updateAbout((p) => ({ ...p, academiesTitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Section Subtitle</label>
              <textarea
                rows={2}
                value={content.about.academiesSubtitle}
                onChange={(e) => updateAbout((p) => ({ ...p, academiesSubtitle: e.target.value }))}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              {content.about.academyCards.map((card, idx) => (
                <div key={card.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="text-[11px] font-black uppercase tracking-wider text-blue-700">
                    Academy Card #{idx + 1} ({card.serviceId})
                  </div>
                  <div>
                    <label className={labelClass}>Card Title</label>
                    <input
                      type="text"
                      value={card.title}
                      onChange={(e) =>
                        updateAbout((p) => ({
                          ...p,
                          academyCards: p.academyCards.map((c, i) =>
                            i === idx ? { ...c, title: e.target.value } : c
                          ),
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Card Description</label>
                    <textarea
                      rows={2}
                      value={card.description}
                      onChange={(e) =>
                        updateAbout((p) => ({
                          ...p,
                          academyCards: p.academyCards.map((c, i) =>
                            i === idx ? { ...c, description: e.target.value } : c
                          ),
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Bullet Highlights (one per line)</label>
                    <textarea
                      rows={3}
                      value={card.bullets.join('\n')}
                      onChange={(e) =>
                        updateAbout((p) => ({
                          ...p,
                          academyCards: p.academyCards.map((c, i) =>
                            i === idx
                              ? {
                                  ...c,
                                  bullets: e.target.value
                                    .split('\n')
                                    .map((line) => line.trim())
                                    .filter(Boolean),
                                }
                              : c
                          ),
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className={labelClass}>Tuition Label</label>
                      <input
                        type="text"
                        value={card.priceLabel}
                        onChange={(e) =>
                          updateAbout((p) => ({
                            ...p,
                            academyCards: p.academyCards.map((c, i) =>
                              i === idx ? { ...c, priceLabel: e.target.value } : c
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Button Label</label>
                      <input
                        type="text"
                        value={card.buttonText}
                        onChange={(e) =>
                          updateAbout((p) => ({
                            ...p,
                            academyCards: p.academyCards.map((c, i) =>
                              i === idx ? { ...c, buttonText: e.target.value } : c
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* D. Key Numbers & CTA Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
                Institutional Trust Stats Banner
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {content.about.stats.map((stat, idx) => (
                  <div key={stat.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div>
                      <label className={labelClass}>Number / Metric</label>
                      <input
                        type="text"
                        value={stat.value}
                        onChange={(e) =>
                          updateAbout((p) => ({
                            ...p,
                            stats: p.stats.map((s, i) => (i === idx ? { ...s, value: e.target.value } : s)),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Label</label>
                      <input
                        type="text"
                        value={stat.label}
                        onChange={(e) =>
                          updateAbout((p) => ({
                            ...p,
                            stats: p.stats.map((s, i) => (i === idx ? { ...s, label: e.target.value } : s)),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
                Bottom Call-to-Action Section
              </h3>
              <div>
                <label className={labelClass}>CTA Heading</label>
                <input
                  type="text"
                  value={content.about.ctaTitle}
                  onChange={(e) => updateAbout((p) => ({ ...p, ctaTitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>CTA Description</label>
                <textarea
                  rows={3}
                  value={content.about.ctaDescription}
                  onChange={(e) => updateAbout((p) => ({ ...p, ctaDescription: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelClass}>Primary Button</label>
                  <input
                    type="text"
                    value={content.about.ctaPrimaryButtonText}
                    onChange={(e) => updateAbout((p) => ({ ...p, ctaPrimaryButtonText: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Secondary Button</label>
                  <input
                    type="text"
                    value={content.about.ctaSecondaryButtonText}
                    onChange={(e) => updateAbout((p) => ({ ...p, ctaSecondaryButtonText: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 3. CONTACT US PAGE EDITOR ===================== */}
      {activePage === 'contact' && (
        <div className="space-y-6">
          {/* A. Hero Header */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
              Contact Us Opening Hero Header (Single Photo &amp; Centered Heading)
            </h3>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
              {resolveInnovationsImage(content.contact.heroImageUrl || '', 'company') ? (
                <img
                  src={resolveInnovationsImage(content.contact.heroImageUrl || '', 'company')}
                  alt="Contact Us Hero Preview"
                  className="w-28 h-16 rounded-xl object-cover border border-slate-300 shrink-0"
                />
              ) : (
                <div className="w-28 h-16 rounded-xl bg-slate-200 border border-slate-300 flex items-center justify-center shrink-0">
                  <ImageIcon className="w-5 h-5 text-slate-400" />
                </div>
              )}
              <div className="flex-1 flex flex-wrap items-center gap-2">
                <input
                  type="url"
                  placeholder="Paste hero image URL or upload"
                  value={(content.contact.heroImageUrl || '').startsWith('__DEFAULT_') ? '' : content.contact.heroImageUrl || ''}
                  onChange={(e) => updateContact((p) => ({ ...p, heroImageUrl: e.target.value }))}
                  className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900"
                />
                <label className="px-3 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingHeroKey === 'contact' ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleHeroBackdropUpload('contact', f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Hero Badge</label>
                <input
                  type="text"
                  value={content.contact.heroBadge}
                  onChange={(e) => updateContact((p) => ({ ...p, heroBadge: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Hero Title</label>
                <input
                  type="text"
                  value={content.contact.heroTitle}
                  onChange={(e) => updateContact((p) => ({ ...p, heroTitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
            </div>
            <div>
              <label className={labelClass}>Hero Subtitle</label>
              <textarea
                rows={2}
                value={content.contact.heroSubtitle}
                onChange={(e) => updateContact((p) => ({ ...p, heroSubtitle: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>

          {/* B. Admissions & Campus Hub Details */}
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
              Admissions &amp; Campus Hub Card
            </h3>
            <div>
              <label className={labelClass}>Card Title</label>
              <input
                type="text"
                value={content.contact.campusHubTitle}
                onChange={(e) => updateContact((p) => ({ ...p, campusHubTitle: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div>
                  <label className={labelClass}>Location Label</label>
                  <input
                    type="text"
                    value={content.contact.locationTitle}
                    onChange={(e) => updateContact((p) => ({ ...p, locationTitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Campus Address</label>
                  <input
                    type="text"
                    value={content.contact.locationAddress}
                    onChange={(e) => updateContact((p) => ({ ...p, locationAddress: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div>
                  <label className={labelClass}>Telephone Label</label>
                  <input
                    type="text"
                    value={content.contact.phoneTitle}
                    onChange={(e) => updateContact((p) => ({ ...p, phoneTitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Phone / WhatsApp Numbers</label>
                  <input
                    type="text"
                    value={content.contact.phoneNumbers}
                    onChange={(e) => updateContact((p) => ({ ...p, phoneNumbers: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Phone Sub-label</label>
                  <input
                    type="text"
                    value={content.contact.phoneSublabel}
                    onChange={(e) => updateContact((p) => ({ ...p, phoneSublabel: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div>
                  <label className={labelClass}>Email Label</label>
                  <input
                    type="text"
                    value={content.contact.emailTitle}
                    onChange={(e) => updateContact((p) => ({ ...p, emailTitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Primary Email</label>
                  <input
                    type="text"
                    value={content.contact.primaryEmail}
                    onChange={(e) => updateContact((p) => ({ ...p, primaryEmail: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Secondary Email</label>
                  <input
                    type="text"
                    value={content.contact.secondaryEmail}
                    onChange={(e) => updateContact((p) => ({ ...p, secondaryEmail: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div>
                  <label className={labelClass}>Hours Label</label>
                  <input
                    type="text"
                    value={content.contact.hoursTitle}
                    onChange={(e) => updateContact((p) => ({ ...p, hoursTitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Weekday Hours</label>
                  <input
                    type="text"
                    value={content.contact.weekdayHours}
                    onChange={(e) => updateContact((p) => ({ ...p, weekdayHours: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Weekend Hours</label>
                  <input
                    type="text"
                    value={content.contact.weekendHours}
                    onChange={(e) => updateContact((p) => ({ ...p, weekendHours: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* C. Track Guidance + Social Card + Form Copy */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk']">
                  Direct Track Guidance &amp; Tuition Directory
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    updateContact((p) => ({
                      ...p,
                      trackGuidanceItems: [
                        ...p.trackGuidanceItems,
                        {
                          id: `track-${Date.now()}`,
                          serviceId: 'code-academy',
                          label: '',
                          priceLabel: '',
                        },
                      ],
                    }))
                  }
                  className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Track</span>
                </button>
              </div>
              <div>
                <label className={labelClass}>Track Section Title</label>
                <input
                  type="text"
                  value={content.contact.trackGuidanceTitle}
                  onChange={(e) => updateContact((p) => ({ ...p, trackGuidanceTitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div className="space-y-2.5">
                {content.contact.trackGuidanceItems.map((item, idx) => (
                  <div key={item.id} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    <div className="col-span-4">
                      <select
                        value={item.serviceId}
                        onChange={(e) =>
                          updateContact((p) => ({
                            ...p,
                            trackGuidanceItems: p.trackGuidanceItems.map((t, i) =>
                              i === idx ? { ...t, serviceId: e.target.value as ServiceId } : t
                            ),
                          }))
                        }
                        className={inputClass}
                      >
                        <option value="code-academy">Code</option>
                        <option value="athlete-education">Athlete</option>
                        <option value="coach-education">Coaches</option>
                        <option value="referees-academy">Referees</option>
                      </select>
                    </div>
                    <div className="col-span-4">
                      <input
                        type="text"
                        value={item.label}
                        onChange={(e) =>
                          updateContact((p) => ({
                            ...p,
                            trackGuidanceItems: p.trackGuidanceItems.map((t, i) =>
                              i === idx ? { ...t, label: e.target.value } : t
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="col-span-3">
                      <input
                        type="text"
                        value={item.priceLabel}
                        onChange={(e) =>
                          updateContact((p) => ({
                            ...p,
                            trackGuidanceItems: p.trackGuidanceItems.map((t, i) =>
                              i === idx ? { ...t, priceLabel: e.target.value } : t
                            ),
                          }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          updateContact((p) => ({
                            ...p,
                            trackGuidanceItems: p.trackGuidanceItems.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <h4 className="text-xs font-bold text-slate-800">Official Social Networks Box</h4>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelClass}>Box Title</label>
                    <input
                      type="text"
                      value={content.contact.socialCardTitle}
                      onChange={(e) => updateContact((p) => ({ ...p, socialCardTitle: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Status Badge</label>
                    <input
                      type="text"
                      value={content.contact.socialCardStatus}
                      onChange={(e) => updateContact((p) => ({ ...p, socialCardStatus: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelClass}>Social Box Description</label>
                  <textarea
                    rows={2}
                    value={content.contact.socialCardDescription}
                    onChange={(e) => updateContact((p) => ({ ...p, socialCardDescription: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
              <h3 className="text-sm font-bold text-slate-900 font-['Space_Grotesk'] border-b border-slate-100 pb-2">
                Contact Form &amp; Bottom Community Banner
              </h3>
              <div>
                <label className={labelClass}>Form Title</label>
                <input
                  type="text"
                  value={content.contact.formTitle}
                  onChange={(e) => updateContact((p) => ({ ...p, formTitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Form Subtitle</label>
                <input
                  type="text"
                  value={content.contact.formSubtitle}
                  onChange={(e) => updateContact((p) => ({ ...p, formSubtitle: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Message Placeholder</label>
                <input
                  type="text"
                  value={content.contact.formMessagePlaceholder}
                  onChange={(e) => updateContact((p) => ({ ...p, formMessagePlaceholder: e.target.value }))}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className={labelClass}>Submit Button Label</label>
                  <input
                    type="text"
                    value={content.contact.formSubmitButtonText}
                    onChange={(e) => updateContact((p) => ({ ...p, formSubmitButtonText: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Success Reply Note</label>
                  <input
                    type="text"
                    value={content.contact.formSuccessNote}
                    onChange={(e) => updateContact((p) => ({ ...p, formSuccessNote: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className={labelClass}>Role: Learner</label>
                  <input
                    type="text"
                    value={content.contact.userTypeLabels.learner}
                    onChange={(e) =>
                      updateContact((p) => ({
                        ...p,
                        userTypeLabels: { ...p.userTypeLabels, learner: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Role: Coach</label>
                  <input
                    type="text"
                    value={content.contact.userTypeLabels.coach}
                    onChange={(e) =>
                      updateContact((p) => ({
                        ...p,
                        userTypeLabels: { ...p.userTypeLabels, coach: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Role: Parent</label>
                  <input
                    type="text"
                    value={content.contact.userTypeLabels.parent}
                    onChange={(e) =>
                      updateContact((p) => ({
                        ...p,
                        userTypeLabels: { ...p.userTypeLabels, parent: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Role: Institution</label>
                  <input
                    type="text"
                    value={content.contact.userTypeLabels.institution}
                    onChange={(e) =>
                      updateContact((p) => ({
                        ...p,
                        userTypeLabels: { ...p.userTypeLabels, institution: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <h4 className="text-xs font-bold text-slate-800">Bottom Community Banner</h4>
                <div>
                  <label className={labelClass}>Banner Badge</label>
                  <input
                    type="text"
                    value={content.contact.communityBannerBadge}
                    onChange={(e) => updateContact((p) => ({ ...p, communityBannerBadge: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Banner Title</label>
                  <input
                    type="text"
                    value={content.contact.communityBannerTitle}
                    onChange={(e) => updateContact((p) => ({ ...p, communityBannerTitle: e.target.value }))}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Banner Description</label>
                  <textarea
                    rows={2}
                    value={content.contact.communityBannerDescription}
                    onChange={(e) => updateContact((p) => ({ ...p, communityBannerDescription: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* In-App Confirmation Modal for Clear Page Content */}
      <ConfirmDialogModal
        isOpen={resetConfirmOpen}
        title={`Clear ${activePage === 'home' ? 'Home Page' : activePage === 'about' ? 'About Us Page' : 'Contact Us Page'} Content?`}
        message="This clears custom text, slides, and section cards on this page back to a blank state in Cloud Firestore."
        confirmLabel="Yes, Clear Page Content"
        isProcessing={resetting}
        onConfirm={handleResetCurrentPage}
        onClose={() => {
          if (!resetting) setResetConfirmOpen(false);
        }}
      />
    </div>
  );
};
