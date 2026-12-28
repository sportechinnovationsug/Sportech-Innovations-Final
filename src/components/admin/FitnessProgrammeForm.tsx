import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Save, Send, Trash2, Upload } from 'lucide-react';
import { EXERCISE_LEVELS, EXERCISE_LIMITS, fitnessExercisesService, type FitnessExercise } from '../../services/fitness/fitnessExercisesService';
import {
  PROGRAMME_AUDIENCES, PROGRAMME_GOALS, PROGRAMME_LIMITS, fitnessProgrammesService, newProgramme, otherLanguages, priceOf, programmeProblem,
  type FitnessProgramme, type ProgrammeInput,
} from '../../services/fitness/fitnessProgrammesService';
import { readAndCompressImage } from '../../utils/fileUpload';
import { fieldHint, fieldInput, fieldLabel, fieldLabelNote, fieldSelect } from '../common/formStyles';
import { FitnessPlanEditor } from './FitnessPlanEditor';
import { SessionLanguageField } from './SessionLanguageField';

const box = 'space-y-4 rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6';
const line = 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border px-4 text-[14px] font-semibold';

/** Add or change one programme. */
export const FitnessProgrammeForm: React.FC<{ programme: FitnessProgramme | null; onClose: (saved: '' | 'saved' | 'sent' | 'price') => void }> = ({ programme, onClose }) => {
  const [form, setForm] = useState<ProgrammeInput>(() => programme ?? newProgramme());
  const [library, setLibrary] = useState<FitnessExercise[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<'' | 'file' | 'save'>('');
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(false);
  // The price is not part of the check, so a new price alone needs no new approval.
  const [price, setPrice] = useState(() => (programme?.priceUgx ? programme.priceUgx.toLocaleString('en-US') : ''));
  const [newPrice, setNewPrice] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Set when a new programme was saved but sending it for checking failed: the next try changes that one.
  const [savedId, setSavedId] = useState<string | null>(null);
  const byId = useMemo(() => new Map((library ?? []).map((e) => [e.id, e])), [library]);

  const mixed = library ? otherLanguages(form, byId) : '';

  useEffect(() => {
    let left = false;
    setLoadError('');
    fitnessExercisesService.list().then((l) => !left && setLibrary(l)).catch((e: Error) => !left && setLoadError(e.message));
    return () => { left = true; };
  }, [attempt]);

  const change = (part: Partial<ProgrammeInput>) => {
    setForm((f) => ({ ...f, ...part }));
    setChanged(true);
    setLeaving(false);
    setError('');
  };

  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('file');
    try {
      const { dataUrl } = await readAndCompressImage(file, 640, 0.7);
      if (dataUrl.length > EXERCISE_LIMITS.picture) throw new Error('too large');
      change({ picture: dataUrl });
    } catch {
      setError('This picture could not be used. Please choose another PNG, JPG or WebP picture.');
    } finally {
      setBusy('');
    }
  };

  const save = async (send: boolean) => {
    // Nothing changed on a programme that already waits or is approved: nothing to send again.
    const checked = !changed && (programme?.status === 'waiting' || programme?.status === 'approved');
    if (checked && !newPrice) return onClose('');
    const priceUgx = priceOf(price);
    if (priceUgx === null) return setError('The price must be between 1,000 and 5,000,000 shillings. Leave it empty for a free programme.');
    const problem = programmeProblem(form, byId, send && !checked);
    if (problem) return setError(problem);
    const input = { ...form, priceUgx };
    setBusy('save');
    try {
      const id = programme?.id ?? savedId ?? (await fitnessProgrammesService.create(input));
      setSavedId(id);
      if (programme || savedId) await fitnessProgrammesService.update(id, input);
      if (checked) return onClose('price');
      if (send) await fitnessProgrammesService.sendForCheck(id);
      onClose(send ? 'sent' : 'saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The programme was not saved. Please try again.');
      setBusy('');
    }
  };

  const choice = (key: 'level' | 'goal' | 'audience', label: string, options: Record<string, string>) => (
    <div>
      <label htmlFor={`pr-${key}`} className={fieldLabel}>{label}</label>
      <select id={`pr-${key}`} value={form[key]} onChange={(e) => change({ [key]: e.target.value } as Partial<ProgrammeInput>)} className={fieldSelect()}>{Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    </div>
  );

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(false); }} noValidate className="space-y-5">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => ((changed || newPrice) && !leaving ? setLeaving(true) : onClose(''))} aria-label="Back to all programmes" className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#C9CAC4] bg-white hover:bg-[#F7F7F2]"><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
        <h3 className="min-w-0 break-words text-[18px] font-bold text-black">{programme ? programme.name : 'New programme'}</h3>
      </div>
      {leaving && <p role="alert" className="rounded-[12px] bg-[#FFF6E0] p-3 text-[14px] font-medium text-[#6B4500]">Your changes are not saved. Press the arrow again to leave without saving.</p>}

      {programme?.status === 'returned' && <p className="whitespace-pre-line rounded-[12px] bg-[#FBE9EA] p-3 text-[14px] text-[#A5131D]"><strong>Sent back by {programme.checkedByName || 'the checker'}:</strong> {programme.note}</p>}
      {programme?.status === 'approved' && <p className="rounded-[12px] bg-[#FFF6E0] p-3 text-[14px] text-[#6B4500]">This programme is approved. If you change it, it is hidden until it is checked again. People who bought it keep the version of now until then. Only the price can change without a new check.</p>}

      <section className={box}>
        <div><label htmlFor="pr-name" className={fieldLabel}>Name</label><input id="pr-name" value={form.name} maxLength={PROGRAMME_LIMITS.name} onChange={(e) => change({ name: e.target.value })} className={fieldInput()} /></div>
        <div><label htmlFor="pr-summary" className={fieldLabel}>Short text</label><textarea id="pr-summary" rows={3} value={form.summary} maxLength={PROGRAMME_LIMITS.summary} placeholder="What do people get, in one or two sentences?" onChange={(e) => change({ summary: e.target.value })} className={fieldInput({ extra: '!h-auto min-h-[88px] py-2.5' })} /></div>
        <SessionLanguageField id="pr-language" language={form.language} onChange={change} />
        <div className="grid gap-4 sm:grid-cols-3">{choice('level', 'Level', EXERCISE_LEVELS)}{choice('goal', 'Goal', PROGRAMME_GOALS)}{choice('audience', 'For whom', PROGRAMME_AUDIENCES)}</div>
        <div>
          <label htmlFor="pr-price" className={fieldLabel}>Price in shillings <span className={fieldLabelNote}>(leave empty: free)</span></label>
          <input id="pr-price" inputMode="numeric" value={price} maxLength={12} placeholder="For example: 20,000" aria-describedby="pr-price-hint" onChange={(e) => { setPrice(e.target.value); setNewPrice(true); setLeaving(false); setError(''); }} className={fieldInput()} />
          <p id="pr-price-hint" className={fieldHint}>People pay once and keep the programme. The first training day is always free to try. Who trained with it while it was free keeps it.</p>
        </div>
        <div>
          <span className={fieldLabel}>Picture <span className={fieldLabelNote}>(optional)</span></span>
          {form.picture && <img src={form.picture} alt="Picture of the programme" className="mb-2 aspect-video w-full max-w-md rounded-[14px] object-cover" />}
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className={`${line} border-dashed border-[#8A8D93] text-[#245BFF] focus-within:ring-[3px] focus-within:ring-[#245BFF]/30 hover:bg-[#EEF2FF]`}><Upload className="h-4 w-4 shrink-0" aria-hidden="true" />{busy === 'file' ? 'Opening the picture…' : form.picture ? 'Choose another picture' : 'Choose a picture'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void pickFile(e)} disabled={busy !== ''} className="sr-only" /></label>
            {form.picture && <button type="button" onClick={() => change({ picture: null })} className={`${line} border-[#D21F2B]/40 text-[#D21F2B] hover:bg-[#FBE9EA]`}><Trash2 className="h-4 w-4" aria-hidden="true" />Remove picture</button>}
          </div>
        </div>
      </section>

      {library ? <FitnessPlanEditor plan={form.plan} exercises={library} language={form.language} onChange={(plan) => change({ plan })} /> : (
        <section className={`${box} text-center text-[14px]`}>{loadError ? <><p role="alert">{loadError}</p><button type="button" onClick={() => setAttempt((n) => n + 1)} className="btn-primary min-h-[44px] px-5 text-[14px]">Try again</button></> : <p role="status">Loading your exercises…</p>}</section>
      )}

      <section className={box}>
        {mixed && <p className="rounded-[12px] bg-[#FFF6E0] p-3 text-[14px] text-[#6B4500]">{mixed} You can still save it.</p>}
        {error && <p role="alert" className="rounded-[12px] bg-[#FBE9EA] p-3 text-[14px] font-medium text-[#A5131D]">{error}</p>}
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button type="button" onClick={() => void save(true)} disabled={busy !== '' || !library} className="btn-primary min-h-[46px] gap-2 px-6 text-[14px] disabled:opacity-60"><Send className="h-4 w-4" aria-hidden="true" />{busy === 'save' ? 'Saving…' : 'Save and send for checking'}</button>
          <button type="submit" disabled={busy !== '' || !library} className={`${line} border-[#245BFF] text-[#245BFF] hover:bg-[#EEF2FF] disabled:opacity-60`}><Save className="h-4 w-4" aria-hidden="true" />Save, finish later</button>
        </div>
        <p className="text-[13px] text-[#5E6168]">A checker looks at the programme first. After that it can be shown.</p>
      </section>
    </form>
  );
};
