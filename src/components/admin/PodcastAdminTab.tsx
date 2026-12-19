import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  CheckCircle2,
  Eye,
  FileText,
  Image as ImageIcon,
  Mic,
  RotateCcw,
  Save,
  Upload,
  Users,
  Lightbulb,
} from 'lucide-react';
import { ServiceId, SportechPodcastPageContent } from '../../types';
import {
  DEFAULT_PODCAST_PAGE_CONTENT,
  INNOVATIONS_IMAGE_PRESETS,
  getCachedSiteContent,
  mergePodcastContent,
  resolveInnovationsImage,
  subscribeToSiteContentChanges,
} from '../../utils/siteContent';
import { readAndCompressImage } from '../../utils/fileUpload';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice } from '../../utils/safeHelpers';
import { SportechTalksAdminTab } from './SportechTalksAdminTab';
import { PodcastLogoCrudSection } from './PodcastLogoCrudSection';
import { PodcastTeamSection } from './PodcastTeamSection';
import { AdminTopicProposals } from '../talks/PodcastTopicProposalsSection';
import { PodcastReviewQueue } from '../talks/PodcastReviewQueue';

interface PodcastAdminTabProps {
  isAdmin: boolean;
  selectedService: ServiceId | 'all';
  currentUser: {
    uid: string;
    displayName: string;
    email?: string;
    role: 'educator' | 'admin';
  };
  initialSection?: 'studio' | 'review' | 'team' | 'topics' | 'logo' | 'cms';
  onPreviewPodcastPage?: () => void;
}

export const PodcastAdminTab: React.FC<PodcastAdminTabProps> = ({
  isAdmin,
  selectedService,
  currentUser,
  initialSection = 'studio',
  onPreviewPodcastPage,
}) => {
  const [section, setSection] = useState<'studio' | 'review' | 'team' | 'topics' | 'logo' | 'cms'>(initialSection);
  const [content, setContent] = useState<SportechPodcastPageContent>(
    () => getCachedSiteContent().podcast || DEFAULT_PODCAST_PAGE_CONTENT
  );
  const [savingCms, setSavingCms] = useState(false);
  const [uploadingHeroImg, setUploadingHeroImg] = useState(false);
  const [cmsSuccess, setCmsSuccess] = useState<string | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    const unsubLocal = subscribeToSiteContentChanges((all) => {
      if (all.podcast) {
        setContent(mergePodcastContent(all.podcast));
      }
    });
    const unsubCloud = educationService.subscribeAllSitePagesContent((all) => {
      if (all.podcast) {
        setContent(mergePodcastContent(all.podcast));
      }
    });
    return () => {
      unsubLocal();
      unsubCloud();
    };
  }, []);

  const updateField = <K extends keyof SportechPodcastPageContent>(
    field: K,
    value: SportechPodcastPageContent[K]
  ) => {
    setContent((prev) => ({ ...prev, [field]: value }));
  };

  const handleUploadHeroBackdrop = async (file?: File | null) => {
    if (!file) return;
    setUploadingHeroImg(true);
    try {
      const uploaded = await readAndCompressImage(file, 840, 0.72);
      updateField('heroBackdropUrl', uploaded.dataUrl);
    } catch (err) {
      dispatchRuntimeNotice({
        severity: 'error',
        title: 'Upload Failed',
        message: getReadableErrorMessage(err, 'Could not upload opening hero background photo.'),
        userTaskPrompt: 'Please try a smaller PNG, JPG, or WEBP image file.',
        source: 'PodcastAdminTab',
        dedupeKey: 'podcast-hero-upload-err',
      });
    } finally {
      setUploadingHeroImg(false);
    }
  };

  const handleSaveCms = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCms(true);
    setCmsSuccess(null);
    try {
      const merged = mergePodcastContent(content);
      await educationService.saveSitePageContent('podcast', merged, currentUser.uid);
      setContent(merged);
      setCmsSuccess('Sportech Podcast page copy saved to Cloud Firestore.');
      setTimeout(() => setCmsSuccess(null), 5000);
    } catch (err) {
      dispatchRuntimeNotice({
        severity: 'error',
        title: 'Save Failed',
        message: getReadableErrorMessage(err, 'Failed to save Sportech Podcast page copy.'),
        userTaskPrompt: 'Ensure you are logged in with Podcast Admin privileges and try again.',
        source: 'PodcastAdminTab',
        dedupeKey: 'podcast-cms-save-err',
      });
    } finally {
      setSavingCms(false);
    }
  };

  const handleResetDefaults = () => {
    setContent(DEFAULT_PODCAST_PAGE_CONTENT);
    setCmsSuccess('Cleared Sportech Podcast page copy to blank defaults. Click "Save Podcast Page Copy" to publish.');
    setTimeout(() => setCmsSuccess(null), 5000);
  };

  return (
    <div className="space-y-6">
      {/* Sub-Navigation & Preview Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSection('studio')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              section === 'studio'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>Episodes, Highlights &amp; Posters</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setSection('team')}
              aria-pressed={section === 'team'}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                section === 'team'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Podcast team</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setSection('review')}
              aria-pressed={section === 'review'}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                section === 'review'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <ClipboardCheck className="w-4 h-4" />
              <span>Review</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setSection('topics')}
              aria-pressed={section === 'topics'}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                section === 'topics'
                  ? 'bg-violet-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Lightbulb className="w-4 h-4" />
              <span>Topic proposals</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSection('logo')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              section === 'logo'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Podcast Logo CRUD</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('cms')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
              section === 'cms'
                ? 'bg-violet-600 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Page Copy &amp; Footer CMS</span>
          </button>
        </div>

        {onPreviewPodcastPage && (
          <button
            type="button"
            onClick={onPreviewPodcastPage}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview Sportech Podcast</span>
          </button>
        )}
      </div>

      {/* Section 1: Studio */}
      {section === 'studio' && (
        <SportechTalksAdminTab
          isAdmin={isAdmin}
          selectedService={selectedService}
          currentUser={currentUser}
        />
      )}

      {/* Podcast team (task 5.2a) */}
      {section === 'team' && isAdmin && <PodcastTeamSection />}

      {/* Review step (task 5.2c) */}
      {section === 'review' && isAdmin && <PodcastReviewQueue />}

      {/* Topic proposals (task 5.2b) */}
      {section === 'topics' && isAdmin && <AdminTopicProposals />}

      {/* Section 2: Podcast Logo CRUD */}
      {section === 'logo' && <PodcastLogoCrudSection />}

      {/* Section 3: Podcast Page Copy & Footer CMS */}
      {section === 'cms' && (
        <form onSubmit={handleSaveCms} className="space-y-6">
          {cmsSuccess && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-3 font-medium">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{cmsSuccess}</span>
            </div>
          )}

          {/* Opening Hero Section (Single Image + Centered Heading) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Opening Hero Banner (Single Photo &amp; Centered Heading)
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Displays ONE clear static photograph behind the centered Sportech Podcast heading at the top of the page.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <label className="block text-xs font-bold text-slate-700">
                Opening Hero Background Image
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                {resolveInnovationsImage(content.heroBackdropUrl || '', 'events') ? (
                  <img
                    src={resolveInnovationsImage(content.heroBackdropUrl || '', 'events')}
                    alt="Podcast opening hero preview"
                    className="w-32 h-20 rounded-xl object-cover border border-slate-300 shrink-0"
                  />
                ) : (
                  <div className="w-32 h-20 rounded-xl bg-slate-200 border border-slate-300 flex items-center justify-center shrink-0">
                    <ImageIcon className="w-5 h-5 text-slate-400" />
                  </div>
                )}
                <div className="flex-1 flex flex-wrap items-center gap-2">
                  <select
                    value={
                      INNOVATIONS_IMAGE_PRESETS.some(
                        (p) => p.token === (content.heroBackdropUrl || '')
                      )
                        ? content.heroBackdropUrl || ''
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) updateField('heroBackdropUrl', e.target.value);
                    }}
                    className="flex-1 min-w-[180px] px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                  >
                    <option value="">Choose Studio Photo Preset...</option>
                    {INNOVATIONS_IMAGE_PRESETS.map((preset) => (
                      <option key={preset.token} value={preset.token}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                  <label className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-violet-50 text-violet-700 border border-violet-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingHeroImg ? 'Uploading...' : 'Upload Photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadHeroBackdrop(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Hero Eyebrow Label
                </label>
                <input
                  type="text"
                  value={content.eyebrow}
                  onChange={(e) => updateField('eyebrow', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Primary Button Fallback Label
                </label>
                <input
                  type="text"
                  value={content.primaryCtaLabel}
                  onChange={(e) => updateField('primaryCtaLabel', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Centered Hero Headline
                </label>
                <input
                  type="text"
                  value={content.headline}
                  onChange={(e) => updateField('headline', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Hero Subtitle
                </label>
                <textarea
                  rows={3}
                  value={content.subtitle}
                  onChange={(e) => updateField('subtitle', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
            </div>
          </div>

          {/* Section Headings */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Podcast Page Section Headings
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Highlights Section Kicker
                </label>
                <input
                  type="text"
                  value={content.highlightsBadge}
                  onChange={(e) => updateField('highlightsBadge', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Highlights Section Title
                </label>
                <input
                  type="text"
                  value={content.highlightsTitle}
                  onChange={(e) => updateField('highlightsTitle', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Upcoming Section Kicker
                </label>
                <input
                  type="text"
                  value={content.upcomingBadge}
                  onChange={(e) => updateField('upcomingBadge', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Upcoming Section Title
                </label>
                <input
                  type="text"
                  value={content.upcomingTitle}
                  onChange={(e) => updateField('upcomingTitle', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Episodes Directory Kicker
                </label>
                <input
                  type="text"
                  value={content.directoryBadge}
                  onChange={(e) => updateField('directoryBadge', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Episodes Directory Title
                </label>
                <input
                  type="text"
                  value={content.directoryTitle}
                  onChange={(e) => updateField('directoryTitle', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
            </div>
          </div>

          {/* Footer Settings */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-3">
              Podcast Footer Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Footer Tagline
                </label>
                <textarea
                  rows={2}
                  value={content.footerTagline}
                  onChange={(e) => updateField('footerTagline', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={content.footerContactEmail}
                  onChange={(e) => updateField('footerContactEmail', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  value={content.footerLocation}
                  onChange={(e) => updateField('footerLocation', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Footer Copyright Notice
                </label>
                <input
                  type="text"
                  value={content.footerCopyright}
                  onChange={(e) => updateField('footerCopyright', e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Page Copy</span>
            </button>
            <button
              type="submit"
              disabled={savingCms}
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-60"
            >
              {savingCms ? (
                <RotateCcw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{savingCms ? 'Saving...' : 'Save Podcast Page Copy'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
