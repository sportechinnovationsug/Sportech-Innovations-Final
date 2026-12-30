import { ModuleUnitOptions } from '../courses/ModuleUnitOptions';
import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  FileText,
  Lightbulb,
  Send,
  Wrench,
  PlusCircle,
  XCircle,
} from 'lucide-react';
import {
  Course,
  CourseSuggestion,
  LearningMaterial,
  Lesson,
  ServiceId,
} from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice, safeFormatDate } from '../../utils/safeHelpers';
import { isMaterialVisibleToLearner } from '../../utils/approvalHelpers';

interface CourseSuggestionsTabProps {
  courses: Course[];
  courseLessonsMap: Record<string, Lesson[]>;
  materials: LearningMaterial[];
  suggestions: CourseSuggestion[];
  selectedService: ServiceId | 'all';
  preselectedCourseId?: string;
  currentUser: {
    uid: string;
    displayName: string;
    email: string;
  };
  onRefresh: () => Promise<void> | void;
}

export const CourseSuggestionsTab: React.FC<CourseSuggestionsTabProps> = ({
  courses,
  courseLessonsMap,
  materials,
  suggestions,
  selectedService,
  preselectedCourseId,
  currentUser,
  onRefresh,
}) => {
  const scopedCourses = useMemo(() => {
    if (selectedService === 'all') return courses;
    return courses.filter((c) => c.serviceId === selectedService);
  }, [courses, selectedService]);

  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    () => (preselectedCourseId && scopedCourses.some((c) => c.id === preselectedCourseId))
      ? preselectedCourseId
      : scopedCourses[0]?.id || ''
  );

  useEffect(() => {
    if (preselectedCourseId && scopedCourses.some((c) => c.id === preselectedCourseId)) {
      setSelectedCourseId(preselectedCourseId);
      setSelectedLessonId('');
      setSelectedMaterialId('');
    }
  }, [preselectedCourseId, scopedCourses]);
  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>('');
  const [suggestionType, setSuggestionType] = useState<'addition' | 'correction' | 'suggestion'>('addition');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_approval' | 'approved' | 'implemented' | 'rejected'>('all');

  useEffect(() => {
    if (!errorMsg) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Course Suggestion Issue',
      message: errorMsg,
      userTaskPrompt: 'Review your suggestion subject, details, and course selection, then submit again.',
      source: 'CourseSuggestionsTab',
      dedupeKey: 'course-suggestions-error',
    });
    setErrorMsg(null);
  }, [errorMsg]);

  const activeCourseId = useMemo(() => {
    if (selectedCourseId && scopedCourses.some((c) => c.id === selectedCourseId)) {
      return selectedCourseId;
    }
    return scopedCourses[0]?.id || '';
  }, [selectedCourseId, scopedCourses]);

  const activeCourse = useMemo(
    () => scopedCourses.find((c) => c.id === activeCourseId),
    [scopedCourses, activeCourseId]
  );

  const courseUnits = useMemo(() => {
    if (!activeCourseId) return [];
    return courseLessonsMap[activeCourseId] || [];
  }, [courseLessonsMap, activeCourseId]);

  const courseMaterials = useMemo(() => {
    if (!activeCourseId) return [];
    return materials.filter((m) => {
      if (m.courseId !== activeCourseId) return false;
      if (selectedLessonId && m.lessonId && m.lessonId !== selectedLessonId) return false;
      return isMaterialVisibleToLearner(m) || m.submittedByRole !== 'educator';
    });
  }, [materials, activeCourseId, selectedLessonId]);

  const filteredSuggestions = useMemo(() => {
    return suggestions.filter((s) => {
      if (selectedService !== 'all' && s.serviceId !== selectedService) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      return true;
    });
  }, [suggestions, selectedService, statusFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!activeCourse) {
      setErrorMsg('Please select a course first.');
      return;
    }
    if (!subject.trim()) {
      setErrorMsg('Please provide a short subject summarizing your proposed change.');
      return;
    }
    if (!message.trim()) {
      setErrorMsg('Please enter detailed notes explaining the addition, correction, or suggestion.');
      return;
    }

    const chosenUnit = courseUnits.find((u) => u.id === selectedLessonId);
    const chosenMaterial = courseMaterials.find((m) => m.id === selectedMaterialId);
    const targetType: 'course' | 'unit' | 'material' = chosenMaterial
      ? 'material'
      : chosenUnit
      ? 'unit'
      : 'course';

    setSubmitting(true);
    try {
      await educationService.createCourseSuggestion({
        courseId: activeCourse.id,
        courseTitle: activeCourse.title,
        serviceId: activeCourse.serviceId,
        lessonId: chosenUnit?.id,
        lessonTitle: chosenUnit?.title,
        materialId: chosenMaterial?.id,
        materialTitle: chosenMaterial?.title,
        targetType,
        suggestionType,
        subject: subject.trim(),
        message: message.trim(),
        educatorId: currentUser.uid,
        educatorName: currentUser.displayName,
        educatorEmail: currentUser.email,
      });

      setSubject('');
      setMessage('');
      setSelectedMaterialId('');
      setSuccessMsg(
        'Your course proposal has been sent to the Administrator approval queue. It will take effect once approved.'
      );
      setTimeout(() => setSuccessMsg(null), 5000);
      await onRefresh();
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to submit course suggestion.'));
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusLabel = (status: CourseSuggestion['status']) => {
    switch (status) {
      case 'pending_approval':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <Clock className="w-3 h-3 text-amber-600" />
            <span>Pending Admin Approval</span>
          </span>
        );
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
            <CheckCircle2 className="w-3 h-3 text-blue-600" />
            <span>Approved by Admin</span>
          </span>
        );
      case 'implemented':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            <span>Put Into Effect</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
            <XCircle className="w-3 h-3 text-rose-600" />
            <span>Declined</span>
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Course &amp; Material Suggestions (Admin Review)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Comment on courses, modules, or materials uploaded by administrators to request an addition, correction, or curriculum improvement. All proposals require Administrator approval before taking effect.
          </p>
        </div>
      </div>

      {/* Submission Form */}
      <form
        noValidate
        onSubmit={handleSubmit}
        className="p-5 sm:p-6 rounded-xl bg-white border border-slate-200 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-bold text-slate-900">
              Propose Addition, Correction, or Suggestion
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Reviewed by Administrator
          </span>
        </div>

        {successMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Target Course *
            </label>
            <select
              value={activeCourseId}
              onChange={(e) => {
                setSelectedCourseId(e.target.value);
                setSelectedLessonId('');
                setSelectedMaterialId('');
              }}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            >
              {scopedCourses.length === 0 ? (
                <option value="">No assigned courses available</option>
              ) : (
                scopedCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Module or sub-module (optional)
            </label>
            <select
              value={selectedLessonId}
              onChange={(e) => {
                setSelectedLessonId(e.target.value);
                setSelectedMaterialId('');
              }}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            >
              <option value="">Entire Course (General)</option>
              <ModuleUnitOptions units={courseUnits} course={scopedCourses.find((c) => c.id === activeCourseId)} />
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Specific Material (Optional)
            </label>
            <select
              value={selectedMaterialId}
              onChange={(e) => setSelectedMaterialId(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
            >
              <option value="">No specific material</option>
              {courseMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.type})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Proposal Type Selector */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">
            Proposal Type *
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              {
                id: 'addition' as const,
                label: 'Addition',
                desc: 'Add new topic, reading, or drill',
                icon: PlusCircle,
              },
              {
                id: 'correction' as const,
                label: 'Correction',
                desc: 'Fix factual, rule, or typo error',
                icon: Wrench,
              },
              {
                id: 'suggestion' as const,
                label: 'Suggestion',
                desc: 'Improve structure or pacing',
                icon: Lightbulb,
              },
            ].map((opt) => {
              const Icon = opt.icon;
              const isSelected = suggestionType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSuggestionType(opt.id)}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                    isSelected
                      ? 'bg-blue-50 border-blue-600 text-blue-950'
                      : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isSelected ? 'text-blue-600' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-bold">{opt.label}</div>
                    <div className="text-[11px] text-slate-500">{opt.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Summary Subject *
          </label>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Update offside law diagram in Module 2 or add goalkeeper distribution drill"
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Detailed Proposal / Correction Notes *
          </label>
          <textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe exactly what should be added, corrected, or updated so the Administrator can approve and apply it..."
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 leading-relaxed"
          />
        </div>

        <div className="flex items-center justify-end pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={submitting || !activeCourse}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{submitting ? 'Sending to Admin...' : 'Submit Proposal for Admin Approval'}</span>
          </button>
        </div>
      </form>

      {/* Educator's Submitted Suggestions History */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 tabular-nums">
            My Submitted Course Proposals ({filteredSuggestions.length})
          </h3>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'pending_approval', label: 'Pending' },
                { id: 'approved', label: 'Approved' },
                { id: 'implemented', label: 'In Effect' },
                { id: 'rejected', label: 'Declined' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredSuggestions.length === 0 ? (
          <div className="p-8 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-1.5">
            <BookOpen className="w-7 h-7 text-slate-300 mx-auto" />
            <div className="text-xs font-bold text-slate-700">No course proposals in this view</div>
            <p className="text-[11px] text-slate-500 max-w-md mx-auto">
              Select an Admin-uploaded course above to propose an addition, correction, or curriculum suggestion.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredSuggestions.map((sug) => (
              <div
                key={sug.id}
                className="p-4 rounded-xl bg-white border border-slate-200 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                    <span className="font-bold text-slate-900 capitalize">{sug.suggestionType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-slate-700">{sug.courseTitle}</span>
                    {sug.lessonTitle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{sug.lessonTitle}</span>
                      </>
                    )}
                    {sug.materialTitle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                          <FileText className="w-3 h-3" />
                          {sug.materialTitle}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {renderStatusLabel(sug.status)}
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {safeFormatDate(sug.createdAt)}
                    </span>
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-slate-900">{sug.subject}</h4>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed whitespace-pre-line">
                    {sug.message}
                  </p>
                </div>

                {sug.adminNotes && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-0.5">
                    <div className="font-bold text-slate-900 text-[11px]">
                      Administrator Review Note ({sug.reviewedByName || 'Administrator'}):
                    </div>
                    <p className="leading-relaxed">{sug.adminNotes}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
