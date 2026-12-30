import React, { useEffect, useState } from 'react';
import {
  Trophy,
  Plus,
  Trash2,
  Edit3,
  Upload,
  Link as LinkIcon,
  Check,
  CheckCircle2,
  RefreshCw,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { SportLogo } from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import {
  normalizePartnerLogoImage,
  PARTNER_LOGO_TARGET_HEIGHT,
  PARTNER_LOGO_TARGET_WIDTH,
} from '../../utils/logoNormalizer';
import { trimExistingLogoSource } from '../../utils/fileUpload';
import {
  LOGO_SCALE_MAX,
  LOGO_SCALE_MIN,
  clampLogoOffset,
  clampLogoScale,
  getLogoTransformStyle,
} from '../../utils/branding';
import { DraggableZoomableLogoFrame } from '../DraggableZoomableLogoFrame';
import { PartnerLogosMarquee } from '../PartnerLogosMarquee';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { dispatchRuntimeNotice, safeFiniteNumber } from '../../utils/safeHelpers';

interface SportLogosAdminTabProps {
  onLogosUpdated?: () => Promise<void> | void;
}

export const SportLogosAdminTab: React.FC<SportLogosAdminTabProps> = ({
  onLogosUpdated,
}) => {
  const [logos, setLogos] = useState<SportLogo[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processingUpload, setProcessingUpload] = useState(false);

  const [editingLogo, setEditingLogo] = useState<SportLogo | null>(null);
  const [name, setName] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [logoScale, setLogoScale] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [inputMode, setInputMode] = useState<'upload' | 'url'>('upload');
  const [uploadMeta, setUploadMeta] = useState<{
    fileName: string;
    dimensions: string;
    sizeFormatted: string;
  } | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<SportLogo | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!errorMsg) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Sport Logo Issue',
      message: errorMsg,
      userTaskPrompt: 'Verify the sport logo image file or URL and your Admin permissions, then try again.',
      source: 'SportLogosAdminTab',
      dedupeKey: 'sport-logos-error',
    });
    setErrorMsg(null);
  }, [errorMsg]);

  const loadLogos = async () => {
    setLoading(true);
    try {
      const list = await educationService.getSportLogos(true);
      setLogos(list);
      if (!editingLogo) {
        setSortOrder(list.length + 1);
      }
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to load sports logos.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogos();
  }, []);

  const resetForm = (nextOrder?: number) => {
    setEditingLogo(null);
    setName('');
    setLogoUrl('');
    setSortOrder(nextOrder ?? logos.length + 1);
    setIsActive(true);
    setLogoScale(1);
    setOffsetX(0);
    setOffsetY(0);
    setUploadMeta(null);
    setErrorMsg(null);
  };

  const startEditing = (logo: SportLogo) => {
    setEditingLogo(logo);
    setName(logo.name);
    setLogoUrl(logo.logoUrl);
    setSortOrder(logo.sortOrder ?? 1);
    setIsActive(logo.isActive !== false);
    setLogoScale(clampLogoScale(logo.logoScale, 1));
    setOffsetX(clampLogoOffset(logo.offsetX, 0));
    setOffsetY(clampLogoOffset(logo.offsetY, 0));
    setUploadMeta(null);
    setErrorMsg(null);
    setInputMode(logo.logoUrl.startsWith('data:') ? 'upload' : 'url');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessingUpload(true);
    setErrorMsg(null);
    try {
      const normalized = await normalizePartnerLogoImage(
        file,
        PARTNER_LOGO_TARGET_WIDTH,
        PARTNER_LOGO_TARGET_HEIGHT
      );
      setLogoUrl(normalized.dataUrl);
      setOffsetX(0);
      setOffsetY(0);
      setUploadMeta({
        fileName: normalized.fileName,
        dimensions: `${normalized.width}×${normalized.height}px`,
        sizeFormatted: normalized.sizeFormatted,
      });
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Could not normalize the uploaded sport logo image.'));
    } finally {
      setProcessingUpload(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = name.trim();
    const trimmedUrl = logoUrl.trim();

    if (!trimmedName) {
      setErrorMsg('Please enter the sport name for the hover tooltip.');
      return;
    }
    if (!trimmedUrl) {
      setErrorMsg('Please upload a sport logo image or provide a logo image URL.');
      return;
    }
    if (trimmedUrl.length > 250000) {
      setErrorMsg('Normalized image data exceeds maximum storage limit. Please choose a smaller image.');
      return;
    }

    setSaving(true);
    try {
      if (editingLogo) {
        await educationService.updateSportLogo(editingLogo.id, {
          name: trimmedName,
          logoUrl: trimmedUrl,
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : 1,
          isActive,
          logoScale: clampLogoScale(logoScale, 1),
          offsetX: clampLogoOffset(offsetX, 0),
          offsetY: clampLogoOffset(offsetY, 0),
        });
        setSuccessMsg(`Updated sport logo for "${trimmedName}".`);
      } else {
        await educationService.saveSportLogo({
          name: trimmedName,
          logoUrl: trimmedUrl,
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : logos.length + 1,
          isActive,
          logoScale: clampLogoScale(logoScale, 1),
          offsetX: clampLogoOffset(offsetX, 0),
          offsetY: clampLogoOffset(offsetY, 0),
        });
        setSuccessMsg(`Added "${trimmedName}" to the Our Sports Offer marquee.`);
      }

      const refreshed = await educationService.getSportLogos(true);
      setLogos(refreshed);
      resetForm(refreshed.length + 1);
      if (onLogosUpdated) await onLogosUpdated();
      setTimeout(() => setSuccessMsg(null), 4500);
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to save sport logo.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (logo: SportLogo) => {
    setErrorMsg(null);
    try {
      await educationService.updateSportLogo(logo.id, {
        isActive: logo.isActive === false,
      });
      await loadLogos();
      if (onLogosUpdated) await onLogosUpdated();
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to update sport logo visibility.'));
    }
  };

  const handleReorder = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= logos.length) return;

    const current = logos[index];
    const swap = logos[targetIndex];
    setErrorMsg(null);
    try {
      await Promise.all([
        educationService.updateSportLogo(current.id, { sortOrder: targetIndex + 1 }),
        educationService.updateSportLogo(swap.id, { sortOrder: index + 1 }),
      ]);
      await loadLogos();
      if (onLogosUpdated) await onLogosUpdated();
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to reorder sport logos.'));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await educationService.deleteSportLogo(deleteTarget.id);
      if (editingLogo?.id === deleteTarget.id) {
        resetForm(Math.max(1, logos.length));
      }
      setSuccessMsg(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadLogos();
      if (onLogosUpdated) await onLogosUpdated();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to delete sport logo.'));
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
              <Trophy className="w-3.5 h-3.5 text-blue-600" />
              Homepage Sports Showcase
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Our Sports Offer Logos
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
            Add, edit, reorder, or remove logos for the sports offered under "Our Sports Offer" on the landing page. Every uploaded logo is automatically resized to {PARTNER_LOGO_TARGET_WIDTH}×{PARTNER_LOGO_TARGET_HEIGHT}px for uniform consistency, with tooltip-only sport names on hover.
          </p>
          <p className="text-xs text-slate-700 font-semibold mt-2 max-w-2xl leading-relaxed">
            This is the one list of sports. What you add, rename, reorder or hide here also changes in the course form, the Coaches page, the menus, the footer, the Podcast and the Shop. A sport you delete disappears from those lists; courses that use it keep it.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadLogos()}
          className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh List</span>
        </button>
      </div>

      {/* Feedback Alerts */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-3 shadow-xs font-medium">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Create / Update Form */}
        <form
          noValidate
          onSubmit={handleSubmit}
          className="lg:col-span-5 p-6 rounded-3xl bg-white border border-stone-200/90 shadow-xs space-y-5 h-fit"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              {editingLogo ? <Edit3 className="w-4 h-4 text-blue-600" /> : <Plus className="w-4 h-4 text-blue-600" />}
              <span>{editingLogo ? 'Edit Sport Logo' : 'Add Sport Logo'}</span>
            </h3>
            {editingLogo && (
              <button
                type="button"
                onClick={() => resetForm()}
                className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>

          {/* Sport Name (Tooltip Text) */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              Sport Discipline Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              placeholder="e.g. Football, Athletics, Volleyball, Basketball, Netball"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs text-slate-900 bg-white"
              required
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Shown exclusively as a hover/focus tooltip on the landing page (no static text labels).
            </p>
          </div>

          {/* Logo Upload / URL Mode */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Sport Logo Image *
              </label>
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setInputMode('upload')}
                  className={`px-3 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    inputMode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('url')}
                  className={`px-3 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    inputMode === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  <span>Image URL</span>
                </button>
              </div>
            </div>

            {inputMode === 'upload' ? (
              <div className="border-2 border-dashed border-blue-300 hover:border-blue-500 rounded-2xl p-5 text-center bg-blue-50/30 hover:bg-blue-50/60 transition-colors">
                <input
                  type="file"
                  id="sport-logo-file-input"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label
                  htmlFor="sport-logo-file-input"
                  className="cursor-pointer flex flex-col items-center justify-center space-y-2"
                >
                  <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                    {processingUpload ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <Upload className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <span className="font-bold text-slate-900 block text-xs">
                      {processingUpload ? 'Resizing & Normalizing Logo...' : 'Click to upload sport logo'}
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      PNG, JPG, WEBP, or SVG — auto-resized to uniform {PARTNER_LOGO_TARGET_WIDTH}×{PARTNER_LOGO_TARGET_HEIGHT}px
                    </span>
                  </div>
                </label>
              </div>
            ) : (
              <input
                type="url"
                value={logoUrl}
                onChange={(e) => {
                  setLogoUrl(e.target.value);
                  setUploadMeta(null);
                }}
                onBlur={async () => {
                  const candidate = logoUrl.trim();
                  if (!candidate || candidate.startsWith('data:')) return;
                  try {
                    const trimmedRes = await trimExistingLogoSource(
                      candidate,
                      PARTNER_LOGO_TARGET_WIDTH,
                      'rectangular'
                    );
                    if (trimmedRes.trimmed && trimmedRes.dataUrl !== candidate) {
                      setLogoUrl(trimmedRes.dataUrl);
                    }
                  } catch {
                    // CORS-protected external URLs keep their raw URL and center via CSS object-contain object-center
                  }
                }}
                placeholder="https://example.org/football-emblem.png"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-xs text-slate-900 bg-white"
              />
            )}

            {/* Uniform Normalized Preview (Interactive Drag + Zoom Inside Border) */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-stone-200 space-y-3">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-semibold text-slate-700">
                  Normalized Display Preview (Drag &amp; Zoom)
                </span>
                {uploadMeta && (
                  <span className="text-emerald-700 font-semibold">
                    {uploadMeta.dimensions} · {uploadMeta.sizeFormatted}
                  </span>
                )}
              </div>
              <div className="flex justify-center">
                <DraggableZoomableLogoFrame
                  shape="rect"
                  logoScale={logoScale}
                  offsetX={offsetX}
                  offsetY={offsetY}
                  disabled={!logoUrl}
                  controlsCompact={true}
                  onChange={(next) => {
                    setLogoScale(next.logoScale);
                    setOffsetX(next.offsetX);
                    setOffsetY(next.offsetY);
                  }}
                  outerFrameClassName="w-44 h-20 px-4 py-2.5 rounded-2xl bg-white border border-stone-200 flex items-center justify-center overflow-hidden"
                  innerStageClassName="w-full h-full flex items-center justify-center"
                >
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={name || 'Sport logo preview'}
                      title={name || 'Sport logo preview'}
                      draggable={false}
                      style={getLogoTransformStyle(logoScale, offsetX, offsetY)}
                      className="block w-full h-full object-contain object-center select-none pointer-events-none"
                    />
                  ) : (
                    <ImageIcon className="w-6 h-6 text-slate-300" />
                  )}
                </DraggableZoomableLogoFrame>
              </div>
              <div className="pt-2 border-t border-stone-200/80 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
                  <span>Zoom Inside Border</span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {[0.75, 1, 1.25, 1.5, 2].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={!logoUrl}
                        onClick={() => setLogoScale(preset)}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-pointer disabled:opacity-40 transition-colors ${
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
                <div className="flex items-center gap-2.5">
                  <input
                    type="range"
                    min={LOGO_SCALE_MIN}
                    max={LOGO_SCALE_MAX}
                    step={0.05}
                    disabled={!logoUrl}
                    value={clampLogoScale(safeFiniteNumber(logoScale, 1), 1)}
                    onChange={(e) =>
                      setLogoScale(clampLogoScale(safeFiniteNumber(e.target.value, 1), 1))
                    }
                    className="flex-1 accent-blue-600 cursor-pointer disabled:opacity-40"
                    aria-label="Sport Logo Zoom Inside Border"
                  />
                  <span className="text-[11px] font-extrabold text-blue-700 w-10 text-right tabular-nums">
                    {Math.round(clampLogoScale(safeFiniteNumber(logoScale, 1), 1) * 100)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Sort Order & Active Status */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Display Order
              </label>
              <input
                type="number"
                min={0}
                max={10000}
                value={sortOrder}
                onChange={(e) => setSortOrder(Math.max(0, parseInt(e.target.value || '0', 10)))}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs text-slate-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                Visibility
              </label>
              <button
                type="button"
                onClick={() => setIsActive(!isActive)}
                className={`w-full px-3.5 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-slate-100 border-slate-300 text-slate-600'
                }`}
              >
                {isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{isActive ? 'Visible on Home' : 'Hidden'}</span>
              </button>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            {editingLogo && (
              <button
                type="button"
                onClick={() => resetForm()}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
              >
                Reset
              </button>
            )}
            <button
              type="submit"
              disabled={saving || processingUpload}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-sm flex items-center gap-2 cursor-pointer"
            >
              {saving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{editingLogo ? 'Update Sport Logo' : 'Add Sport Logo'}</span>
            </button>
          </div>
        </form>

        {/* Right: Existing Sport Logos CRUD List + Live Marquee Preview */}
        <div className="lg:col-span-7 space-y-6">
          {/* Live Marquee Preview */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Live "Our Sports Offer" Preview (Hover any logo for tooltip)
              </span>
              <span className="text-[11px] text-slate-500">
                {logos.filter((l) => l.isActive !== false).length} active
              </span>
            </div>
            <PartnerLogosMarquee
              title="Our Sports Offer"
              ariaLabel="Our Sports Offer"
              emptyMessage="Sports discipline logos will slide here once added in the Admin Console."
              logos={
                editingLogo
                  ? logos.map((item) =>
                      item.id === editingLogo.id
                        ? {
                            ...item,
                            name: name.trim() || item.name,
                            logoUrl: logoUrl.trim() || item.logoUrl,
                            isActive,
                            logoScale,
                            offsetX,
                            offsetY,
                          }
                        : item
                    )
                  : logos
              }
              loading={loading}
            />
          </div>

          {/* Managed Sport Logos Directory */}
          <div className="p-6 rounded-3xl bg-white border border-stone-200/90 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Saved Sports Offered ({logos.length})
              </h3>
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-500">
                Loading saved sports logos...
              </div>
            ) : logos.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Trophy className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500">
                  No sports logos added yet. Use the form on the left to add your first sport discipline logo.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {logos.map((logo, idx) => (
                  <div
                    key={logo.id}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between gap-3 ${
                      editingLogo?.id === logo.id
                        ? 'border-blue-500 bg-blue-50/30 ring-1 ring-blue-500'
                        : 'border-stone-200 bg-slate-50/50 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-32 h-14 px-3 py-1.5 rounded-xl bg-white border border-stone-200 flex items-center justify-center shrink-0 overflow-hidden">
                        <img
                          src={logo.logoUrl}
                          alt={logo.name}
                          title={logo.name}
                          style={getLogoTransformStyle(logo.logoScale, logo.offsetX, logo.offsetY)}
                          className={`block w-full h-full object-contain object-center ${logo.isActive === false ? 'opacity-40 grayscale' : ''}`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-slate-900 truncate" title={logo.name}>
                          {logo.name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                          <span>Order #{logo.sortOrder ?? idx + 1}</span>
                          <span>·</span>
                          <span className={logo.isActive === false ? 'text-amber-700 font-medium' : 'text-emerald-700 font-medium'}>
                            {logo.isActive === false ? 'Hidden' : 'Visible'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-stone-200/70">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleReorder(idx, -1)}
                          disabled={idx === 0}
                          title="Move earlier"
                          className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-slate-100 disabled:opacity-35 text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReorder(idx, 1)}
                          disabled={idx === logos.length - 1}
                          title="Move later"
                          className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-slate-100 disabled:opacity-35 text-slate-600 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(logo)}
                          title={logo.isActive === false ? 'Show on landing page' : 'Hide from landing page'}
                          className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-slate-100 text-slate-600 cursor-pointer"
                        >
                          {logo.isActive === false ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditing(logo)}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-stone-200 hover:border-blue-300 text-blue-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(logo)}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-red-50 border border-stone-200 hover:border-red-300 text-red-600 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmDialogModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Sport Logo"
        message={`Are you sure you want to remove "${deleteTarget?.name || 'this sport logo'}" from Our Sports Offer?`}
        confirmLabel="Delete Logo"
        isProcessing={deleting}
        onClose={() => { if (!deleting) setDeleteTarget(null); }}
        onConfirm={confirmDelete}
      />
    </div>
  );
};
