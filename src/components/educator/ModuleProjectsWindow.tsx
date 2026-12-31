import React, { useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, ChevronRight, Edit3, Plus, Trash2 } from 'lucide-react';
import type { Course, CourseModule, LearningMaterial } from '../../types';
import { getReadableErrorMessage } from '../../firebase/errors';
import { educationService } from '../../services/educationService';
import { orderedModules } from '../../utils/academicStructure';
import { PROJECT_MARKS, PROJECT_PARTS, PROJECTS_PER_MODULE, isModuleProject, isOpenProject, projectContent, projectsOf, readProject, type ProjectText } from '../../utils/moduleProjects';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { AdminBadge, AdminWindow, adminCancel, adminDelete, adminEdit, adminError, adminPlain, adminPrimary } from '../admin/fitnessAdminUi';

const label = 'block text-[14px] font-semibold text-slate-900';
const field = 'mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-[15px] font-normal text-slate-900 focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20';
const big = 'min-h-[44px] !text-[14px]';

interface Form extends ProjectText {
  id: string;
  title: string;
}

/** The educator or an administrator enters the five projects of each module. The learner chooses one of them. */
export const ModuleProjectsWindow: React.FC<{
  courses: Course[];
  materials: LearningMaterial[];
  startCourseId?: string;
  startModuleId?: string;
  startProjectId?: string;
  isAdmin: boolean;
  userId: string;
  userName: string;
  onChanged: () => Promise<void>;
  onClose: () => void;
}> = ({ courses, materials, startCourseId, startModuleId, startProjectId, isAdmin, userId, userName, onChanged, onClose }) => {
  const id = useId();
  const withModules = courses.filter((c) => orderedModules(c).length > 0);
  const formOf = (m: LearningMaterial): Form => ({ id: m.id, title: m.title, ...readProject(m.content) });
  const [courseId, setCourseId] = useState(() => (withModules.some((c) => c.id === startCourseId) ? startCourseId! : withModules.length === 1 ? withModules[0].id : ''));
  const [moduleId, setModuleId] = useState(startModuleId || '');
  const [form, setForm] = useState<Form | null>(() => {
    const start = materials.find((m) => m.id === startProjectId);
    return start ? formOf(start) : null;
  });
  const [guide, setGuide] = useState('');
  const [guides, setGuides] = useState<Record<string, string>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [leave, setLeave] = useState<'form' | 'window' | null>(null);
  const [toDelete, setToDelete] = useState<LearningMaterial | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState('');

  const top = useRef<HTMLDivElement>(null);
  const isWriting = Boolean(form);
  // Another list or form, or a message: the window goes back to its beginning.
  useEffect(() => {
    top.current?.parentElement?.scrollTo({ top: 0 });
  }, [isWriting, moduleId, problem, done]);

  const ids = materials.filter((m) => isModuleProject(m) && m.courseId === courseId && m.moduleId === moduleId).map((m) => m.id).join(' ');
  useEffect(() => {
    if (ids) educationService.getMarkingGuides(ids.split(' ')).then(setGuides).catch(() => setGuides({}));
  }, [ids]);
  const formId = form?.id;
  // A guide that arrives after the form was opened goes in, but never over something that was typed.
  const typedGuide = useRef(false);
  useEffect(() => {
    if (!typedGuide.current) setGuide((formId && guides[formId]) || '');
  }, [formId, guides]);

  const course = withModules.find((c) => c.id === courseId);
  const modules = orderedModules(course);
  const module: CourseModule | undefined = modules.find((m) => m.id === moduleId);
  const name = module ? `Module ${modules.indexOf(module) + 1}: ${module.title}` : '';
  const all = materials.filter((m) => isModuleProject(m) && m.courseId === courseId && m.moduleId === moduleId).sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  const counted = projectsOf(materials, courseId, moduleId);
  const open = counted.filter(isOpenProject).length;
  const free = Math.max(0, PROJECTS_PER_MODULE - counted.length);

  const set = (change: Partial<Form>) => {
    setForm((f) => (f ? { ...f, ...change } : f));
    setIsDirty(true);
  };
  const show = (next: Form | null) => {
    setForm(next);
    setIsDirty(false);
    typedGuide.current = false;
    setGuide((next?.id && guides[next.id]) || '');
    setProblem('');
    setDone('');
  };
  const back = () => (isDirty ? setLeave('form') : show(null));
  const close = () => (isDirty ? setLeave('window') : onClose());

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !course || !module) return;
    const missing = !form.title.trim() ? 'the name of the project' : PROJECT_PARTS.find((p) => !form[p.key].trim())?.heading;
    if (missing) return setProblem(`Please fill in ${missing.startsWith('the') ? missing : `“${missing}”`}.`);
    if (all.some((m) => m.id !== form.id && m.title.trim().toLowerCase() === form.title.trim().toLowerCase())) return setProblem('Another project of this module has the same name. Please use a different one.');
    const old = materials.find((m) => m.id === form.id);
    const now = new Date().toISOString();
    const id = form.id || `mat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setBusy(true);
    setProblem('');
    try {
      await educationService.saveLearningMaterial({
        ...old,
        id,
        courseId: course.id,
        courseTitle: course.title,
        serviceId: course.serviceId,
        category: course.category || undefined,
        year: module.year,
        semester: module.semester,
        moduleId: module.id,
        lessonTitle: `Whole module: ${module.title}`,
        title: form.title.trim(),
        type: 'project',
        description: form.situation.trim(),
        content: projectContent(form),
        isGradable: true,
        // The five projects of a module carry the same marks.
        totalPoints: old?.totalPoints || counted[0]?.totalPoints || (module.marking ? 100 : PROJECT_MARKS),
        format: 'text',
        publicationStatus: isAdmin ? 'published' : 'draft',
        approvalStatus: isAdmin ? 'approved' : 'pending_approval',
        submittedByRole: old?.submittedByRole || (isAdmin ? 'admin' : 'educator'),
        submittedById: old?.submittedById || userId,
        submittedByName: old?.submittedByName || userName,
        ...(isAdmin ? { reviewedById: userId, reviewedByName: userName, reviewedAt: now } : {}),
        createdBy: old?.createdBy || userId,
        createdByName: old?.createdByName || userName,
        createdAt: old?.createdAt || now,
      });
      if (typedGuide.current && guide.trim() !== (guides[id] || '')) {
        // From here on it is the same project, so another try does not make a second one.
        setForm((f) => (f ? { ...f, id } : f));
        await educationService.saveMarkingGuide(id, guide);
        setGuides((g) => ({ ...g, [id]: guide.trim() }));
      }
      await onChanged();
      show(null);
      setDone(isAdmin ? 'The project is saved.' : 'The project is saved. Learners see it when an Education admin approves it.');
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The project could not be saved. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    setProblem('');
    try {
      await educationService.deleteLearningMaterial(toDelete.id);
      await onChanged();
      setDone('The project is deleted.');
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The project could not be deleted. Please try again.'));
    } finally {
      setToDelete(null);
      setBusy(false);
    }
  };

  return (
    <>
      <AdminWindow eyebrow="Sportech Education" title="Module projects" wide locked={busy} onClose={close}>
        <div ref={top} className="!mt-0" />
        {problem && <p role="alert" className={`${adminError} !text-[14px]`}>{problem}</p>}
        {done && <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-[14px] text-emerald-800"><CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />{done}</p>}

        {form && module ? (
          <form noValidate onSubmit={save} className="space-y-4">
            <p className="text-[14px] text-slate-600">{course?.title}. {name}</p>
            <label className={label}>
              Name of the project *
              <input autoFocus maxLength={160} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Stock records for a small shop" className={field} />
            </label>
            {PROJECT_PARTS.map((p) => (
              <div key={p.key}>
                <label htmlFor={`${id}-${p.key}`} className={label}>{p.heading} *</label>
                <p id={`${id}-${p.key}-hint`} className="text-[13px] text-slate-600">{p.hint}</p>
                <textarea id={`${id}-${p.key}`} aria-describedby={`${id}-${p.key}-hint`} rows={p.key === 'situation' ? 4 : 6} maxLength={4000} value={form[p.key]} onChange={(e) => set({ [p.key]: e.target.value })} className={field} />
              </div>
            ))}
            <div className="rounded-xl border border-[#C9D6FF] bg-[#F5F8FF] p-3.5">
              <label htmlFor={`${id}-guide`} className={label}>Marking guide <span className="font-normal text-slate-600">(if you want one)</span></label>
              <p id={`${id}-guide-hint`} className="text-[13px] text-slate-600">What a good answer has, and what to look for. Only staff can read it; learners never see it.</p>
              <textarea id={`${id}-guide`} aria-describedby={`${id}-guide-hint`} rows={4} maxLength={20000} value={guide} onChange={(e) => { typedGuide.current = true; setGuide(e.target.value); setIsDirty(true); }} className={field} />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={busy} onClick={back} className={`${adminCancel} ${big}`}>Cancel</button>
              <button type="submit" disabled={busy} className={`${adminPrimary} ${big}`}>{busy ? 'Saving…' : 'Save project'}</button>
            </div>
          </form>
        ) : module ? (
          <div className="space-y-4">
            <button type="button" onClick={() => { setModuleId(''); setDone(''); setProblem(''); }} className={`${adminPlain} ${big}`}><ArrowLeft className="h-4 w-4" aria-hidden="true" />All modules</button>
            <div>
              <h4 className="wrap-break-word text-[18px] font-bold text-slate-900">{name}</h4>
              <p className="mt-1 text-[14px] text-slate-600">
                {open >= PROJECTS_PER_MODULE
                  ? 'All five projects are ready. Learners can choose one.'
                  : `Learners can choose when all five projects are ready${isAdmin ? '' : ' and approved'}. Now: ${open} of ${PROJECTS_PER_MODULE}.`}
              </p>
            </div>
            <ol className="space-y-2">
              {all.map((m, i) => (
                <li key={m.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <p className="wrap-break-word text-[15px] font-bold text-slate-900">{i + 1}. {m.title}</p>
                    <p className="wrap-break-word text-[14px] text-slate-600">{readProject(m.content).situation}</p>
                    {!isOpenProject(m) && <AdminBadge>{m.approvalStatus === 'rejected' ? 'Not accepted' : m.approvalStatus === 'pending_approval' ? 'Waiting for approval' : 'Hidden'}</AdminBadge>}
                    {m.approvalStatus === 'rejected' && m.approvalNotes && <p className="text-[14px] text-slate-600">Admin: {m.approvalNotes}</p>}
                  </div>
                  {isAdmin || !isOpenProject(m) ? (
                    <div className="flex shrink-0 gap-2">
                      <button type="button" disabled={busy} aria-label={`Edit ${m.title}`} onClick={() => show(formOf(m))} className={`${adminEdit} ${big}`}><Edit3 className="h-4 w-4" aria-hidden="true" />Edit</button>
                      <button type="button" disabled={busy} aria-label={`Delete ${m.title}`} onClick={() => { setDone(''); setToDelete(m); }} className={`${adminDelete} ${big}`}><Trash2 className="h-4 w-4" aria-hidden="true" />Delete</button>
                    </div>
                  ) : (
                    <p className="shrink-0 text-[13px] text-slate-600">Approved. An admin can change it.</p>
                  )}
                </li>
              ))}
              {Array.from({ length: free }, (_, i) => (
                <li key={`free-${i}`}>
                  <button type="button" onClick={() => show({ id: '', title: '', situation: '', make: '', handIn: '' })} className="flex min-h-[52px] w-full cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-400 px-3.5 text-left text-[15px] font-semibold text-blue-700 hover:bg-blue-50">
                    <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />Add project {counted.length + i + 1}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-[14px] leading-relaxed text-slate-600">Every module needs five projects about real work that fits the module. The learner chooses one of them. It carries {PROJECT_MARKS} of the 100 marks; in a project or training module it carries all 100.</p>
            <label className={label}>
              Course
              <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className={field}>
                <option value="">Choose the course</option>
                {withModules.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </label>
            {withModules.length === 0 && <p className="text-[14px] text-slate-600">A course needs modules first. Add them to the course, then come back.</p>}
            <ul className="space-y-2">
              {modules.map((m, i) => {
                const n = projectsOf(materials, courseId, m.id).filter(isOpenProject).length;
                return (
                  <li key={m.id}>
                    <button type="button" onClick={() => { setModuleId(m.id); setDone(''); setProblem(''); }} className="flex min-h-[56px] w-full cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-left hover:border-[#245BFF]">
                      <span className="min-w-0 flex-1">
                        <span className="block wrap-break-word text-[15px] font-semibold text-slate-900">Module {i + 1}: {m.title}</span>
                        <span className="block text-[13px] text-slate-600">{[m.year, m.semester].filter(Boolean).join(', ')}</span>
                      </span>
                      <AdminBadge tone={n >= PROJECTS_PER_MODULE ? 'green' : 'amber'}>{n} of {PROJECTS_PER_MODULE}</AdminBadge>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </AdminWindow>
      <ConfirmDialogModal isOpen={Boolean(leave)} variant="warning" serviceName="Sportech Education" title="Leave without saving?" message="Your changes are not saved yet." confirmLabel="Leave without saving" cancelLabel="Keep editing" onClose={() => setLeave(null)} onConfirm={() => { const all = leave === 'window'; setLeave(null); show(null); if (all) onClose(); }} />
      <ConfirmDialogModal isOpen={Boolean(toDelete)} variant="danger" serviceName="Sportech Education" title="Delete this project?" message={`“${toDelete?.title || ''}” is deleted for good. The module then needs another project before learners can choose.`} confirmLabel="Delete project" cancelLabel="Keep it" isProcessing={busy} onClose={() => setToDelete(null)} onConfirm={() => void remove()} />
    </>
  );
};
