import React, { useState } from 'react';
import { ArrowLeft, Plus, Save, Trash2, Upload } from 'lucide-react';
import {
  EXERCISE_BODY_PARTS, EXERCISE_EQUIPMENT, EXERCISE_LEVELS, EXERCISE_LIMITS, NEW_EXERCISE, exerciseProblem,
  fitnessExercisesService, toInput, type ExerciseInput, type FitnessExercise,
} from '../../services/fitness/fitnessExercisesService';
import { readAndCompressImage } from '../../utils/fileUpload';
import { extractYouTubeVideoId } from '../../utils/streamEmbed';
import { fieldHint, fieldInput, fieldLabel, fieldLabelNote, fieldSelect } from '../common/formStyles';
import { FitnessVideo } from '../fitness/FitnessVideo';
import { SessionLanguageField } from './SessionLanguageField';

const box = 'space-y-4 rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6';
const line = 'inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border px-4 text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-50';

export const LineList: React.FC<{ id: string; label: string; one: string; hint: string; list: string[]; most: number; onChange: (list: string[]) => void }> = ({ id, label, one, hint, list, most, onChange }) => (
  <fieldset>
    <legend className={fieldLabel}>{label}</legend>
    <p className={`${fieldHint} !mt-0 mb-2`}>{hint}</p>
    <ol className="space-y-2">
      {list.map((t, i) => (
        <li key={i} className="flex items-center gap-2">
          <span className="w-5 shrink-0 text-center text-[14px] font-bold text-[#245BFF]" aria-hidden="true">{i + 1}</span>
          <input id={`${id}-${i}`} aria-label={`${one} ${i + 1}`} value={t} maxLength={EXERCISE_LIMITS.line} onChange={(e) => onChange(list.map((x, k) => (k === i ? e.target.value : x)))} className={fieldInput()} />
          <button type="button" onClick={() => onChange(list.length > 1 ? list.filter((_, k) => k !== i) : [''])} aria-label={`Delete ${one.toLowerCase()} ${i + 1}`} className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border border-[#D21F2B]/40 text-[#D21F2B] hover:bg-[#FBE9EA]"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
        </li>
      ))}
    </ol>
    <button type="button" disabled={list.length >= most} onClick={() => onChange([...list, ''])} className={`${line} mt-2 border-[#245BFF] text-[#245BFF] hover:bg-[#EEF2FF]`}><Plus className="h-4 w-4" aria-hidden="true" />Add {one.toLowerCase()}</button>
  </fieldset>
);

/** Add or change one exercise. */
export const FitnessExerciseForm: React.FC<{ exercise: FitnessExercise | null; onClose: (saved: boolean) => void }> = ({ exercise, onClose }) => {
  const [form, setForm] = useState<ExerciseInput>(() => (exercise ? toInput(exercise) : NEW_EXERCISE));
  const [busy, setBusy] = useState<'' | 'file' | 'save'>('');
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [changed, setChanged] = useState(false);
  const change = (part: Partial<ExerciseInput>) => {
    setForm((f) => ({ ...f, ...part }));
    setChanged(true);
    setError('');
    setLeaving(false);
  };
  const videoId = extractYouTubeVideoId(form.videoLink);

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

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = exerciseProblem(form);
    if (problem) return setError(problem);
    setBusy('save');
    try {
      if (exercise) await fitnessExercisesService.update(exercise.id, form);
      else await fitnessExercisesService.create(form);
      onClose(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The exercise was not saved. Please try again.');
      setBusy('');
    }
  };

  const choice = <K extends 'level' | 'bodyPart' | 'equipment'>(key: K, label: string, options: Record<string, string>) => (
    <div>
      <label htmlFor={`ex-${key}`} className={fieldLabel}>{label}</label>
      <select id={`ex-${key}`} value={form[key]} onChange={(e) => change({ [key]: e.target.value } as Partial<ExerciseInput>)} className={fieldSelect()}>
        {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </div>
  );

  return (
    <form onSubmit={(e) => void save(e)} noValidate className="space-y-5">
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => (changed && !leaving ? setLeaving(true) : onClose(false))} aria-label="Back to all exercises" className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#C9CAC4] bg-white hover:bg-[#F7F7F2]"><ArrowLeft className="h-5 w-5" aria-hidden="true" /></button>
        <h3 className="min-w-0 break-words text-[18px] font-bold text-black">{exercise ? exercise.name : 'New exercise'}</h3>
      </div>
      {leaving && <p role="alert" className="rounded-[12px] bg-[#FFF6E0] p-3 text-[14px] font-medium text-[#6B4500]">Your changes are not saved. Press the arrow again to leave without saving.</p>}

      {exercise?.isShown && <p className="rounded-[12px] bg-[#FFF6E0] p-3 text-[14px] text-[#6B4500]">If an approved programme uses this exercise, a change hides that programme until it is checked again.</p>}

      <section className={box}>
        <div>
          <label htmlFor="ex-name" className={fieldLabel}>Name</label>
          <input id="ex-name" value={form.name} maxLength={EXERCISE_LIMITS.name} onChange={(e) => change({ name: e.target.value })} className={fieldInput()} />
        </div>
        <div>
          <label htmlFor="ex-video" className={fieldLabel}>YouTube video link</label>
          <input id="ex-video" type="url" inputMode="url" value={form.videoLink} maxLength={300} placeholder="https://youtu.be/…" onChange={(e) => change({ videoLink: e.target.value })} aria-describedby="ex-video-hint" className={fieldInput({ invalid: Boolean(form.videoLink.trim()) && !videoId })} />
          <p id="ex-video-hint" className={fieldHint}>On YouTube, open the video, press Share, then Copy link. Use only your own videos or videos you may use.</p>
        </div>
        <SessionLanguageField id="ex-language" language={form.language} captions={form.englishCaptions} onChange={change} />
        {videoId && <div className="max-w-md"><FitnessVideo youtubeId={videoId} picture={form.picture} language={form.language} name={form.name || 'New exercise'} /></div>}
        <div>
          <span className={fieldLabel}>Picture <span className={fieldLabelNote}>(optional; without one, the YouTube picture is used)</span></span>
          {form.picture && !videoId && <img src={form.picture} alt="Picture of the exercise" className="mb-2 aspect-video w-full max-w-md rounded-[14px] object-cover" />}
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className={`${line} border-dashed border-[#8A8D93] text-[#245BFF] focus-within:ring-[3px] focus-within:ring-[#245BFF]/30 hover:bg-[#EEF2FF]`}>
              <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />{busy === 'file' ? 'Opening the picture…' : form.picture ? 'Choose another picture' : 'Choose a picture'}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void pickFile(e)} disabled={busy !== ''} className="sr-only" />
            </label>
            {form.picture && <button type="button" onClick={() => change({ picture: null })} className={`${line} border-[#D21F2B]/40 text-[#D21F2B] hover:bg-[#FBE9EA]`}><Trash2 className="h-4 w-4" aria-hidden="true" />Remove picture</button>}
          </div>
        </div>
      </section>

      <section className={box}>
        <LineList id="ex-step" label="Steps" one="Step" hint="Short sentences. The video shows the rest." list={form.steps} most={EXERCISE_LIMITS.steps} onChange={(steps) => change({ steps })} />
        <LineList id="ex-safe" label="Safety tips" one="Safety tip" hint="What must people watch out for, and when must they stop?" list={form.safetyTips} most={EXERCISE_LIMITS.safetyTips} onChange={(safetyTips) => change({ safetyTips })} />
      </section>

      <section className={box}>
        <div className="grid gap-4 sm:grid-cols-3">
          {choice('level', 'Level', EXERCISE_LEVELS)}
          {choice('bodyPart', 'Body part', EXERCISE_BODY_PARTS)}
          {choice('equipment', 'Equipment', EXERCISE_EQUIPMENT)}
        </div>
        {form.equipment !== 'none' && (
          <div>
            <label htmlFor="ex-note" className={fieldLabel}>What is needed? <span className={fieldLabelNote}>(optional)</span></label>
            <input id="ex-note" value={form.equipmentNote} maxLength={EXERCISE_LIMITS.equipmentNote} placeholder="For example: ball, 4 cones" onChange={(e) => change({ equipmentNote: e.target.value })} className={fieldInput()} />
          </div>
        )}
      </section>

      <section className={box}>
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
          <input type="checkbox" checked={form.isShown} onChange={(e) => change({ isShown: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-[#245BFF]" />
          <span><span className="block text-[15px] font-semibold text-black">Show this exercise</span><span className="block text-[14px] text-[#5E6168]">Hidden exercises are only for administrators. While Fitness is not open, visitors see none of them.</span></span>
        </label>
        {error && <p role="alert" className="rounded-[12px] bg-[#FBE9EA] p-3 text-[14px] font-medium text-[#A5131D]">{error}</p>}
        <button type="submit" disabled={busy !== ''} className="btn-primary min-h-[46px] w-full gap-2 px-6 text-[14px] disabled:opacity-60 sm:w-auto"><Save className="h-4 w-4" aria-hidden="true" />{busy === 'save' ? 'Saving…' : 'Save exercise'}</button>
      </section>
    </form>
  );
};
