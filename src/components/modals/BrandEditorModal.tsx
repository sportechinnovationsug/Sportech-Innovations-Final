import React, { useState, useEffect } from 'react';
import {
  X,
  Upload,
  Link as LinkIcon,
  Check,
  RefreshCw,
  Image as ImageIcon,
  Edit3,
  Maximize2,
  Trash2,
  CloudCheck,
} from 'lucide-react';
import { ServiceId } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import {
  hasAcademyAdminAccess,
  hasPlatformAdminAccess,
  RbacContext,
} from '../../utils/rbac';
import {
  DEFAULT_BRANDING,
  LOGO_SCALE_MAX,
  LOGO_SCALE_MIN,
  ServiceBranding,
  SiteBrandingKey,
  clampLogoOffset,
  clampLogoScale,
  getCustomBranding,
  getLogoTransformStyle,
  isCloudSyncedBrandKey,
  resolveEffectiveLogoUrl,
  subscribeToBrandingChanges,
} from '../../utils/branding';
import { readAndProcessLogoImage, trimExistingLogoSource } from '../../utils/fileUpload';
import { notifyPopupError, safeFiniteNumber } from '../../utils/safeHelpers';
import { SingleLineSlogan } from '../SportechLogo';
import { DraggableZoomableLogoFrame } from '../DraggableZoomableLogoFrame';
import { PopupMessageNotice } from '../PopupMessageNotice';

interface BrandEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialService?: ServiceId | 'global' | SiteBrandingKey;
}

export const BrandEditorModal: React.FC<BrandEditorModalProps> = ({
  isOpen,
  onClose,
  initialService = 'global',
}) => {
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

  const allTargetOptions = [
    { id: 'global', label: 'Global / All' },
    { id: 'code-academy', label: 'Code Academy' },
    { id: 'coach-education', label: 'Coaches Academy' },
    { id: 'athlete-education', label: 'Athlete Academy' },
    { id: 'referees-academy', label: 'Referees Academy' },
    { id: 'sportech-podcast', label: 'Podcast' },
    { id: 'sportech-shop', label: 'Sportech Shop' },
    { id: 'sportech-fitness', label: 'Sportech Fitness (not public yet)' },
  ];

  const isTargetAuthorized = (targetId: string): boolean => {
    if (!user || !isAdmin) return false;
    if (isSuperAdmin) return true;
    if (targetId === 'sportech-fitness') return false; // its own administrators come with piece F3
    if (targetId === 'global') return hasPlatformAdminAccess(rbacCtx, 'sportech-education');
    if (targetId === 'sportech-podcast') return hasPlatformAdminAccess(rbacCtx, 'sportech-podcast');
    if (targetId === 'sportech-shop') return hasPlatformAdminAccess(rbacCtx, 'sportech-shop');
    return hasAcademyAdminAccess(rbacCtx, targetId as ServiceId);
  };

  const allowedTargetOptions = allTargetOptions.filter((t) => isTargetAuthorized(t.id));

  const [selectedKey, setSelectedKey] = useState<string>(
    initialService && initialService !== 'sportech-innovations' ? initialService : 'global'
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
  const [uploadError, setUploadErrorState] = useState<string | null>(null);
  const setUploadError = (msg: string | null) => {
    setUploadErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Brand Logo Upload Issue',
        where: 'Brand Logo Editor · Logo Upload',
        message: msg,
        source: 'BrandEditorModal',
      });
    }
  };
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const requested = initialService && initialService !== 'sportech-innovations' ? initialService : 'global';
      if (isTargetAuthorized(requested)) {
        setSelectedKey(requested);
      } else if (allowedTargetOptions.length > 0) {
        setSelectedKey(allowedTargetOptions[0].id);
      }
    }
  }, [isOpen, initialService]);

  // Sync state when modal opens or selected key changes
  useEffect(() => {
    if (isOpen) {
      const allBranding = getCustomBranding();
      const current = allBranding[selectedKey] || DEFAULT_BRANDING[selectedKey] || DEFAULT_BRANDING.global;
      setLogoUrl(resolveEffectiveLogoUrl(selectedKey, current.logoUrl));
      setMainTitle(current.mainTitle || 'SPORTECH');
      setServiceText(current.serviceText || 'EDUCATION');
      setSlogan(current.slogan || '“Lets Transform Players Together”');
      setObjectFit(current.objectFit || 'contain');
      setLogoScale(clampLogoScale(current.logoScale, 1));
      setOffsetX(clampLogoOffset(current.offsetX, 0));
      setOffsetY(clampLogoOffset(current.offsetY, 0));
      setIsCloudCustom(isCloudSyncedBrandKey(selectedKey));
      setUploadError(null);
      setSuccessMessage(null);
    }
  }, [isOpen, selectedKey]);

  useEffect(() => {
    if (!isOpen) return;
    return subscribeToBrandingChanges(() => {
      setIsCloudCustom(isCloudSyncedBrandKey(selectedKey));
    });
  }, [isOpen, selectedKey]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (PNG, JPG, SVG, or WEBP).');
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const result = await readAndProcessLogoImage(file, 512);
      setLogoUrl(result.dataUrl);
      setOffsetX(0);
      setOffsetY(0);
      setSuccessMessage(
        result.trimmed
          ? `Logo "${result.fileName}" centered & blank outer margins auto-trimmed!`
          : `Logo "${result.fileName}" loaded & centered cleanly! Ready to save.`
      );
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      console.info('Failed to read image:', err);
      setUploadError('Failed to read image file from your computer. Please try another image.');
    } finally {
      setUploading(false);
    }
  };

  const handleTrimCurrentMargins = async () => {
    if (!logoUrl.trim()) return;
    setTrimming(true);
    setUploadError(null);
    try {
      const res = await trimExistingLogoSource(logoUrl.trim(), 512);
      if (res.trimmed) {
        setLogoUrl(res.dataUrl);
        setOffsetX(0);
        setOffsetY(0);
        setSuccessMessage('Logo centered in a square frame & blank outer margins trimmed!');
      } else {
        setSuccessMessage('Logo is already centered cleanly inside its border (drag or adjust Zoom below to frame it).');
      }
      setTimeout(() => setSuccessMessage(null), 3500);
    } catch {
      setUploadError('Could not inspect remote cross-origin pixels; use the Zoom slider below to enlarge inside the border.');
    } finally {
      setTrimming(false);
    }
  };

  const handleSelectFitMode = async (mode: 'contain' | 'cover' | 'fill') => {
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
          setSuccessMessage('Blank outer padding trimmed so the logo fills the border properly!');
          setTimeout(() => setSuccessMessage(null), 3500);
        }
      } catch {
        // Ignore if trimming isn't applicable
      }
    }
  };

  const handleSave = async () => {
    if (!isTargetAuthorized(selectedKey)) {
      setUploadError('Access denied: you do not have Administrator permissions to modify branding for this platform or academy.');
      return;
    }
    const trimmedLogo = resolveEffectiveLogoUrl(selectedKey, logoUrl);
    if (trimmedLogo.length > 450000) {
      setUploadError('The logo image is too large for cloud persistence. Please upload a smaller image or use an image URL.');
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
    setUploadError(null);
    try {
      await educationService.saveSiteBrandingEntry(selectedKey, updated, user?.uid);
      setIsCloudCustom(true);
      setSuccessMessage('Saved to Cloud! Your logo, name & slogan will remain active across all runtimes until updated or deleted.');
      setTimeout(() => {
        setSuccessMessage(null);
        onClose();
      }, 900);
    } catch (err) {
      setUploadError(getReadableErrorMessage(err, 'Failed to save branding. Please verify your Admin permissions.'));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!isTargetAuthorized(selectedKey)) {
      setUploadError('Access denied: you do not have Administrator permissions to reset branding for this platform or academy.');
      return;
    }
    setDeleting(true);
    setUploadError(null);
    try {
      await educationService.deleteSiteBrandingEntry(selectedKey);
      const def = DEFAULT_BRANDING[selectedKey] || DEFAULT_BRANDING.global;
      setLogoUrl(def.logoUrl);
      setMainTitle(def.mainTitle);
      setServiceText(def.serviceText);
      setSlogan(def.slogan);
      setObjectFit(def.objectFit || 'contain');
      setLogoScale(clampLogoScale(def.logoScale, 1));
      setOffsetX(clampLogoOffset(def.offsetX, 0));
      setOffsetY(clampLogoOffset(def.offsetY, 0));
      setIsCloudCustom(false);
      setSuccessMessage('Custom branding deleted and reverted to authentic default across all runtimes.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err) {
      setUploadError(getReadableErrorMessage(err, 'Failed to delete custom branding.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900 flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="p-6 bg-linear-to-r from-slate-900 via-blue-950 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-400/40 flex items-center justify-center text-blue-300">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold leading-tight">
                Edit Top-Left Logo, Brand & Slogan
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Upload your local image or provide a URL to update the top-left emblem and slogan.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          
          {/* Success Message */}
          {successMessage && (
            <PopupMessageNotice
              variant="success"
              title="Branding Updated"
              message={successMessage}
              onDismiss={() => setSuccessMessage(null)}
            />
          )}

          {/* Error Message */}
          {uploadError && (
            <PopupMessageNotice
              variant="error"
              title="Branding Upload Notice"
              message={uploadError}
              onDismiss={() => setUploadError(null)}
            />
          )}

          {/* Select Which Academy Brand to Edit */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-2">
              Select Academy / Brand Target:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {allowedTargetOptions.map((item) => (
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
            {allowedTargetOptions.length === 0 && (
              <p className="text-[11px] text-red-600 font-semibold mt-2">
                Your account does not hold branding administrator permissions for any academy or platform.
              </p>
            )}
          </div>

          {/* Live Preview Box with Border Container & Automatic White Background */}
          <div className="p-5 rounded-2xl bg-[#faf8f5] border border-stone-200/90 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Live Preview (Exact Top-Left Container):
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase border flex items-center gap-1 ${
                    isCloudCustom
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  <CloudCheck className="w-2.5 h-2.5" />
                  <span>{isCloudCustom ? 'Cloud Saved (Permanent)' : 'Built-in Default'}</span>
                </span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                  <Check className="w-2.5 h-2.5" />
                  <span>Automatic White Background</span>
                </span>
              </div>
            </div>
            <div className="p-4 bg-white rounded-2xl border border-stone-200 flex flex-col items-center text-center">
              {/* Circular Emblem with Blue-to-Red ring gradient border (Interactive Drag + Zoom) */}
              <DraggableZoomableLogoFrame
                shape="circle"
                logoScale={logoScale}
                offsetX={offsetX}
                offsetY={offsetY}
                disabled={!logoUrl}
                onChange={(next) => {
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

              {/* Slogan only below the logo, shrunk to fit one single line */}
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

          {/* Logo Upload / URL Tabs */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Logo Image Source:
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
              <div className="border-2 border-dashed border-blue-300 hover:border-blue-500 rounded-2xl p-6 text-center bg-blue-50/40 hover:bg-blue-50/70 transition-colors">
                <input
                  type="file"
                  id="logo-file-input"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <label
                  htmlFor="logo-file-input"
                  className="cursor-pointer flex flex-col items-center justify-center space-y-2"
                >
                  <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md">
                    {uploading ? (
                      <RefreshCw className="w-6 h-6 animate-spin" />
                    ) : (
                      <Upload className="w-6 h-6" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <span className="font-bold text-slate-900 block">
                      Click to choose image from your computer
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Supports PNG, JPG, SVG, or WEBP (Automatically fits into logo container)
                    </span>
                  </div>
                </label>
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  onBlur={async () => {
                    const candidate = logoUrl.trim();
                    if (!candidate || candidate.startsWith('data:') || candidate.endsWith('.svg')) return;
                    try {
                      const res = await trimExistingLogoSource(candidate, 512, 'square');
                      if (res.trimmed) {
                        setLogoUrl(res.dataUrl);
                      }
                    } catch {
                      // External cross-origin URL without CORS; leave as-is
                    }
                  }}
                  placeholder="https://example.com/my-logo.png"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-xs"
                />
                <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
                  <span>Presets:</span>
                  <button
                    type="button"
                    onClick={() => setLogoUrl('/assets/sportech_coach_logo.svg')}
                    className="text-blue-600 underline cursor-pointer"
                  >
                    Coach Pitch
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoUrl('/assets/aistudio/Code_Academy_No_BG_a3a491cc.png')}
                    className="text-blue-600 underline cursor-pointer"
                  >
                    Code Academy
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoUrl('/assets/aistudio/Sportech_Coach_Education_No_BG_99fe7aea.png')}
                    className="text-blue-600 underline cursor-pointer"
                  >
                    Coach Emblem
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoUrl('/assets/sportech_athlete_logo.svg')}
                    className="text-blue-600 underline cursor-pointer"
                  >
                    Athlete Star
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoUrl('/assets/sportech_podcast_logo.svg')}
                    className="text-blue-600 underline cursor-pointer"
                  >
                    Podcast Crest
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoUrl('/assets/shop/Sportech_Shop_Logo.png')}
                    className="text-blue-600 underline cursor-pointer"
                  >
                    Shop Emblem
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Border Fit Selection & Size Scaling */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Logo Fit within Border Container:
              </label>
              {logoUrl && (
                <button
                  type="button"
                  onClick={handleTrimCurrentMargins}
                  disabled={trimming}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-blue-700 border border-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-50"
                  title="Automatically crop away blank white or transparent outer margins"
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>{trimming ? 'Trimming...' : 'Trim Blank Margins'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { id: 'contain', label: 'Fit Fully (Contain)', desc: 'Full image, tight fit' },
                { id: 'cover', label: 'Edge-to-Edge (Cover)', desc: 'Fills border 100%, zero gap' },
                { id: 'fill', label: 'Stretch to Border', desc: 'Exact border bounds' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleSelectFitMode(f.id as 'contain' | 'cover' | 'fill')}
                  className={`p-2 rounded-xl border text-left cursor-pointer transition-all ${
                    objectFit === f.id
                      ? 'bg-blue-50 border-blue-500 text-blue-900 ring-2 ring-blue-100 shadow-xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-bold text-xs">{f.label}</div>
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
                      onClick={() => setLogoScale(preset)}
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
                  onChange={(e) => setLogoScale(clampLogoScale(safeFiniteNumber(e.target.value, 1), 1))}
                  className="flex-1 accent-blue-600 cursor-pointer"
                  aria-label="Logo Zoom Inside Border"
                />
                <span className="text-xs font-extrabold text-blue-700 w-12 text-right tabular-nums">
                  {Math.round(clampLogoScale(safeFiniteNumber(logoScale, 1), 1) * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Brand Name Input */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Main Brand Name:
              </label>
              <input
                type="text"
                value={mainTitle}
                onChange={(e) => setMainTitle(e.target.value)}
                placeholder="SPORTECH"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-bold text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Academy Subtitle:
              </label>
              <input
                type="text"
                value={serviceText}
                onChange={(e) => setServiceText(e.target.value)}
                placeholder="COACHES ACADEMY"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-bold text-xs"
              />
            </div>
          </div>

          {/* Slogan Input */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              Brand Slogan / Tagline:
            </label>
            <input
              type="text"
              value={slogan}
              onChange={(e) => setSlogan(e.target.value)}
              placeholder="“Lets Transform Players Together”"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-serif italic font-semibold text-xs text-red-600"
            />
          </div>

        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={saving || deleting || uploading}
            onClick={() => void handleReset()}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-red-50 border border-slate-300 hover:border-red-300 text-slate-700 hover:text-red-700 font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {deleting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            <span>{deleting ? 'Deleting...' : 'Delete Custom / Reset'}</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving || deleting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || deleting || uploading}
              onClick={() => void handleSave()}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md flex items-center gap-2 cursor-pointer"
            >
              {saving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{saving ? 'Saving to Cloud...' : 'Save & Apply'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
