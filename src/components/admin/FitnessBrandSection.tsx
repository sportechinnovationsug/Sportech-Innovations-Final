import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Save, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import {
  DEFAULT_BRANDING, getCustomBranding, getLogoTransformStyle, isCloudSyncedBrandKey, normalizeBrandingEntry,
  subscribeToBrandingChanges, type ServiceBranding,
} from '../../utils/branding';
import { readAndProcessLogoImage } from '../../utils/fileUpload';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { DraggableZoomableLogoFrame } from '../DraggableZoomableLogoFrame';
import { fieldInput, fieldLabel } from '../common/formStyles';
import { SportechFitnessLogo } from '../fitness/SportechFitnessLogo';

const KEY = 'sportech-fitness';
const current = () => normalizeBrandingEntry(KEY, getCustomBranding()[KEY]);

/** Sportech Fitness, piece F1: add, change and delete the logo, name and slogan. */
export const FitnessBrandSection: React.FC = () => {
  const { user } = useAuth();
  const [brand, setBrand] = useState<ServiceBranding>(current);
  const [isOwn, setIsOwn] = useState(() => isCloudSyncedBrandKey(KEY));
  const [busy, setBusy] = useState<'' | 'file' | 'save' | 'delete'>('');
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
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

  const run = async (what: 'file' | 'save' | 'delete', job: () => Promise<string>, problem: string) => {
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
      return 'The new logo is shown in the preview. Press “Save” to keep it.';
    }, 'This picture could not be used. Please choose a PNG, JPG or WebP picture.');
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brand.mainTitle.trim() || !brand.serviceText.trim() || !brand.slogan.trim()) {
      setNote({ ok: false, text: 'Please fill in both words and the slogan.' });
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
    <form onSubmit={save} className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <section className="space-y-5 rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6 lg:col-span-7">
        <div>
          <h3 className="text-[17px] font-bold text-black">Logo, name and slogan</h3>
          <p className="mt-1 text-[14px] text-[#5E6168]">{isOwn ? 'You are using your own logo and texts.' : 'You are using the standard logo and texts.'}</p>
        </div>
        <div>
          <span className={fieldLabel}>Logo</span>
          <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#8A8D93] px-4 py-3 text-center text-[14px] font-semibold text-[#245BFF] focus-within:ring-[3px] focus-within:ring-[#245BFF]/30 hover:bg-[#EEF2FF]">
            <Upload className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {busy === 'file' ? 'Opening the picture…' : 'Choose a picture from your phone or computer'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pickFile} disabled={busy !== ''} className="sr-only" />
          </label>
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
        {note && (
          <p role={note.ok ? 'status' : 'alert'} className={`flex items-start gap-2 rounded-[12px] p-3 text-[14px] font-medium ${note.ok ? 'bg-[#E7F3EC] text-[#0B5A2C]' : 'bg-[#FBE9EA] text-[#A5131D]'}`}>
            {note.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}{note.text}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2.5 border-t border-[#EDEDE8] pt-4 sm:flex-row sm:justify-between">
          <button type="button" onClick={() => setConfirm(true)} disabled={!isOwn || busy !== ''} className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#D21F2B]/40 px-5 text-[14px] font-semibold text-[#D21F2B] hover:bg-[#FBE9EA] disabled:cursor-not-allowed disabled:opacity-50"><Trash2 className="h-4 w-4" aria-hidden="true" />Delete my logo and texts</button>
          <button type="submit" disabled={busy !== ''} className="btn-primary min-h-[46px] gap-2 px-6 text-[14px] disabled:opacity-60"><Save className="h-4 w-4" aria-hidden="true" />{busy === 'save' ? 'Saving…' : 'Save'}</button>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6 lg:col-span-5">
        <h3 className="text-[17px] font-bold text-black">Preview</h3>
        <div className="flex flex-col items-center gap-2 rounded-xl bg-[#F7F7F2] p-5">
          <DraggableZoomableLogoFrame
            shape="circle"
            logoScale={brand.logoScale ?? 1}
            offsetX={brand.offsetX ?? 0}
            offsetY={brand.offsetY ?? 0}
            onChange={change}
            outerFrameClassName="rounded-full p-[3px] bg-linear-to-tr from-blue-600 via-sky-400 to-red-500 shadow-md inline-flex items-center justify-center"
            innerStageClassName="w-32 h-32 rounded-full bg-white flex items-center justify-center p-[9%] overflow-hidden"
          >
            <img src={brand.logoUrl} alt="" draggable={false} referrerPolicy="no-referrer" style={getLogoTransformStyle(brand.logoScale, brand.offsetX, brand.offsetY)} className="pointer-events-none block h-full w-full select-none object-contain" />
          </DraggableZoomableLogoFrame>
          <p className="text-center text-[13px] text-[#5E6168]">Drag the logo to move it, or use + and − to make it larger or smaller.</p>
        </div>
        <div className="flex justify-center rounded-xl bg-black p-5"><SportechFitnessLogo variant="dark" size="sm" overrideBranding={brand} /></div>
      </section>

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
