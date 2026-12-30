import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Link as LinkIcon, RefreshCw, Save, Sliders, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import {
  DEFAULT_BRANDING, LOGO_SCALE_MAX, LOGO_SCALE_MIN, clampLogoScale, getCustomBranding, getLogoTransformStyle, isCloudSyncedBrandKey,
  normalizeBrandingEntry, resolveEffectiveLogoUrl, subscribeToBrandingChanges, type ServiceBranding,
} from '../../utils/branding';
import { isSafeMediaUrl } from '../../utils/fileSecurity';
import { readAndProcessLogoImage, trimExistingLogoSource } from '../../utils/fileUpload';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { DraggableZoomableLogoFrame } from '../DraggableZoomableLogoFrame';
import { AdminBadge, AdminHead, AdminNotice, adminCard, adminDelete, adminPanel, adminPlain, adminPrimary, fieldInput, fieldLabel, type AdminNote } from './fitnessAdminUi';
import { SportechFitnessLogo } from '../fitness/SportechFitnessLogo';

const KEY = 'sportech-fitness';
const STANDARD = DEFAULT_BRANDING[KEY].logoUrl;
const FITS = [['contain', 'Fit Fully (Contain)'], ['cover', 'Fill Circle (Cover)'], ['fill', 'Stretch (Fill)']] as const;
const choice = (on: boolean) => `px-3 py-2 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${on ? 'bg-blue-600 text-white border-blue-600 shadow-xs' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'}`;
const current = () => normalizeBrandingEntry(KEY, getCustomBranding()[KEY]);

/** Sportech Fitness, piece F1: add, change and delete the logo, name and slogan. */
export const FitnessBrandSection: React.FC = () => {
  const { user } = useAuth();
  const [brand, setBrand] = useState<ServiceBranding>(current);
  const [isOwn, setIsOwn] = useState(() => isCloudSyncedBrandKey(KEY));
  const [busy, setBusy] = useState<'' | 'file' | 'trim' | 'save' | 'delete'>('');
  const [source, setSource] = useState<'upload' | 'link'>('upload');
  /** The address of a logo that could not be shown. */
  const [broken, setBroken] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState<AdminNote>(null);
  const edited = useRef(false);

  useEffect(
    () =>
      subscribeToBrandingChanges(() => {
        setIsOwn(isCloudSyncedBrandKey(KEY));
        if (!edited.current) setBrand(current());
      }),
    []
  );

  const change = (part: Partial<ServiceBranding>) => {
    edited.current = true;
    setNote(null);
    setBrand((b) => ({ ...b, ...part }));
  };

  const run = async (what: 'file' | 'trim' | 'save' | 'delete', job: () => Promise<string>, problem: string) => {
    setBusy(what);
    setNote(null);
    try {
      setNote({ ok: true, text: await job() });
    } catch (err) {
      setNote({ ok: false, text: getReadableErrorMessage(err, problem) });
    } finally {
      setBusy('');
    }
  };

  const pickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void run('file', async () => {
      const logo = await readAndProcessLogoImage(file, 512, 'square');
      change({ logoUrl: logo.dataUrl, logoScale: 1, offsetX: 0, offsetY: 0 });
      return 'The new logo is shown in the preview. Press “Save Changes” to keep it.';
    }, 'This picture could not be used. Please choose a PNG, JPG, SVG, WebP or GIF file of at most 5 MB.');
  };

  const src = resolveEffectiveLogoUrl(KEY, brand.logoUrl);
  const trim = () =>
    run('trim', async () => {
      const logo = await trimExistingLogoSource(src, 512, 'square');
      if (!logo.trimmed) return 'There is no blank space to cut off.';
      change({ logoUrl: logo.dataUrl, offsetX: 0, offsetY: 0 });
      return 'The blank space is cut off. Press “Save Changes” to keep it.';
    }, 'This logo cannot be cut here. Use the zoom, or upload the file instead of a link.');

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brand.mainTitle.trim() || !brand.serviceText.trim() || !brand.slogan.trim()) {
      setNote({ ok: false, text: 'Please fill in both words and the slogan.' });
      return;
    }
    if (!isSafeMediaUrl(src) && !src.startsWith('data:image/')) {
      setNote({ ok: false, text: 'The link must be the full address of a picture and start with https://' });
      return;
    }
    if (broken === src) {
      setNote({ ok: false, text: 'This link does not show a picture. Please check it, or upload the file.' });
      return;
    }
    void run('save', async () => {
      await educationService.saveSiteBrandingEntry(KEY, brand, user?.uid);
      edited.current = false;
      setIsOwn(true);
      setBrand(current());
      return 'Saved.';
    }, 'The changes were not saved. Please try again.');
  };

  const remove = () =>
    run('delete', async () => {
      await educationService.deleteSiteBrandingEntry(KEY);
      edited.current = false;
      setIsOwn(false);
      setBrand(current());
      return 'Deleted. The standard Fitness logo and slogan are back.';
    }, 'Your logo could not be deleted. Please try again.').then(() => setConfirm(false));

  return (
    <form onSubmit={save} className="space-y-6">
      <AdminHead title="Logo, Name and Slogan" badges={<AdminBadge tone={isOwn ? 'green' : 'slate'}>{isOwn ? 'Your own logo' : 'Standard logo'}</AdminBadge>} text="Add, change and delete the logo, name and slogan of Sportech Fitness." />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <section className={`${adminCard} lg:col-span-7`}>
        <div>
          <h3 className="text-base font-bold text-slate-900">Your logo and texts</h3>
          <p className="mt-1 text-xs text-slate-500">{isOwn ? 'You are using your own logo and texts.' : 'You are using the standard logo and texts.'}</p>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`${fieldLabel} !mb-0`}>Logo (upload, link or standard logo)</span>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" aria-pressed={src === STANDARD} onClick={() => change({ logoUrl: STANDARD, logoScale: 1, offsetX: 0, offsetY: 0, objectFit: 'contain' })} className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${src === STANDARD ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>Standard logo</button>
              <div role="group" aria-label="Where the logo comes from" className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {([['upload', 'Upload', Upload], ['link', 'URL', LinkIcon]] as const).map(([id, label, Icon]) => (
                  <button key={id} type="button" aria-pressed={source === id} onClick={() => setSource(id)} className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer ${source === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}><Icon className="w-3 h-3" aria-hidden="true" />{label}</button>
                ))}
              </div>
            </div>
          </div>
          {source === 'upload' ? (
            <div className="relative border-2 border-dashed border-slate-300 hover:border-blue-500 focus-within:border-blue-600 rounded-2xl p-6 text-center bg-slate-50 transition-colors">
              <input type="file" accept="image/*,.svg" aria-label="Upload a logo" onChange={pickFile} disabled={busy !== ''} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
              <div className="flex flex-col items-center gap-2">
                <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">{busy === 'file' ? <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" /> : <ImageIcon className="w-5 h-5" aria-hidden="true" />}</div>
                <div>
                  <p className="text-xs font-bold text-slate-800">{busy === 'file' ? 'Opening the logo…' : 'Click or drop a PNG, SVG, JPG, WebP or GIF logo'}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">At most 5 MB. Blank space around the logo is cut off by itself.</p>
                </div>
              </div>
            </div>
          ) : (
            <input type="url" inputMode="url" aria-label="Link to a logo" value={/^https?:/i.test(brand.logoUrl) ? brand.logoUrl : ''} maxLength={2000} onChange={(e) => change({ logoUrl: e.target.value.trim() || STANDARD })} placeholder="https://example.com/sportech-fitness-logo.png" className={fieldInput()} />
          )}
        </div>
        <div className={adminPanel}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700"><Sliders className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />Fit and zoom in the circle</span>
            <button type="button" onClick={() => void trim()} disabled={busy !== ''} className={`${adminPlain} !bg-white`}><RefreshCw className={`w-3 h-3 ${busy === 'trim' ? 'animate-spin' : ''}`} aria-hidden="true" />{busy === 'trim' ? 'Trimming…' : 'Trim Blank Margins'}</button>
          </div>
          <div role="group" aria-label="How the logo fits" className="grid grid-cols-3 gap-2">
            {FITS.map(([id, label]) => <button key={id} type="button" aria-pressed={(brand.objectFit || 'contain') === id} onClick={() => change({ objectFit: id })} className={choice((brand.objectFit || 'contain') === id)}>{label}</button>)}
          </div>
          <div className="space-y-1.5">
            <label htmlFor="fit-zoom" className="flex items-center justify-between text-[11px] font-semibold text-slate-700"><span>Logo zoom</span><span className="text-blue-700 tabular-nums">{Math.round((brand.logoScale ?? 1) * 100)}%</span></label>
            <input id="fit-zoom" type="range" min={LOGO_SCALE_MIN} max={LOGO_SCALE_MAX} step="0.05" value={brand.logoScale ?? 1} onChange={(e) => change({ logoScale: clampLogoScale(Number(e.target.value), 1) })} className="w-full accent-blue-600 cursor-pointer" />
            <div className="flex flex-wrap gap-1.5">
              {[0.75, 1, 1.25, 1.5, 2].map((z) => <button key={z} type="button" onClick={() => change({ logoScale: z })} className={`${choice(Math.abs((brand.logoScale ?? 1) - z) < 0.04)} !px-2 !py-0.5 !text-[10px]`}>{z * 100}%</button>)}
            </div>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="fit-main" className={fieldLabel}>First word</label>
            <input id="fit-main" value={brand.mainTitle} maxLength={100} onChange={(e) => change({ mainTitle: e.target.value })} className={fieldInput()} />
          </div>
          <div>
            <label htmlFor="fit-service" className={fieldLabel}>Second word</label>
            <input id="fit-service" value={brand.serviceText} maxLength={120} onChange={(e) => change({ serviceText: e.target.value })} className={fieldInput()} />
          </div>
        </div>
        <div>
          <label htmlFor="fit-slogan" className={fieldLabel}>Slogan</label>
          <input id="fit-slogan" value={brand.slogan} maxLength={240} onChange={(e) => change({ slogan: e.target.value })} className={fieldInput()} />
        </div>
        <AdminNotice note={note} onClose={() => setNote(null)} />
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
          <button type="button" onClick={() => setConfirm(true)} disabled={!isOwn || busy !== ''} className={`${adminDelete} !px-4 !py-2`}><Trash2 className="h-4 w-4" aria-hidden="true" />Delete my logo and texts</button>
          <button type="submit" disabled={busy !== ''} className={adminPrimary}><Save className="h-4 w-4" aria-hidden="true" />{busy === 'save' ? 'Saving…' : 'Save Changes'}</button>
        </div>
      </section>

      <section className={`${adminCard} lg:col-span-5`}>
        <h3 className="text-base font-bold text-slate-900">Preview</h3>
        <div className="flex flex-col items-center gap-2 rounded-xl bg-slate-50 p-5">
          <DraggableZoomableLogoFrame
            shape="circle"
            logoScale={brand.logoScale ?? 1}
            offsetX={brand.offsetX ?? 0}
            offsetY={brand.offsetY ?? 0}
            onChange={change}
            outerFrameClassName="rounded-full p-[3px] bg-linear-to-tr from-blue-600 via-sky-400 to-red-500 shadow-md inline-flex items-center justify-center"
            innerStageClassName={`w-32 h-32 rounded-full bg-white flex items-center justify-center overflow-hidden ${(brand.objectFit || 'contain') === 'contain' ? 'p-[9%]' : 'p-0'}`}
          >
            <img src={broken === src ? STANDARD : src} alt="" onError={() => setBroken(src)} draggable={false} referrerPolicy="no-referrer" style={getLogoTransformStyle(brand.logoScale, brand.offsetX, brand.offsetY)} className={`pointer-events-none block h-full w-full select-none ${brand.objectFit === 'cover' ? 'object-cover' : brand.objectFit === 'fill' ? 'object-fill' : 'object-contain'}`} />
          </DraggableZoomableLogoFrame>
          <p className="text-center text-xs text-slate-500">Drag the logo to move it, or use + and − to make it larger or smaller.</p>
        </div>
        <div className="flex justify-center rounded-xl bg-black p-5"><SportechFitnessLogo variant="dark" size="sm" overrideBranding={brand} /></div>
      </section>
      </div>

      <ConfirmDialogModal
        isOpen={confirm}
        serviceName="Sportech Fitness"
        title="Delete your logo and texts?"
        message="The standard Fitness logo, name and slogan come back. You can add your own again at any time."
        confirmLabel="Delete"
        isProcessing={busy === 'delete'}
        onConfirm={() => void remove()}
        onClose={() => setConfirm(false)}
      />
    </form>
  );
};
