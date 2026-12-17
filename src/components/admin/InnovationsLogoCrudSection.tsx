import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Image as ImageIcon,
  Link as LinkIcon,
  Menu,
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
import { SportechInnovationsLogo } from '../SportechInnovationsLogo';
import { DraggableZoomableLogoFrame } from '../DraggableZoomableLogoFrame';
import { ConfirmDialogModal } from '../ConfirmDialogModal';

const BRAND_KEY = 'sportech-innovations';
const DEFAULT_INNOVATIONS_SVG = DEFAULT_BRANDING[BRAND_KEY].logoUrl;
const DEFAULT_INNOVATIONS_SLOGAN = DEFAULT_BRANDING[BRAND_KEY].slogan;

export const InnovationsLogoCrudSection: React.FC = () => {
  const { user } = useAuth();
  const [uploadMode, setUploadMode] = useState<'upload' | 'url'>('upload');
  const [logoUrl, setLogoUrl] = useState<string>(DEFAULT_INNOVATIONS_SVG);
  const [mainTitle, setMainTitle] = useState<string>('SPORTECH');
  const [serviceText, setServiceText] = useState<string>('INNOVATIONS');
  const [slogan, setSlogan] = useState<string>(DEFAULT_INNOVATIONS_SLOGAN);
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
    setServiceText(current.serviceText || 'INNOVATIONS');
    setSlogan(current.slogan || DEFAULT_INNOVATIONS_SLOGAN);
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
      title: 'Sportech Innovations Logo Issue',
      message,
      userTaskPrompt: 'Verify your logo image format/size and Administrator access, then try saving again.',
      source: 'InnovationsLogoCrudSection',
      dedupeKey: 'innovations-logo-crud-error',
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
      const processed = await readAndProcessLogoImage(file, 512, 'rectangular', {
        removeBackground: true,
        clearEnclosedWhite: true,
      });
      hasUnsavedEditsRef.current = true;
      setCalibImgFailed(false);
      setLogoUrl(processed.dataUrl);
      setOffsetX(0);
      setOffsetY(0);
      setSuccessMsg(
        processed.trimmed
          ? `Logo "${processed.fileName}" background removed, auto-trimmed, and centered cleanly. Click "Save Logo to Cloud" to publish.`
          : `Logo "${processed.fileName}" loaded cleanly with transparent background. Click "Save Logo to Cloud" to publish.`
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
      const res = await trimExistingLogoSource(trimmedSrc, 512, 'rectangular', {
        removeBackground: true,
        clearEnclosedWhite: true,
      });
      if (res.trimmed) {
        hasUnsavedEditsRef.current = true;
        setLogoUrl(res.dataUrl);
        setOffsetX(0);
        setOffsetY(0);
        setSuccessMsg(
          'Background removed and blank outer margins trimmed cleanly.'
        );
      } else {
        setSuccessMsg('Logo already has a transparent background and tight margins.');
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
        const res = await trimExistingLogoSource(src, 512, 'rectangular', {
          removeBackground: true,
          clearEnclosedWhite: true,
        });
        if (res.trimmed) setLogoUrl(res.dataUrl);
      } catch {
        // Skip trim when pixel access fails
      }
    }
  };

  const handleSave = async () => {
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
      serviceText: serviceText.trim() || 'INNOVATIONS',
      slogan: slogan.trim() || DEFAULT_INNOVATIONS_SLOGAN,
      objectFit,
      logoScale: clampLogoScale(logoScale, 1),
      offsetX: clampLogoOffset(offsetX, 0),
      offsetY: clampLogoOffset(offsetY, 0),
      darkInvert,
    };

    setSaving(true);
    try {
      await educationService.saveSiteBrandingEntry(BRAND_KEY, payload, user?.uid);
      // Sync site_content/innovations wordmark fields silently so CMS stays consistent
      try {
        const existingCopy = await educationService.getSitePageContent('innovations');
        await educationService.saveSitePageContent(
          'innovations',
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
        'Saved unbordered Sportech Innovations logo to Cloud Firestore across top navigation bars and footers.'
      );
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err) {
      reportError(getReadableErrorMessage(err, 'Failed to save Sportech Innovations logo.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteReset = async () => {
    setDeleting(true);
    try {
      await educationService.deleteSiteBrandingEntry(BRAND_KEY);
      hasUnsavedEditsRef.current = false;
      setIsCloudCustom(false);
      loadFromStore();
      setConfirmDeleteOpen(false);
      setSuccessMsg(
        'Deleted custom Sportech Innovations logo and restored the default unbordered Sportech Innovations mark.'
      );
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      reportError(getReadableErrorMessage(err, 'Could not delete custom logo from Firestore.'));
    } finally {
      setDeleting(false);
    }
  };

  const resolvedPreviewUrl = resolveEffectiveLogoUrl(BRAND_KEY, logoUrl);
  const isDefaultEmblem = resolvedPreviewUrl === DEFAULT_INNOVATIONS_SVG;

  const draftPreview: ServiceBranding = {
    logoUrl: resolvedPreviewUrl,
    mainTitle: mainTitle.trim() || 'SPORTECH',
    serviceText: serviceText.trim() || 'INNOVATIONS',
    slogan: slogan.trim() || DEFAULT_INNOVATIONS_SLOGAN,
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
                Sportech Innovations Unbordered Logo CRUD
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Displays cleanly without any border across the rounded-corner top navigation bar, hero banners, and dark footers.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600">
              <Cloud className={`w-3.5 h-3.5 ${isCloudCustom ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>{isCloudCustom ? 'Cloud Saved' : 'Using Default Mark'}</span>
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
                    setLogoUrl(DEFAULT_INNOVATIONS_SVG);
                    setOffsetX(0);
                    setOffsetY(0);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                    isDefaultEmblem
                      ? 'bg-blue-600 text-white'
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
              <div className="relative border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-6 text-center bg-slate-50/70 transition-colors group">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                    {uploading ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <ImageIcon className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {uploading
                        ? 'Auto-trimming & centering unbordered logo...'
                        : 'Click or drop PNG, SVG, JPG, or WebP logo'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Blank outer padding is automatically trimmed so artwork scales cleanly without any circular border.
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
                  setLogoUrl(e.target.value || DEFAULT_INNOVATIONS_SVG);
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
                    const res = await trimExistingLogoSource(candidate, 512, 'rectangular', {
                      removeBackground: true,
                      clearEnclosedWhite: true,
                    });
                    if (res.trimmed) {
                      hasUnsavedEditsRef.current = true;
                      setLogoUrl(res.dataUrl);
                    }
                  } catch {
                    // External cross-origin URL without CORS; preserve original URL
                  }
                }}
                placeholder="https://example.com/sportech-innovations-logo.png"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            )}
          </div>

          {/* 2. Unbordered Fit & Scale */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                <Sliders className="w-3.5 h-3.5 text-blue-600" />
                <span>2. Logo Fit &amp; Center Zoom (Unbordered)</span>
              </div>
              <button
                type="button"
                onClick={handleTrimBlankMargins}
                disabled={trimming}
                className="px-3 py-1 rounded-lg bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${trimming ? 'animate-spin' : ''}`} />
                <span>{trimming ? 'Removing BG...' : 'Remove BG & Trim'}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'contain', label: 'Fit Fully (Contain)' },
                { id: 'cover', label: 'Fill Frame (Cover)' },
                { id: 'fill', label: 'Stretch (Fill)' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleSelectFit(opt.id as 'contain' | 'cover' | 'fill')}
                  className={`px-3 py-2 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                    objectFit === opt.id
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                <span>Logo Zoom Scale</span>
                <span className="font-mono text-blue-700 tabular-nums">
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
                className="w-full accent-blue-600 cursor-pointer"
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
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-blue-50'
                    }`}
                  >
                    {Math.round(preset * 100)}%
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-1 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={darkInvert}
                onChange={(e) => {
                  hasUnsavedEditsRef.current = true;
                  setDarkInvert(e.target.checked);
                }}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Invert logo color to white on dark footers &amp; banners</span>
            </label>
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
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                placeholder="INNOVATIONS"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Brand Tagline / Accessibility Description
              </label>
              <input
                type="text"
                value={slogan}
                onChange={(e) => {
                  hasUnsavedEditsRef.current = true;
                  setSlogan(e.target.value);
                }}
                placeholder="Connected Sports Tech, Academies & Match Intelligence"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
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
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-60"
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

        {/* RIGHT: Live Unbordered Calibration + Page Placement Previews */}
        <div className="lg:col-span-5 space-y-5">
          {/* 1. Unbordered Rectangular Calibration Preview (Interactive Drag + Zoom) */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Unbordered Transparent Logo Calibration
              </span>
              <span className="text-[11px] font-semibold text-blue-700">
                No Border · Transparent BG
              </span>
            </div>
            <div className="p-5 rounded-xl bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:12px_12px] bg-stone-50 border border-stone-200 flex flex-col items-center justify-center gap-2 text-center">
              <DraggableZoomableLogoFrame
                shape="rect"
                logoScale={logoScale}
                offsetX={offsetX}
                offsetY={offsetY}
                onChange={(next) => {
                  hasUnsavedEditsRef.current = true;
                  setLogoScale(next.logoScale);
                  setOffsetX(next.offsetX);
                  setOffsetY(next.offsetY);
                }}
                outerFrameClassName="inline-flex items-center justify-center bg-transparent p-0"
                innerStageClassName="w-56 h-24 sm:w-64 sm:h-28 bg-transparent flex items-center justify-center overflow-visible"
              >
                <img
                  src={!calibImgFailed ? resolvedPreviewUrl : DEFAULT_INNOVATIONS_SVG}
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
              <p className="text-[11px] text-slate-500 text-center max-w-xs">
                Drag the logo inside this unbordered calibration stage to position and zoom it cleanly.
              </p>
            </div>
          </div>

          {/* 2. Top Nav Pill Preview */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 block">
              Top Rounded Nav Preview · Unbordered + Hover Zoom
            </span>
            <div className="rounded-full border border-stone-200 bg-[#faf8f5] px-3 py-2 flex items-center justify-between gap-2 shadow-2xs">
              <div className="flex items-center gap-3 min-w-0">
                <SportechInnovationsLogo
                  variant="light"
                  size="nav"
                  format="rectangular"
                  showBorder={false}
                  overrideBranding={draftPreview}
                />
                <span className="ml-1 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EEF2FF] text-[#245BFF] text-[10px] font-bold">
                  <Menu className="w-3 h-3" />
                  <span>Explore</span>
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10px] font-semibold text-slate-600">Sign in</span>
                <span className="px-2 py-1 rounded-full bg-[#245BFF] text-white text-[10px] font-bold">
                  Join Free
                </span>
              </div>
            </div>
          </div>

          {/* 3. Global Dark Footer Preview */}
          <div className="p-5 rounded-2xl bg-linear-to-b from-[#1e40af] via-[#172554] to-[#0f172a] text-white border border-blue-400/25 shadow-sm space-y-3">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200 block">
              Global Footer Preview · Dark Surface (Unbordered)
            </span>
            <div className="pt-1 pb-2 flex items-center justify-between gap-4 border-b border-white/15">
              <SportechInnovationsLogo
                variant="dark"
                size="sm"
                showBorder={false}
                overrideBranding={draftPreview}
              />
              <span className="text-[11px] text-blue-200/80">Appears in every footer</span>
            </div>
            <p className="text-xs text-blue-100/90 leading-relaxed">{draftPreview.slogan}</p>
          </div>
        </div>
      </div>

      <ConfirmDialogModal
        isOpen={confirmDeleteOpen}
        title="Delete Custom Sportech Innovations Logo?"
        message="This deletes your uploaded/custom Sportech Innovations logo from Cloud Firestore and reverts all headers and footers across the app to the default unbordered Sportech Innovations mark."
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
