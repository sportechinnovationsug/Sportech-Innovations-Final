import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Upload,
  Link as LinkIcon,
  RefreshCw,
  Check,
  CheckCircle2,
  Image as ImageIcon,
  Sliders,
  Maximize2,
  Award,
  Trash2,
  CloudCheck,
} from 'lucide-react';
import { ServiceId } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import {
  BrandingConfig,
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
import { SingleLineSlogan } from '../SportechLogo';
import { DraggableZoomableLogoFrame } from '../DraggableZoomableLogoFrame';
import {
  CertificateAwardModal,
  SAMPLE_CERTIFICATE_COURSES,
} from '../education/CertificateAwardModal';

interface LogosSlogansAdminTabProps {
  initialService?: ServiceId | 'all';
  openBrandModal?: () => void;
  onOpenPartnerLogos?: () => void;
}

export const LogosSlogansAdminTab: React.FC<LogosSlogansAdminTabProps> = ({
  initialService,
  openBrandModal,
  onOpenPartnerLogos,
}) => {
  const { user, isSuperAdmin } = useAuth();
  const [selectedKey, setSelectedKey] = useState<string>(
    initialService && initialService !== 'all' ? initialService : 'global'
  );
  const [uploadMode, setUploadMode] = useState<'upload' | 'url'>('upload');
  const [logoUrl, setLogoUrl] = useState('');
  const [mainTitle, setMainTitle] = useState('SPORTECH');
  const [serviceText, setServiceText] = useState('EDUCATION');
  const [slogan, setSlogan] = useState('“Lets Transform Players Together”');
  const [objectFit, setObjectFit] = useState<'contain' | 'cover' | 'fill'>('contain');
  const [logoScale, setLogoScale] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [isCloudCustom, setIsCloudCustom] = useState<boolean>(false);

  const [uploading, setUploading] = useState(false);
  const [trimming, setTrimming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [certPreviewOpen, setCertPreviewOpen] = useState(false);
  const [certPreviewService, setCertPreviewService] = useState<ServiceId>('coach-education');
  const hasUnsavedEditsRef = useRef(false);

  const openCertificatePreview = () => {
    if (
      selectedKey === 'coach-education' ||
      selectedKey === 'code-academy' ||
      selectedKey === 'athlete-education' ||
      selectedKey === 'referees-academy'
    ) {
      setCertPreviewService(selectedKey);
    }
    setCertPreviewOpen(true);
  };

  const draftPreviewBranding: BrandingConfig = {
    ...getCustomBranding(),
    [selectedKey]: {
      logoUrl: resolveEffectiveLogoUrl(selectedKey, logoUrl),
      mainTitle: mainTitle.trim() || 'SPORTECH',
      serviceText: serviceText.trim() || 'EDUCATION',
      slogan: slogan.trim() || '“Lets Transform Players Together”',
      objectFit,
      logoScale: clampLogoScale(logoScale, 1),
      offsetX: clampLogoOffset(offsetX, 0),
      offsetY: clampLogoOffset(offsetY, 0),
    },
  };

  useEffect(() => {
    if (!errorMsg) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Branding Configuration Issue',
      message: errorMsg,
      userTaskPrompt: 'Check the uploaded logo file format/size or branding fields and try saving again.',
      source: 'LogosSlogansAdminTab',
      dedupeKey: 'logos-slogans-error',
    });
    setErrorMsg(null);
  }, [errorMsg]);

  // Load configuration for the selected key
  const loadKeyConfig = (key: string) => {
    const all = getCustomBranding();
    const current = all[key] || DEFAULT_BRANDING[key] || DEFAULT_BRANDING.global;
    setLogoUrl(resolveEffectiveLogoUrl(key, current.logoUrl));
    setMainTitle(current.mainTitle || 'SPORTECH');
    setServiceText(current.serviceText || 'EDUCATION');
    setSlogan(current.slogan || '“Lets Transform Players Together”');
    setObjectFit(current.objectFit || 'contain');
    setLogoScale(clampLogoScale(current.logoScale, 1));
    setOffsetX(clampLogoOffset(current.offsetX, 0));
    setOffsetY(clampLogoOffset(current.offsetY, 0));
    setIsCloudCustom(isCloudSyncedBrandKey(key));
  };

  useEffect(() => {
    hasUnsavedEditsRef.current = false;
    loadKeyConfig(selectedKey);
  }, [selectedKey]);

  useEffect(() => {
    return subscribeToBrandingChanges(() => {
      setIsCloudCustom(isCloudSyncedBrandKey(selectedKey));
      if (!hasUnsavedEditsRef.current) {
        loadKeyConfig(selectedKey);
      }
    });
  }, [selectedKey]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (PNG, JPG, SVG, or WEBP).');
      return;
    }

    setUploading(true);
    setErrorMsg(null);
    try {
      const result = await readAndProcessLogoImage(file, 512);
      hasUnsavedEditsRef.current = true;
      setLogoUrl(result.dataUrl);
      setOffsetX(0);
      setOffsetY(0);
      setSuccessMsg(
        result.trimmed
          ? `Logo "${result.fileName}" centered & blank outer margins auto-trimmed! Click "Save Branding Changes" to persist permanently.`
          : `Logo "${result.fileName}" loaded & centered cleanly! Click "Save Branding Changes" to persist permanently.`
      );
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err) {
      console.info('Failed to read image:', err);
      setErrorMsg('Failed to process image file from your computer. Please try another image.');
    } finally {
      setUploading(false);
    }
  };

  const handleTrimCurrentMargins = async () => {
    if (!logoUrl.trim()) return;
    setTrimming(true);
    setErrorMsg(null);
    try {
      const res = await trimExistingLogoSource(logoUrl.trim(), 512);
      if (res.trimmed) {
        hasUnsavedEditsRef.current = true;
        setLogoUrl(res.dataUrl);
        setOffsetX(0);
        setOffsetY(0);
        setSuccessMsg('Logo centered inside a square frame & blank outer margins trimmed! Click "Save Branding Changes" to persist.');
      } else {
        setSuccessMsg('Logo is already centered cleanly inside its border (drag or adjust Zoom below to frame it).');
      }
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch {
      setErrorMsg('Could not crop remote cross-origin image; use the Logo Zoom slider below to scale it inside the border.');
    } finally {
      setTrimming(false);
    }
  };

  const handleSelectFitMode = async (mode: 'contain' | 'cover' | 'fill') => {
    hasUnsavedEditsRef.current = true;
    setObjectFit(mode);
    if ((mode === 'cover' || mode === 'fill') && logoScale < 1) {
      setLogoScale(1);
    }
    const src = logoUrl.trim();
    if (src.startsWith('data:image/') && !src.startsWith('data:image/svg+xml')) {
      try {
        const res = await trimExistingLogoSource(src, 512);
        if (res.trimmed) {
          setLogoUrl(res.dataUrl);
          setSuccessMsg('Blank outer padding trimmed so the logo fills the border properly! Click "Save Branding Changes" to persist permanently.');
          setTimeout(() => setSuccessMsg(null), 4000);
        }
      } catch {
        // Ignore if trimming isn't applicable
      }
    }
  };

  const handleSave = async () => {
    const trimmedLogo = resolveEffectiveLogoUrl(selectedKey, logoUrl);
    if (trimmedLogo.length > 450000) {
      setErrorMsg('Logo image exceeds the 450 KB cloud storage limit. Please upload a smaller image or provide an image URL.');
      return;
    }

    const updated: ServiceBranding = {
      logoUrl: trimmedLogo,
      mainTitle: mainTitle.trim() || 'SPORTECH',
      serviceText: serviceText.trim() || 'EDUCATION',
      slogan: slogan.trim() || '“Lets Transform Players Together”',
      objectFit,
      logoScale: clampLogoScale(logoScale, 1),
      offsetX: clampLogoOffset(offsetX, 0),
      offsetY: clampLogoOffset(offsetY, 0),
    };

    setSaving(true);
    setErrorMsg(null);
    try {
      await educationService.saveSiteBrandingEntry(selectedKey, updated, user?.uid);
      hasUnsavedEditsRef.current = false;
      setIsCloudCustom(true);
      setSuccessMsg(
        `Saved "${selectedKey.toUpperCase()}" branding! It will remain unchanged across all runtimes until you update or delete it.`
      );
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to save branding changes.'));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      await educationService.deleteSiteBrandingEntry(selectedKey);
      hasUnsavedEditsRef.current = false;
      setIsCloudCustom(false);
      loadKeyConfig(selectedKey);
      setSuccessMsg(`Deleted custom branding for "${selectedKey.toUpperCase()}" and reverted to default across all runtimes.`);
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to delete custom branding.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Header Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white border border-stone-200/90 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              Brand & Visual Identity Customizer
            </span>
            <span className="text-xs text-slate-500 font-medium">· Top-Left Header & Academies</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Logos and Slogans Management
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
            Upload custom high-resolution logos from your computer or enter a direct image URL. You can adjust the container fit so your emblem fills the border container fully, and update brand names and slogans.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openCertificatePreview}
            className="px-4 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-xs"
          >
            <Award className="w-3.5 h-3.5 text-amber-700" />
            <span>Preview Certificate Award</span>
          </button>
          {onOpenPartnerLogos && (
            <button
              type="button"
              onClick={onOpenPartnerLogos}
              className="px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Manage Partner & Benchmark Logos</span>
            </button>
          )}
          {openBrandModal && (
            <button
              type="button"
              onClick={openBrandModal}
              className="px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs flex items-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Open Pop-up Editor</span>
            </button>
          )}
        </div>
      </div>

      {/* Notification Banners */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-3 shadow-xs animate-in fade-in font-medium">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left / Main Configuration Column */}
        <div className="lg:col-span-7 space-y-6">
          <div className="p-6 rounded-2xl bg-white border border-stone-200/90 shadow-xs space-y-6">
            
            {/* 1. Target Selector */}
            <div>
              <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  1. Select Academy or Brand Target:
                </label>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border inline-flex items-center gap-1 ${
                    isCloudCustom
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  <CloudCheck className="w-3 h-3" />
                  <span>{isCloudCustom ? 'Cloud Saved (All Runtimes)' : 'Using Built-in Default'}</span>
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'global', label: 'Global / All' },
                  { id: 'code-academy', label: 'Code Academy' },
                  { id: 'coach-education', label: 'Coaches Academy' },
                  { id: 'athlete-education', label: 'Athlete Academy' },
                  { id: 'referees-academy', label: 'Referees Academy' },
                  { id: 'sportech-podcast', label: 'Podcast' },
                  { id: 'sportech-shop', label: 'Sportech Shop' },
                  // Fitness administrators come with piece F3; until then only the super admin.
                  ...(isSuperAdmin ? [{ id: 'sportech-fitness', label: 'Sportech Fitness' }] : []),
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedKey(item.id)}
                    className={`p-2.5 rounded-xl border text-xs font-semibold text-center transition-all cursor-pointer ${
                      selectedKey === item.id
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {selectedKey === 'sportech-fitness' && (
                <p className="mt-3 rounded-xl border border-blue-200 bg-[#EEF3FF] p-3 text-sm text-slate-800">
                  Sportech Fitness is still being built. Visitors do not see this logo or slogan yet.
                </p>
              )}
            </div>

            {/* 2. Image Source (Upload from computer or URL) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  2. Logo Image Upload or URL:
                </label>
                <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setUploadMode('upload')}
                    className={`px-3 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                      uploadMode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Local File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode('url')}
                    className={`px-3 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                      uploadMode === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    <span>Image URL</span>
                  </button>
                </div>
              </div>

              {uploadMode === 'upload' ? (
                <div className="border-2 border-dashed border-blue-300 hover:border-blue-500 rounded-2xl p-6 text-center bg-blue-50/30 hover:bg-blue-50/60 transition-colors">
                  <input
                    type="file"
                    id="admin-tab-logo-file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <label
                    htmlFor="admin-tab-logo-file"
                    className="cursor-pointer flex flex-col items-center justify-center space-y-2"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md">
                      {uploading ? (
                        <RefreshCw className="w-6 h-6 animate-spin" />
                      ) : (
                        <Upload className="w-6 h-6" />
                      )}
                    </div>
                    <div>
                      <span className="font-bold text-slate-900 block text-xs">
                        Click to choose an image from your computer
                      </span>
                      <span className="text-[11px] text-slate-500 block mt-0.5">
                        Supports PNG, JPG, SVG, or WEBP (Automatically fits into the container)
                      </span>
                    </div>
                  </label>
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    type="url"
                    value={logoUrl}
                    onChange={(e) => {
                      hasUnsavedEditsRef.current = true;
                      setLogoUrl(e.target.value);
                    }}
                    onBlur={async () => {
                      const candidate = logoUrl.trim();
                      if (!candidate || candidate.startsWith('data:') || candidate.endsWith('.svg')) return;
                      try {
                        const res = await trimExistingLogoSource(candidate, 512, 'square');
                        if (res.trimmed) {
                          hasUnsavedEditsRef.current = true;
                          setLogoUrl(res.dataUrl);
                        }
                      } catch {
                        // Cross-origin URL without CORS; keep original URL safely
                      }
                    }}
                    placeholder="https://example.com/logo.png"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-xs text-slate-900 bg-white"
                  />
                  <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
                    <span>Default Presets:</span>
                    <button
                      type="button"
                      onClick={() => {
                        hasUnsavedEditsRef.current = true;
                        setLogoUrl('/assets/sportech_coach_logo.svg');
                      }}
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      Coach Pitch SVG
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hasUnsavedEditsRef.current = true;
                        setLogoUrl('/assets/aistudio/Code_Academy_No_BG_a3a491cc.png');
                      }}
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      Code Academy PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hasUnsavedEditsRef.current = true;
                        setLogoUrl('/assets/aistudio/Sportech_Coach_Education_No_BG_99fe7aea.png');
                      }}
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      Coach Emblem PNG
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hasUnsavedEditsRef.current = true;
                        setLogoUrl('/assets/sportech_athlete_logo.svg');
                      }}
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      Athlete Star SVG
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hasUnsavedEditsRef.current = true;
                        setLogoUrl('/assets/sportech_podcast_logo.svg');
                      }}
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      Podcast Crest SVG
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hasUnsavedEditsRef.current = true;
                        setLogoUrl('/assets/shop/Sportech_Shop_Logo.png');
                      }}
                      className="text-blue-600 hover:underline cursor-pointer"
                    >
                      Shop Emblem PNG
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Border Container Fitting & Size Scaling */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  3. Container Border Fit:
                </label>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={handleTrimCurrentMargins}
                    disabled={trimming}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 border border-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                    title="Automatically crop away empty white or transparent outer margins around this logo"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>{trimming ? 'Trimming...' : 'Trim Blank Margins'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { id: 'contain', title: 'Fit Fully (Contain)', desc: 'Full image, tight fit' },
                  { id: 'cover', title: 'Edge-to-Edge (Cover)', desc: 'Fills border 100%, zero gap' },
                  { id: 'fill', title: 'Stretch to Border', desc: 'Stretches to exact bounds' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleSelectFitMode(f.id as 'contain' | 'cover' | 'fill')}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      objectFit === f.id
                        ? 'bg-blue-50 border-blue-500 text-blue-900 ring-2 ring-blue-100 shadow-xs'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-bold text-xs">{f.title}</div>
                    <div className="text-[10px] text-slate-500">{f.desc}</div>
                  </button>
                ))}
              </div>

              {/* Fine-tune Logo Zoom Inside Border */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-700">Logo Zoom Inside Border:</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[0.75, 1, 1.25, 1.5, 2].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          hasUnsavedEditsRef.current = true;
                          setLogoScale(preset);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer transition-colors ${
                          Math.abs(logoScale - preset) < 0.03
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-blue-50'
                        }`}
                      >
                        {Math.round(preset * 100)}%
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={LOGO_SCALE_MIN}
                    max={LOGO_SCALE_MAX}
                    step={0.05}
                    value={clampLogoScale(safeFiniteNumber(logoScale, 1), 1)}
                    onChange={(e) => {
                      hasUnsavedEditsRef.current = true;
                      setLogoScale(clampLogoScale(safeFiniteNumber(e.target.value, 1), 1));
                    }}
                    className="flex-1 accent-blue-600 cursor-pointer"
                    aria-label="Logo Zoom Inside Border"
                  />
                  <span className="text-xs font-extrabold text-blue-700 w-12 text-right tabular-nums">
                    {Math.round(clampLogoScale(safeFiniteNumber(logoScale, 1), 1) * 100)}%
                  </span>
                </div>
              </div>
            </div>

            {/* 4. Brand Name & Subtitle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Main Brand Name:
                </label>
                <input
                  type="text"
                  value={mainTitle}
                  onChange={(e) => {
                    hasUnsavedEditsRef.current = true;
                    setMainTitle(e.target.value);
                  }}
                  placeholder="SPORTECH"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-bold text-xs text-slate-900 bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Academy Subtitle:
                </label>
                <input
                  type="text"
                  value={serviceText}
                  onChange={(e) => {
                    hasUnsavedEditsRef.current = true;
                    setServiceText(e.target.value);
                  }}
                  placeholder="COACHES ACADEMY"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-bold text-xs text-slate-900 bg-white"
                />
              </div>
            </div>

            {/* 5. Brand Slogan */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Brand Slogan / Tagline:
              </label>
              <input
                type="text"
                value={slogan}
                onChange={(e) => {
                  hasUnsavedEditsRef.current = true;
                  setSlogan(e.target.value);
                }}
                placeholder="“Lets Transform Players Together”"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-serif italic font-semibold text-xs text-red-600 bg-white"
              />
            </div>

            {/* Actions */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
              <button
                type="button"
                disabled={saving || deleting || uploading}
                onClick={() => void handleReset()}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-700 border border-transparent hover:border-red-200 text-slate-700 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                {deleting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{deleting ? 'Deleting...' : 'Delete Custom / Reset'}</span>
              </button>

              <button
                type="button"
                disabled={saving || deleting || uploading}
                onClick={() => void handleSave()}
                className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-2 cursor-pointer"
              >
                {saving ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{saving ? 'Saving to Cloud...' : 'Save Branding Changes'}</span>
              </button>
            </div>

          </div>
        </div>

        {/* Right / Live Preview Column */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 rounded-2xl bg-white border border-stone-200/90 shadow-xs space-y-5">
            <div className="border-b border-slate-100 pb-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                Live Verification
              </span>
              <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                Exact Container Previews
              </h3>
            </div>

            {/* Preview 1: Top-left Nav Container */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-600">
                  1. Top-Left Nav Emblem & Slogan:
                </span>
                <span className="px-2 py-0.2 rounded-full text-[8.5px] font-extrabold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Automatic White BG
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-[#faf8f5] border border-stone-200/90 flex flex-col items-center text-center">
                <DraggableZoomableLogoFrame
                  shape="circle"
                  logoScale={logoScale}
                  offsetX={offsetX}
                  offsetY={offsetY}
                  disabled={!logoUrl}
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
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={mainTitle}
                      draggable={false}
                      style={getLogoTransformStyle(logoScale, offsetX, offsetY)}
                      className={`block w-full h-full origin-center select-none pointer-events-none ${
                        objectFit === 'cover' ? 'object-cover object-center' : objectFit === 'fill' ? 'object-fill object-center' : 'object-contain object-center'
                      }`}
                    />
                  ) : (
                    <ImageIcon className="w-8 h-8 text-slate-400" />
                  )}
                </DraggableZoomableLogoFrame>
                <div className="mt-2.5 w-full min-w-0 px-1.5">
                  <SingleLineSlogan
                    text={slogan || '“Lets Transform Players Together”'}
                    align="center"
                    maxFontSize={11}
                    minFontSize={6.5}
                    className="text-red-600 italic font-bold font-serif"
                  />
                </div>
              </div>
            </div>

            {/* Preview 2: Dashboard Welcome Banner Container */}
            <div className="space-y-2 pt-2">
              <div className="text-[11px] font-bold text-slate-600">
                2. Academy Page Banner Container:
              </div>
              <div className="p-4 rounded-2xl bg-[#faf8f5] border border-stone-200/90 space-y-3">
                <div className="flex flex-col sm:flex-row items-center gap-4 min-w-0">
                  <div className="shrink-0">
                    <DraggableZoomableLogoFrame
                      shape="circle"
                      logoScale={logoScale}
                      offsetX={offsetX}
                      offsetY={offsetY}
                      disabled={!logoUrl}
                      controlsCompact={true}
                      onChange={(next) => {
                        hasUnsavedEditsRef.current = true;
                        setLogoScale(next.logoScale);
                        setOffsetX(next.offsetX);
                        setOffsetY(next.offsetY);
                      }}
                      outerFrameClassName="rounded-full p-[3px] bg-linear-to-tr from-blue-600 via-sky-400 to-red-500 shadow-md inline-flex items-center justify-center"
                      innerStageClassName={`w-20 h-20 rounded-full bg-white flex items-center justify-center ${
                        objectFit === 'contain' ? 'p-[9%]' : 'p-0'
                      } overflow-hidden shadow-inner`}
                    >
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={mainTitle}
                          draggable={false}
                          style={getLogoTransformStyle(logoScale, offsetX, offsetY)}
                          className={`block w-full h-full origin-center select-none pointer-events-none ${
                            objectFit === 'cover' ? 'object-cover object-center' : objectFit === 'fill' ? 'object-fill object-center' : 'object-contain object-center'
                          }`}
                        />
                      ) : (
                        <ImageIcon className="w-8 h-8 text-slate-400" />
                      )}
                    </DraggableZoomableLogoFrame>
                  </div>
                  <div className="min-w-0 flex-1 w-full">
                    <SingleLineSlogan
                      text={slogan || '“Lets Transform Players Together”'}
                      align="left"
                      maxFontSize={13}
                      minFontSize={6.5}
                      className="text-red-600 font-serif font-bold italic tracking-wide"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-amber-950">
                  3. Official Certificate Award Branding:
                </span>
              </div>
              <p className="text-[11px] text-amber-900 leading-relaxed">
                Every course completion certificate automatically pairs the <strong>Global Sportech Education</strong> crest with the <strong>Course Academy</strong> crest and matches the exact course, category, and academy theme.
              </p>
              <button
                type="button"
                onClick={openCertificatePreview}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-[#245BFF] text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>Inspect Live Certificate Award &amp; Sample PDF</span>
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 text-[11px] text-blue-900 leading-relaxed">
              <strong>Automatic White Background:</strong> Every logo is automatically nested on an automatic crisp solid white canvas inside its container, ensuring 100% clarity and contrast even on dark surfaces, transparent PNGs, or custom uploads.
            </div>

          </div>
        </div>

      </div>

      {/* Live Branded Certificate Award Preview Modal */}
      <CertificateAwardModal
        isOpen={certPreviewOpen}
        onClose={() => setCertPreviewOpen(false)}
        course={SAMPLE_CERTIFICATE_COURSES[certPreviewService]}
        recipientName={user?.displayName || 'Certificate Preview'}
        userId="SPORTECH_PREVIEW_01"
        completedUnitsCount={8}
        totalUnitsCount={8}
        approvedScorePercent={94}
        approvedGradeLetter="A"
        brandingOverride={draftPreviewBranding}
        isAdminPreview
        onChangePreviewAcademy={(srv) => setCertPreviewService(srv)}
      />
    </div>
  );
};
