import React, { useEffect, useMemo, useState } from 'react';
import { Save, Send, Trash2, Upload } from 'lucide-react';
import { EXERCISE_LEVELS, EXERCISE_LIMITS, fitnessExercisesService, type FitnessExercise } from '../../services/fitness/fitnessExercisesService';
import {
  PROGRAMME_AUDIENCES, PROGRAMME_GOALS, PROGRAMME_LIMITS, fitnessProgrammesService, newProgramme, otherLanguages, priceOf, programmeProblem,
  type FitnessProgramme, type ProgrammeInput,
} from '../../services/fitness/fitnessProgrammesService';
import { readAndCompressImage } from '../../utils/fileUpload';
import {
  AdminLeave, AdminWindow, adminCancel, adminEdit, adminError, adminPanel, adminPrimary, adminUpload, adminDelete, adminIconRed, adminWarn, fieldHint, fieldInput, fieldLabel, fieldLabelNote, fieldSelect,
} from './fitnessAdminUi';
import { FitnessPlanEditor } from './FitnessPlanEditor';
import { SessionLanguageField } from './SessionLanguageField';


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

  const leave = () => (changed || newPrice ? setLeaving(true) : onClose(''));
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
    <AdminWindow wide eyebrow="Programme Management" title={programme ? `Edit Programme: ${programme.name}` : 'Add New Programme'} locked={busy === 'save'} onClose={leave}>
    <form onSubmit={(e) => { e.preventDefault(); void save(false); }} noValidate className="space-y-4 text-xs">
      {programme?.status === 'returned' && <p className={`whitespace-pre-line ${adminError}`}><strong>Sent back by {programme.checkedByName || 'the checker'}:</strong> {programme.note}</p>}
      {programme?.status === 'approved' && <p className={adminWarn}>This programme is approved. If you change it, it is hidden until it is checked again. People who bought it keep the version of now until then. Only the price can change without a new check.</p>}

      <section className="space-y-4">
        <div><label htmlFor="pr-name" className={fieldLabel}>Name</label><input id="pr-name" value={form.name} maxLength={PROGRAMME_LIMITS.name} onChange={(e) => change({ name: e.target.value })} className={fieldInput()} /></div>
        <div><label htmlFor="pr-summary" className={fieldLabel}>Short text</label><textarea id="pr-summary" rows={3} value={form.summary} maxLength={PROGRAMME_LIMITS.summary} placeholder="What do people get, in one or two sentences?" onChange={(e) => change({ summary: e.target.value })} className={fieldInput({ extra: 'min-h-[64px]' })} /></div>
        <SessionLanguageField id="pr-language" language={form.language} onChange={change} />
        <div className="grid gap-4 sm:grid-cols-3">{choice('level', 'Level', EXERCISE_LEVELS)}{choice('goal', 'Goal', PROGRAMME_GOALS)}{choice('audience', 'For whom', PROGRAMME_AUDIENCES)}</div>
        <div>
          <label htmlFor="pr-price" className={fieldLabel}>Price in shillings <span className={fieldLabelNote}>(leave empty: free)</span></label>
          <input id="pr-price" inputMode="numeric" value={price} maxLength={12} placeholder="For example: 20,000" aria-describedby="pr-price-hint" onChange={(e) => { setPrice(e.target.value); setNewPrice(true); setLeaving(false); setError(''); }} className={fieldInput()} />
          <p id="pr-price-hint" className={fieldHint}>People pay once and keep the programme. The first training day is always free to try. Who trained with it while it was free keeps it.</p>
        </div>
        <div>
          <span className={fieldLabel}>Picture <span className={fieldLabelNote}>(optional)</span></span>
          {form.picture && <img src={form.picture} alt="Picture of the programme" className="mb-2 aspect-video w-full max-w-md rounded-xl object-cover" />}
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className={adminUpload}><Upload className="h-4 w-4 shrink-0" aria-hidden="true" />{busy === 'file' ? 'Opening the picture…' : form.picture ? 'Choose another picture' : 'Choose a picture'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void pickFile(e)} disabled={busy !== ''} className="sr-only" /></label>
            {form.picture && <button type="button" onClick={() => change({ picture: null })} className={adminDelete}><Trash2 className="h-4 w-4" aria-hidden="true" />Remove picture</button>}
          </div>
        </div>
      </section>

      {library ? <FitnessPlanEditor plan={form.plan} exercises={library} language={form.language} onChange={(plan) => change({ plan })} /> : (
        <section className={`${adminPanel} text-center text-xs`}>{loadError ? <><p role="alert">{loadError}</p><button type="button" onClick={() => setAttempt((n) => n + 1)} className={adminPrimary}>Try again</button></> : <p role="status">Loading your exercises…</p>}</section>
      )}

      {mixed && <p className={adminWarn}>{mixed} You can still save it.</p>}
      {error && <p role="alert" className={adminError}>{error}</p>}
      <div className="pt-3 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200">
        <p className="w-full text-[11px] text-slate-500 sm:mr-auto sm:w-auto">A checker looks at the programme first. After that it can be shown.</p>
        <button type="button" disabled={busy === 'save'} onClick={leave} className={adminCancel}>Cancel</button>
        <button type="submit" disabled={busy !== '' || !library} className={`${adminEdit} !px-4 !py-2`}><Save className="w-3.5 h-3.5" aria-hidden="true" />Save, finish later</button>
        <button type="button" onClick={() => void save(true)} disabled={busy !== '' || !library} className={adminPrimary}><Send className="w-3.5 h-3.5" aria-hidden="true" />{busy === 'save' ? 'Saving…' : 'Save and send for checking'}</button>
      </div>
    </form>
    <AdminLeave open={leaving} onStay={() => setLeaving(false)} onLeave={() => onClose('')} />
    </AdminWindow>
  );
};
