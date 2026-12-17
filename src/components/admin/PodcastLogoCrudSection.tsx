import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Image as ImageIcon,
  Link as LinkIcon,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { hasPlatformAdminAccess, RbacContext } from '../../utils/rbac';
import {
  DEFAULT_BRANDING,
  LOGO_SCALE_MAX,
  LOGO_SCALE_MIN,
  ServiceBranding,
  clampLogoOffset,
  clampLogoScale,
  getCustomBranding,
  getLogoTransformStyle,
  isCloudSyncedBrandKey,
  resolveEffectiveLogoUrl,
  subscribeToBrandingChanges,
} from '../../utils/branding';
import { readAndProcessLogoImage, trimExistingLogoSource } from '../../utils/fileUpload';
import { dispatchRuntimeNotice, safeFiniteNumber } from '../../utils/safeHelpers';
import { SportechPodcastLogo } from '../SportechPodcastLogo';
import { SportechInnovationsLogo } from '../SportechInnovationsLogo';
import { SingleLineSlogan } from '../SportechLogo';
import { DraggableZoomableLogoFrame } from '../DraggableZoomableLogoFrame';
import { ConfirmDialogModal } from '../ConfirmDialogModal';

const BRAND_KEY = 'sportech-podcast';
const DEFAULT_PODCAST_SVG = DEFAULT_BRANDING[BRAND_KEY].logoUrl;
const DEFAULT_PODCAST_SLOGAN = DEFAULT_BRANDING[BRAND_KEY].slogan;

export const PodcastLogoCrudSection: React.FC = () => {
  const { user, profile, isAdmin, isSuperAdmin, isEducator } = useAuth();
  const rbacCtx: RbacContext = {
    uid: user?.uid,
    email: user?.email,
    emailVerified: user?.emailVerified,
    role: profile?.role,
    adminTier: profile?.adminTier,
    status: profile?.status,
    assignedPlatforms: profile?.assignedPlatforms,
    assignedServices: profile?.assignedServices,
    isAdminFlag: isAdmin,
    isSuperAdminFlag: isSuperAdmin,
    isEducatorFlag: isEducator,
  };
  const canManagePodcastBrand = hasPlatformAdminAccess(rbacCtx, 'sportech-podcast');
  const [uploadMode, setUploadMode] = useState<'upload' | 'url'>('upload');
  const [logoUrl, setLogoUrl] = useState<string>(DEFAULT_PODCAST_SVG);
  const [mainTitle, setMainTitle] = useState<string>('SPORTECH');
  const [serviceText, setServiceText] = useState<string>('PODCAST');
  const [slogan, setSlogan] = useState<string>(DEFAULT_PODCAST_SLOGAN);
  const [objectFit, setObjectFit] = useState<'contain' | 'cover' | 'fill'>('contain');
  const [logoScale, setLogoScale] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [calibImgFailed, setCalibImgFailed] = useState<boolean>(false);
  const [darkInvert, setDarkInvert] = useState<boolean>(false);
  const [isCloudCustom, setIsCloudCustom] = useState<boolean>(false);

  const [uploading, setUploading] = useState(false);
  const [trimming, setTrimming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const hasUnsavedEditsRef = useRef(false);

  const loadFromStore = () => {
    const all = getCustomBranding();
    const current = all[BRAND_KEY] || DEFAULT_BRANDING[BRAND_KEY];
    setLogoUrl(resolveEffectiveLogoUrl(BRAND_KEY, current.logoUrl));
    setMainTitle(current.mainTitle || 'SPORTECH');
    setServiceText(current.serviceText || 'PODCAST');
    setSlogan(current.slogan || DEFAULT_PODCAST_SLOGAN);
    setObjectFit(current.objectFit || 'contain');
    setLogoScale(clampLogoScale(current.logoScale, 1));
    setOffsetX(clampLogoOffset(current.offsetX, 0));
    setOffsetY(clampLogoOffset(current.offsetY, 0));
    setDarkInvert(Boolean(current.darkInvert));
    setIsCloudCustom(isCloudSyncedBrandKey(BRAND_KEY));
  };

  useEffect(() => {
    hasUnsavedEditsRef.current = false;
    loadFromStore();
    return subscribeToBrandingChanges(() => {
      setIsCloudCustom(isCloudSyncedBrandKey(BRAND_KEY));
      if (!hasUnsavedEditsRef.current) {
        loadFromStore();
      }
    });
  }, []);

  const reportError = (message: string) => {
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Sportech Podcast Logo Issue',
      message,
      userTaskPrompt: 'Verify your logo image format/size and Administrator access, then try saving again.',
      source: 'PodcastLogoCrudSection',
      dedupeKey: 'podcast-logo-crud-error',
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      reportError('Please choose a valid PNG, JPG, SVG, or WebP logo file.');
      return;
    }

    setUploading(true);
    try {
      const processed = await readAndProcessLogoImage(file, 512, 'square');
      hasUnsavedEditsRef.current = true;
      setCalibImgFailed(false);
      setLogoUrl(processed.dataUrl);
      setOffsetX(0);
      setOffsetY(0);
      setSuccessMsg(
        processed.trimmed
          ? `Logo "${processed.fileName}" auto-trimmed and centered inside the circular frame. Click "Save Logo to Cloud" to publish.`
          : `Logo "${processed.fileName}" loaded cleanly. Click "Save Logo to Cloud" to publish.`
      );
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch {
      reportError('Could not process that image file from disk. Please try another file.');
    } finally {
      setUploading(false);
    }
  };

  const handleTrimBlankMargins = async () => {
    const trimmedSrc = resolveEffectiveLogoUrl(BRAND_KEY, logoUrl);
    if (!trimmedSrc) return;

    setTrimming(true);
    try {
      const res = await trimExistingLogoSource(trimmedSrc, 512, 'square');
      if (res.trimmed) {
        hasUnsavedEditsRef.current = true;
        setLogoUrl(res.dataUrl);
        setOffsetX(0);
        setOffsetY(0);
        setSuccessMsg(
          'Outer blank margins trimmed and artwork centered inside the circular frame.'
        );
      } else {
        setSuccessMsg('Logo artwork is already trimmed and centered cleanly.');
      }
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch {
      reportError(
        'Cannot inspect pixels on external cross-origin URLs directly. Adjust the zoom slider or upload a local file instead.'
      );
    } finally {
      setTrimming(false);
    }
  };

  const handleSelectFit = async (mode: 'contain' | 'cover' | 'fill') => {
    hasUnsavedEditsRef.current = true;
    setObjectFit(mode);
    const src = resolveEffectiveLogoUrl(BRAND_KEY, logoUrl);
    if (
      (mode === 'cover' || mode === 'fill') &&
      src.startsWith('data:image/') &&
      !src.startsWith('data:image/svg+xml')
    ) {
      try {
        const res = await trimExistingLogoSource(src, 512, 'square');
        if (res.trimmed) setLogoUrl(res.dataUrl);
      } catch {
        // Skip trim when pixel access fails
      }
    }
  };

  const handleSave = async () => {
    if (!canManagePodcastBrand) {
      reportError('Access denied: Sportech Podcast Administrator privileges are required to modify Podcast branding.');
      return;
    }
    const cleanUrl = resolveEffectiveLogoUrl(BRAND_KEY, logoUrl);
    if (cleanUrl.length > 450000) {
      reportError(
        'Logo data exceeds the 450 KB Firestore limit. Upload a smaller image or link an external image URL.'
      );
      return;
    }

    const payload: ServiceBranding = {
      logoUrl: cleanUrl,
      mainTitle: mainTitle.trim() || 'SPORTECH',
      serviceText: serviceText.trim() || 'PODCAST',
      slogan: slogan.trim() || DEFAULT_PODCAST_SLOGAN,
      objectFit,
      logoScale: clampLogoScale(logoScale, 1),
      offsetX: clampLogoOffset(offsetX, 0),
      offsetY: clampLogoOffset(offsetY, 0),
      darkInvert,
    };

    setSaving(true);
    try {
      await educationService.saveSiteBrandingEntry(BRAND_KEY, payload, user?.uid);
      try {
        const existingCopy = await educationService.getSitePageContent('podcast');
        await educationService.saveSitePageContent(
          'podcast',
          {
            ...existingCopy,
            logoTitle: payload.mainTitle,
            logoSubtitle: payload.serviceText,
          },
          user?.uid
        );
      } catch {
        // Primary site_branding entry already persisted
      }
      hasUnsavedEditsRef.current = false;
      setIsCloudCustom(true);
      setSuccessMsg(
        'Saved Sportech Podcast circular logo to Cloud Firestore across the Podcast hero and footer.'
      );
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err) {
      reportError(getReadableErrorMessage(err, 'Failed to save Sportech Podcast logo.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteReset = async () => {
    if (!canManagePodcastBrand) {
      reportError('Access denied: Sportech Podcast Administrator privileges are required to reset Podcast branding.');
      return;
    }
    setDeleting(true);
    try {
      await educationService.deleteSiteBrandingEntry(BRAND_KEY);
      hasUnsavedEditsRef.current = false;
      setIsCloudCustom(false);
      loadFromStore();
      setConfirmDeleteOpen(false);
      setSuccessMsg(
        'Deleted custom Sportech Podcast logo and restored the default circular Sportech emblem.'
      );
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      reportError(getReadableErrorMessage(err, 'Could not delete custom logo from Firestore.'));
    } finally {
      setDeleting(false);
    }
  };

  const resolvedPreviewUrl = resolveEffectiveLogoUrl(BRAND_KEY, logoUrl);
  const isDefaultEmblem = resolvedPreviewUrl === DEFAULT_PODCAST_SVG;

  const draftPreview: ServiceBranding = {
    logoUrl: resolvedPreviewUrl,
    mainTitle: mainTitle.trim() || 'SPORTECH',
    serviceText: serviceText.trim() || 'PODCAST',
    slogan: slogan.trim() || DEFAULT_PODCAST_SLOGAN,
    objectFit,
    logoScale: clampLogoScale(logoScale, 1),
    offsetX: clampLogoOffset(offsetX, 0),
    offsetY: clampLogoOffset(offsetY, 0),
    darkInvert,
  };

  return (
    <div className="space-y-6">
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-3 font-medium">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT: CRUD Controls */}
        <div className="lg:col-span-7 p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Sportech Podcast Circular Emblem Logo CRUD
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Styled identically to Sportech Education with the blue-to-red circular ring, crisp white medallion, and italic red slogan below.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
              <Cloud className={`w-3.5 h-3.5 ${isCloudCustom ? 'text-violet-600' : 'text-slate-400'}`} />
              <span>{isCloudCustom ? 'Cloud Saved' : 'Using Default Emblem'}</span>
            </span>
          </div>

          {/* 1. Source Mode */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                1. Logo Source (Upload, URL, or Built-in Crest)
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    hasUnsavedEditsRef.current = true;
                    setCalibImgFailed(false);
                    setLogoUrl(DEFAULT_PODCAST_SVG);
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    isDefaultEmblem
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  Default Crest SVG
                </button>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setUploadMode('upload')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                      uploadMode === 'upload'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload className="w-3 h-3" />
                    <span>Upload</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode('url')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                      uploadMode === 'url'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LinkIcon className="w-3 h-3" />
                    <span>URL</span>
                  </button>
                </div>
              </div>
            </div>

            {uploadMode === 'upload' ? (
              <div className="relative border-2 border-dashed border-slate-300 hover:border-violet-500 rounded-2xl p-6 text-center bg-slate-50/70 transition-colors group">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-violet-100 text-violet-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                    {uploading ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <ImageIcon className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {uploading
                        ? 'Auto-trimming & centering circular logo...'
                        : 'Click or drop PNG, SVG, JPG, or WebP logo'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Blank outer padding is automatically trimmed so artwork sits dead-center inside the white circle.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => {
                  hasUnsavedEditsRef.current = true;
                  setCalibImgFailed(false);
                  setLogoUrl(e.target.value || DEFAULT_PODCAST_SVG);
                }}
                onBlur={async () => {
                  const candidate = resolveEffectiveLogoUrl(BRAND_KEY, logoUrl);
                  if (
                    !candidate ||
                    candidate.startsWith('data:') ||
                    candidate.endsWith('.svg')
                  ) {
                    return;
                  }
                  try {
                    const res = await trimExistingLogoSource(candidate, 512, 'square');
                    if (res.trimmed) {
                      hasUnsavedEditsRef.current = true;
                      setLogoUrl(res.dataUrl);
                    }
                  } catch {
                    // Preserve external URL
                  }
                }}
                placeholder="https://example.com/sportech-podcast-logo.png"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            )}
          </div>

          {/* 2. Circular Medallion Fit & Scale */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                <Sliders className="w-3.5 h-3.5 text-violet-600" />
                <span>2. Circular Medallion Fit &amp; Center Zoom</span>
              </div>
              <button
                type="button"
                onClick={handleTrimBlankMargins}
                disabled={trimming}
                className="px-3 py-1 rounded-lg bg-white hover:bg-violet-50 text-violet-700 border border-violet-200 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${trimming ? 'animate-spin' : ''}`} />
                <span>{trimming ? 'Trimming...' : 'Trim Blank Margins'}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'contain', label: 'Fit Fully (Contain)' },
                { id: 'cover', label: 'Fill Circle (Cover)' },
                { id: 'fill', label: 'Stretch (Fill)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleSelectFit(opt.id as 'contain' | 'cover' | 'fill')}
                  className={`px-3 py-2 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                    objectFit === opt.id
                      ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                <span>Logo Zoom Inside Circular Ring</span>
                <span className="font-mono text-violet-700 tabular-nums">
                  {Math.round(logoScale * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={LOGO_SCALE_MIN}
                max={LOGO_SCALE_MAX}
                step="0.05"
                value={logoScale}
                onChange={(e) => {
                  hasUnsavedEditsRef.current = true;
                  setLogoScale(clampLogoScale(safeFiniteNumber(parseFloat(e.target.value), 1), 1));
                }}
                className="w-full accent-violet-600 cursor-pointer"
              />
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {[0.75, 1, 1.25, 1.5, 2].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      hasUnsavedEditsRef.current = true;
                      setLogoScale(preset);
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                      Math.abs(logoScale - preset) < 0.04
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-violet-50'
                    }`}
                  >
                    {Math.round(preset * 100)}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 3. Wordmark & Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Primary Title / Alt Word 1
              </label>
              <input
                type="text"
                value={mainTitle}
                onChange={(e) => {
                  hasUnsavedEditsRef.current = true;
                  setMainTitle(e.target.value);
                }}
                placeholder="SPORTECH"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Secondary Word 2
              </label>
              <input
                type="text"
                value={serviceText}
                onChange={(e) => {
                  hasUnsavedEditsRef.current = true;
                  setServiceText(e.target.value);
                }}
                placeholder="PODCAST"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Podcast Tagline / Accessibility Description
              </label>
              <input
                type="text"
                value={slogan}
                onChange={(e) => {
                  hasUnsavedEditsRef.current = true;
                  setSlogan(e.target.value);
                }}
                placeholder="Voices in Sports, Technology & Youth Leadership"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={deleting || !isCloudCustom}
              onClick={() => setConfirmDeleteOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {deleting ? (
                <RotateCcw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>Delete Custom / Reset</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-xs flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <RotateCcw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{saving ? 'Saving to Cloud...' : 'Save Logo to Cloud'}</span>
            </button>
          </div>
        </div>

        {/* RIGHT: Live Circular Medallion + Page Placement Previews */}
        <div className="lg:col-span-5 space-y-5">
          {/* 1. Circular Medallion Calibration Preview (Interactive Drag + Zoom) */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Circular Medallion Calibration (Sportech Format)
              </span>
              <span className="text-[11px] font-semibold text-violet-700">
                Automatic White BG
              </span>
            </div>
            <div className="p-5 rounded-xl bg-stone-50 border border-stone-200 flex flex-col items-center justify-center gap-2 text-center">
              <DraggableZoomableLogoFrame
                shape="circle"
                logoScale={logoScale}
                offsetX={offsetX}
                offsetY={offsetY}
                onChange={(next) => {
                  hasUnsavedEditsRef.current = true;
                  setLogoScale(next.logoScale);
                  setOffsetX(next.offsetX);
                  setOffsetY(next.offsetY);
                }}
                outerFrameClassName="rounded-full p-[3px] bg-linear-to-tr from-blue-600 via-sky-400 to-red-500 shadow-md inline-flex items-center justify-center"
                innerStageClassName={`w-24 h-24 rounded-full bg-white flex items-center justify-center ${
                  objectFit === 'contain' ? 'p-[9%]' : 'p-0'
                } overflow-hidden shadow-inner`}
              >
                <img
                  src={!calibImgFailed ? resolvedPreviewUrl : DEFAULT_PODCAST_SVG}
                  alt={`${draftPreview.mainTitle} ${draftPreview.serviceText}`.trim()}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onLoad={() => setCalibImgFailed(false)}
                  onError={() => setCalibImgFailed(true)}
                  style={getLogoTransformStyle(logoScale, offsetX, offsetY)}
                  className={`block w-full h-full origin-center select-none pointer-events-none ${
                    objectFit === 'cover'
                      ? 'object-cover object-center'
                      : objectFit === 'fill'
                      ? 'object-fill object-center'
                      : 'object-contain object-center'
                  }`}
                />
              </DraggableZoomableLogoFrame>
              <div className="w-full max-w-[210px] min-w-0 px-1.5">
                <SingleLineSlogan
                  text={draftPreview.slogan}
                  align="center"
                  maxFontSize={11}
                  minFontSize={6.5}
                  className="text-red-600 italic font-bold font-serif"
                />
              </div>
              <p className="text-[11px] text-slate-500 text-center max-w-xs">
                Drag the logo anywhere inside this blue-to-red circular medallion to position and zoom it.
              </p>
            </div>
          </div>

          {/* 2. Podcast Hero & Top Nav Preview */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
              Hero Emblem Preview · Circular Sportech Format
            </span>
            <div className="rounded-xl border border-stone-200 bg-white px-4 py-4 flex items-center justify-between gap-3 shadow-2xs">
              <div className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-bold">
                <ArrowLeft className="w-3 h-3" />
                <span>Innovations</span>
              </div>
              <SportechPodcastLogo
                variant="light"
                size="sm"
                overrideBranding={draftPreview}
              />
              <span className="px-2 py-1 rounded-lg bg-violet-600 text-white text-[10px] font-bold">
                Studio
              </span>
            </div>
          </div>

          {/* 3. Podcast Dark Footer Preview */}
          <div className="p-5 rounded-2xl bg-linear-to-b from-[#1e1b4b] via-[#172554] to-[#0f172a] text-white border border-violet-400/25 shadow-sm space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-violet-200 block">
              Podcast Footer Preview · Dark Surface
            </span>
            <div className="pt-1 pb-2 flex items-center justify-between gap-4 border-b border-white/15">
              <SportechPodcastLogo
                variant="dark"
                size="sm"
                overrideBranding={draftPreview}
              />
              <SportechInnovationsLogo variant="dark" size="xs" />
            </div>
            <p className="text-xs text-blue-100/90 leading-relaxed">{draftPreview.slogan}</p>
          </div>
        </div>
      </div>

      <ConfirmDialogModal
        isOpen={confirmDeleteOpen}
        title="Delete Custom Sportech Podcast Logo?"
        message="This deletes your uploaded/custom Sportech Podcast logo from Cloud Firestore and reverts the Podcast hero and footer to the default circular Sportech Podcast emblem."
        confirmLabel="Delete & Reset"
        isProcessing={deleting}
        onClose={() => {
          if (!deleting) setConfirmDeleteOpen(false);
        }}
        onConfirm={handleConfirmDeleteReset}
      />
    </div>
  );
};
