import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2,
  Search,
  RefreshCw,
  BookOpen,
  GraduationCap,
} from 'lucide-react';
import { Course, LearningMaterial, ServiceId, Submission, ProjectMarkingSheet } from '../../types';
import { GradingModal } from './GradingModal';
import { FinalPapersWindow } from './FinalPapersWindow';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice, safeFormatDate } from '../../utils/safeHelpers';
import type { GradeLetter } from '../../utils/gradeScale';

interface GradingConsoleTabProps {
  submissions: Submission[];
  materials: LearningMaterial[];
  courses: Course[];
  selectedService: ServiceId | 'all';
  preselectedCourseId?: string;
  onRefresh: () => Promise<void>;
  educatorId: string;
  educatorName: string;
  isAdmin?: boolean;
}

export const GradingConsoleTab: React.FC<GradingConsoleTabProps> = ({
  submissions,
  materials,
  courses,
  selectedService,
  preselectedCourseId,
  onRefresh,
  educatorId,
  educatorName,
  isAdmin = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'pending' | 'graded'>('all');
  const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>(
    () => (preselectedCourseId ? preselectedCourseId : 'all')
  );

  useEffect(() => {
    if (preselectedCourseId !== undefined) {
      setSelectedCourseFilter(preselectedCourseId || 'all');
    }
  }, [preselectedCourseId]);
  const [activeSubmission, setActiveSubmission] = useState<Submission | null>(null);
  const [isMarkingFinals, setIsMarkingFinals] = useState(false);
  const [gradingSuccess, setGradingSuccess] = useState<string | null>(null);
  const [gradingError, setGradingError] = useState<string | null>(null);

  useEffect(() => {
    if (!gradingError) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Grading Action Issue',
      message: gradingError,
      userTaskPrompt: 'Verify the numeric score, feedback text, and your session permissions before saving again.',
      source: 'GradingConsoleTab',
      dedupeKey: 'grading-console-error',
    });
    setGradingError(null);
  }, [gradingError]);

  // Compute metrics
  const metrics = useMemo(() => {
    const total = submissions.length;
    const pending = submissions.filter((s) => s.status === 'pending').length;
    const graded = submissions.filter((s) => s.status === 'graded').length;
    const scoredSubmissions = submissions.filter((s) => s.status === 'graded' && s.percentage !== undefined);
    const avgScore =
      scoredSubmissions.length > 0
        ? Math.round(
            scoredSubmissions.reduce((acc, s) => acc + (s.percentage || 0), 0) /
              scoredSubmissions.length
          )
        : 0;

    return { total, pending, graded, avgScore };
  }, [submissions]);

  // Filter submissions
  const filteredSubmissions = useMemo(() => {
    return submissions.filter((s) => {
      if (selectedService !== 'all' && s.serviceId && s.serviceId !== selectedService) {
        return false;
      }
      if (selectedCourseFilter !== 'all' && s.courseId !== selectedCourseFilter) {
        return false;
      }
      if (selectedStatus !== 'all' && s.status !== selectedStatus) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = (s.learnerName || '').toLowerCase().includes(q);
        const matchesEmail = (s.learnerEmail || '').toLowerCase().includes(q);
        const matchesMaterial = (s.materialTitle || '').toLowerCase().includes(q);
        const matchesCourse = (s.courseTitle || '').toLowerCase().includes(q);
        if (!matchesName && !matchesEmail && !matchesMaterial && !matchesCourse) {
          return false;
        }
      }
      return true;
    });
  }, [submissions, selectedService, selectedCourseFilter, selectedStatus, searchQuery]);

  const handleSaveGrade = async (
    submissionId: string,
    gradeData: {
      score: number;
      maxScore: number;
      feedback: string;
      gradedBy: string;
      gradedByName: string;
      gradeLetter?: GradeLetter;
      status?: 'graded' | 'revision_requested';
      marking?: ProjectMarkingSheet;
    }
  ) => {
    setGradingError(null);
    // When it fails, the window stays open and says why, so nothing that was typed is lost.
    await educationService.gradeSubmission(submissionId, { ...gradeData, isAdmin });
    try {
      setGradingSuccess(
        isAdmin
          ? 'Grade and feedback saved and released to the learner!'
          : 'Grade submitted for Administrator approval before release to the learner.'
      );
      setTimeout(() => setGradingSuccess(null), 4500);
      await onRefresh();
    } catch (err) {
      console.info('Grading save notice:', err);
      setGradingError(getReadableErrorMessage(err, 'The grade is saved, but the list could not be loaded again. Press Refresh Queue.'));
    }
  };

  const getMatchedMaterial = (materialId: string) => {
    return materials.find((m) => m.id === materialId) || null;
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              Learner Evaluation & Grading Console
            </h2>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${isAdmin ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
              {isAdmin ? 'Direct Release (Admin)' : 'Pending Admin Approval'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Review assignment submissions, assess quiz results, award percentage scores, assign grade letters, and record constructive tactical feedback for enrolled learners.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsMarkingFinals(true)}
          className="min-h-[44px] px-4 rounded-xl border border-[#245BFF] bg-white hover:bg-[#EEF2FF] text-[#245BFF] font-semibold text-[13px] flex items-center justify-center gap-2 transition-colors cursor-pointer sm:ml-auto"
        >
          <GraduationCap className="w-4 h-4" aria-hidden="true" />
          <span>Final assessment papers</span>
        </button>
        <button
          onClick={onRefresh}
          className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
          <span>Refresh Queue</span>
        </button>
      </div>

      {/* Success Notice */}
      {gradingSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{gradingSuccess}</span>
        </div>
      )}

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 block">Total Submissions</span>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            {metrics.total}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 block">Pending Review</span>
          <div className="text-2xl sm:text-3xl font-extrabold text-blue-600 mt-1 flex items-center gap-2">
            <span>{metrics.pending}</span>
            {metrics.pending > 0 && (
              <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
            )}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 block">Graded & Completed</span>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 mt-1">
            {metrics.graded}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
          <span className="text-xs text-slate-500 block">Cohort Average Score</span>
          <div className="text-2xl sm:text-3xl font-extrabold text-indigo-600 mt-1">
            {metrics.avgScore > 0 ? `${metrics.avgScore}%` : '—'}
          </div>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search name, email or course"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Status Filter */}
          <div className="flex items-center p-0.5 bg-white border border-slate-300 rounded-xl">
            {(['all', 'pending', 'graded'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setSelectedStatus(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                  selectedStatus === st
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? 'All' : st === 'pending' ? 'Pending Review' : 'Graded'}
              </button>
            ))}
          </div>

          {/* Course filter */}
          <select
            value={selectedCourseFilter}
            onChange={(e) => setSelectedCourseFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-blue-600"
          >
            <option value="all">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title.length > 25 ? c.title.substring(0, 25) + '...' : c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Submissions Table / Queue */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
              <th className="py-3.5 px-4">Learner</th>
              <th className="py-3.5 px-4">Assignment / Material</th>
              <th className="py-3.5 px-4">Course Curricula</th>
              <th className="py-3.5 px-4">Submitted At</th>
              <th className="py-3.5 px-4">Grading Status</th>
              <th className="py-3.5 px-4">Score / Grade</th>
              <th className="py-3.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredSubmissions.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-500">
                  <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="font-semibold text-slate-700">No submissions matching criteria</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Submissions from learners will automatically appear here for your evaluation.
                  </p>
                </td>
              </tr>
            ) : (
              filteredSubmissions.map((sub) => {
                const isPending = sub.status === 'pending';
                const isRevision = sub.status === 'revision_requested';

                return (
                  <tr key={sub.id} className="hover:bg-slate-50 transition-colors">
                    {/* Learner */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 font-bold flex items-center justify-center shrink-0">
                          {(sub.learnerName || sub.learnerEmail || 'L').charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0 wrap-break-word max-w-[150px]">
                          <div className="font-bold text-slate-900 min-w-0 wrap-break-word">{sub.learnerName || 'Learner'}</div>
                          <div className="text-[11px] text-slate-400 min-w-0 wrap-anywhere">{sub.learnerEmail || ''}</div>
                        </div>
                      </div>
                    </td>

                    {/* Material Title & Attachments */}
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 wrap-break-word max-w-xs">
                        {sub.materialTitle}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                        <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">
                          {sub.submissionType}
                        </span>
                        {sub.attachmentUrl && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-0.5">
                            📎 {sub.attachmentName ? sub.attachmentName.substring(0, 18) + '...' : `File (${sub.attachmentType || 'doc'})`}
                          </span>
                        )}
                        {sub.externalLink && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-0.5">
                            🔗 {sub.externalLinkPlatform || 'Link'}
                          </span>
                        )}
                        {sub.topicTitle && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-medium bg-slate-100 text-slate-600">
                            Topic: {sub.topicTitle}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Course */}
                    <td className="py-3.5 px-4 text-slate-600 wrap-break-word max-w-xs">
                      {sub.courseTitle}
                    </td>

                    {/* Submitted At */}
                    <td className="py-3.5 px-4 text-slate-500 text-[11px] whitespace-nowrap">
                      {safeFormatDate(sub.submittedAt)}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4 space-y-1">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border inline-block ${
                          isPending
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : isRevision
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {isPending ? 'Pending Review' : isRevision ? 'Revision Req.' : 'Graded'}
                      </span>
                      {sub.status !== 'pending' && (
                        <div>
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border inline-block ${
                              sub.gradeApprovalStatus === 'pending_approval'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : sub.gradeApprovalStatus === 'rejected'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {sub.gradeApprovalStatus === 'pending_approval'
                              ? 'Pending Admin Approval'
                              : sub.gradeApprovalStatus === 'rejected'
                              ? 'Rejected by Admin'
                              : 'Released to Student'}
                          </span>
                          {sub.gradeReviewNotes && (
                            <p className="text-[10px] text-amber-900 mt-0.5 max-w-[180px] leading-snug">
                              Note: {sub.gradeReviewNotes}
                            </p>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Score / Grade */}
                    <td className="py-3.5 px-4">
                      {sub.status === 'graded' && sub.score !== undefined ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-900 text-sm">
                            {sub.score}/{sub.maxScore}
                          </span>
                          <span className="px-1.5 py-0.2 rounded font-bold text-[10px] bg-slate-100 text-slate-800 border border-slate-200">
                            {sub.percentage}% ({sub.gradeLetter || 'A'})
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400 text-xs">—</span>
                      )}
                    </td>

                    {/* Action */}
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => setActiveSubmission(sub)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shadow-xs ${
                          isPending
                            ? 'bg-blue-600 hover:bg-blue-700 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                      >
                        {isPending ? 'Grade Learner' : 'Edit Grade'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Grading Modal */}
      {activeSubmission && (
        <GradingModal
          isOpen={true}
          onClose={() => setActiveSubmission(null)}
          submission={activeSubmission}
          material={getMatchedMaterial(activeSubmission.materialId)}
          onSaveGrade={handleSaveGrade}
          educatorId={educatorId}
          educatorName={educatorName}
          isAdmin={isAdmin}
          isTraining={courses.find((c) => c.id === activeSubmission.courseId)?.modules?.find((m) => m.id === getMatchedMaterial(activeSubmission.materialId)?.moduleId)?.marking === 'training'}
        />
      )}
      {isMarkingFinals && <FinalPapersWindow isAdmin={isAdmin} onClose={() => setIsMarkingFinals(false)} />}
    </div>
  );
};
