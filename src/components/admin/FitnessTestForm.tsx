import React, { useState } from 'react';
import { EXERCISE_EQUIPMENT, EXERCISE_LIMITS } from '../../services/fitness/fitnessExercisesService';
import { NEW_TEST, TEST_MEASURES, fitnessTestsAdminService, hasTimeLimit, testProblem, testToInput, type FitnessTest, type TestInput } from '../../services/fitness/fitnessTestsService';
import { extractYouTubeVideoId } from '../../utils/streamEmbed';
import {
  AdminLeave, AdminWindow, adminCancel, adminEdit, adminError, adminPanel, adminPrimary, adminUpload, adminDelete, adminIconRed, adminWarn, fieldHint, fieldInput, fieldLabel, fieldLabelNote, fieldSelect,
} from './fitnessAdminUi';
import { FitnessVideo } from '../fitness/FitnessVideo';
import { SessionLanguageField } from './SessionLanguageField';
import { LineList } from './FitnessExerciseForm';


/** Add or change one fitness test. */
export const FitnessTestForm: React.FC<{ test: FitnessTest | null; onClose: (saved: boolean) => void }> = ({ test, onClose }) => {
  const [form, setForm] = useState<TestInput>(() => (test ? testToInput(test) : NEW_TEST));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [changed, setChanged] = useState(false);
  const change = (part: Partial<TestInput>) => {
    setForm((f) => ({ ...f, ...part }));
    setChanged(true);
    setError('');
    setLeaving(false);
  };
  const leave = () => (changed ? setLeaving(true) : onClose(false));
  const videoId = extractYouTubeVideoId(form.videoLink);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = testProblem(form);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      if (test) await fitnessTestsAdminService.update(test.id, form);
      else await fitnessTestsAdminService.create(form);
      onClose(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The test was not saved. Please try again.');
      setBusy(false);
    }
  };
  const choice = (key: 'measure' | 'equipment', label: string, options: Record<string, string>) => (
    <div>
      <label htmlFor={`ft-${key}`} className={fieldLabel}>{label}</label>
      <select id={`ft-${key}`} value={form[key]} onChange={(e) => change({ [key]: e.target.value } as Partial<TestInput>)} className={fieldSelect()}>
        {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </div>
  );

  return (
    <AdminWindow eyebrow="Fitness Test Management" title={test ? `Edit Fitness Test: ${test.name}` : 'Add New Fitness Test'} locked={busy} onClose={leave}>
    <form onSubmit={(e) => void save(e)} noValidate className="space-y-4 text-xs">
      <section className="space-y-4">
        <div>
          <label htmlFor="ft-name" className={fieldLabel}>Name</label>
          <input id="ft-name" value={form.name} maxLength={EXERCISE_LIMITS.name} onChange={(e) => change({ name: e.target.value })} className={fieldInput()} />
        </div>
        <div>
          <label htmlFor="ft-video" className={fieldLabel}>YouTube video link</label>
          <input id="ft-video" type="url" inputMode="url" value={form.videoLink} maxLength={300} placeholder="https://youtu.be/…" onChange={(e) => change({ videoLink: e.target.value })} aria-describedby="ft-video-hint" className={fieldInput({ invalid: Boolean(form.videoLink.trim()) && !videoId })} />
          <p id="ft-video-hint" className={fieldHint}>On YouTube, open the video, press Share, then Copy link. Use only your own videos or videos you may use.</p>
        </div>
        <SessionLanguageField id="ft-language" language={form.language} captions={form.englishCaptions} onChange={change} />
        {videoId && <div className="max-w-md"><FitnessVideo youtubeId={videoId} language={form.language} name={form.name || 'New fitness test'} /></div>}
      </section>

      <section className={adminPanel}>
        {choice('measure', 'What is measured?', TEST_MEASURES)}
        {hasTimeLimit(form.measure) && (
          <div>
            <label htmlFor="ft-limit" className={fieldLabel}>Time limit in seconds <span className={fieldLabelNote}>(optional)</span></label>
            <input id="ft-limit" inputMode="numeric" value={form.timeLimit} maxLength={4} onChange={(e) => change({ timeLimit: e.target.value })} aria-describedby="ft-limit-hint" className={fieldInput()} />
            <p id="ft-limit-hint" className={fieldHint}>For example 60 for one minute. The test page then shows a clock. Leave it empty for no limit.</p>
          </div>
        )}
        {test && <p className="text-xs text-slate-500">When people have saved results, these two stay as they are, so old and new results can be compared.</p>}
      </section>

      <section className={adminPanel}>
        <LineList id="ft-step" label="Steps" one="Step" hint="Short sentences. The video shows the rest." list={form.steps} most={EXERCISE_LIMITS.steps} onChange={(steps) => change({ steps })} />
        <LineList id="ft-safe" label="Safety tips" one="Safety tip" hint="What must people watch out for, and when must they stop?" list={form.safetyTips} most={EXERCISE_LIMITS.safetyTips} onChange={(safetyTips) => change({ safetyTips })} />
      </section>

      <section className={adminPanel}>
        {choice('equipment', 'Equipment', EXERCISE_EQUIPMENT)}
        {form.equipment !== 'none' && (
          <div>
            <label htmlFor="ft-note" className={fieldLabel}>What is needed? <span className={fieldLabelNote}>(optional)</span></label>
            <input id="ft-note" value={form.equipmentNote} maxLength={EXERCISE_LIMITS.equipmentNote} placeholder="For example: measuring tape" onChange={(e) => change({ equipmentNote: e.target.value })} className={fieldInput()} />
          </div>
        )}
      </section>

      <section className={adminPanel}>
        <label className="flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={form.isShown} onChange={(e) => change({ isShown: e.target.checked })} className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600" />
          <span><span className="block text-xs font-semibold text-slate-900">Show this test</span><span className="block text-xs text-slate-500">Hidden tests are only here in the admin panel.</span></span>
        </label>
      </section>

      {error && <p role="alert" className={adminError}>{error}</p>}
      <div className="pt-3 flex justify-end gap-2 border-t border-slate-200">
        <button type="button" disabled={busy} onClick={leave} className={adminCancel}>Cancel</button>
        <button type="submit" disabled={busy} className={adminPrimary}>{busy ? 'Saving…' : test ? 'Save Test Changes' : 'Create Fitness Test'}</button>
      </div>
    </form>
    <AdminLeave open={leaving} onStay={() => setLeaving(false)} onLeave={() => onClose(false)} />
    </AdminWindow>
  );
};
