import React, { useEffect, useMemo, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  Award,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  Lightbulb,
  MessageSquare,
  Save,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  Course,
  CourseInteraction,
  CourseSuggestion,
  LearningMaterial,
  ServiceId,
  Submission,
} from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice, safeFiniteNumber } from '../../utils/safeHelpers';
import { LearningMaterialModal } from '../educator/LearningMaterialModal';
import { MarkingResult } from '../education/MarkingResult';

interface AdminApprovalsTabProps {
  courses?: Course[];
  materials: LearningMaterial[];
  submissions: Submission[];
  interactions: CourseInteraction[];
  suggestions: CourseSuggestion[];
  selectedService: ServiceId | 'all';
  adminInfo: {
    uid: string;
    name: string;
  };
  onRefresh: () => Promise<void> | void;
}

type QueueSection = 'all' | 'materials' | 'grades' | 'replies' | 'suggestions';

export const AdminApprovalsTab: React.FC<AdminApprovalsTabProps> = ({
  courses = [],
  materials,
  submissions,
  interactions,
  suggestions,
  selectedService,
  adminInfo,
  onRefresh,
}) => {
  const [section, setSection] = useState<QueueSection>('all');
  const [viewHistory, setViewHistory] = useState<'pending' | 'all'>('pending');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Admin Editing States for Educator Submissions
  const [editingMaterial, setEditingMaterial] = useState<LearningMaterial | null>(null);
  const [editingGradeId, setEditingGradeId] = useState<string | null>(null);
  const [gradeEditForm, setGradeEditForm] = useState<{
    score: number;
    maxScore: number;
    feedback: string;
    status: 'graded' | 'revision_requested';
  }>({ score: 0, maxScore: 100, feedback: '', status: 'graded' });

  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [replyEditForm, setReplyEditForm] = useState<{
    instructorReply: string;
    pendingStatus: 'replied' | 'acknowledged' | 'resolved';
  }>({ instructorReply: '', pendingStatus: 'replied' });

  const [editingSuggestionId, setEditingSuggestionId] = useState<string | null>(null);
  const [suggestionEditForm, setSuggestionEditForm] = useState<{
    suggestionType: 'addition' | 'correction' | 'suggestion';
    subject: string;
    message: string;
    adminNotes: string;
  }>({ suggestionType: 'suggestion', subject: '', message: '', adminNotes: '' });

  useEffect(() => {
    if (!actionError) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Approval Action Issue',
      message: actionError,
      userTaskPrompt: 'Confirm your Administrator permissions and network connection, then retry the approval action.',
      source: 'AdminApprovalsTab',
      dedupeKey: 'admin-approvals-error',
    });
    setActionError(null);
  }, [actionError]);

  const pendingMaterials = useMemo(() => {
    return materials.filter((m) => {
      if (selectedService !== 'all' && m.serviceId && m.serviceId !== selectedService) return false;
      if (viewHistory === 'pending') return m.approvalStatus === 'pending_approval';
      return m.approvalStatus !== undefined || m.submittedByRole === 'educator';
    });
  }, [materials, selectedService, viewHistory]);

  const pendingGrades = useMemo(() => {
    return submissions.filter((s) => {
      if (selectedService !== 'all' && s.serviceId !== selectedService) return false;
      if (viewHistory === 'pending') return s.gradeApprovalStatus === 'pending_approval';
      return s.gradeApprovalStatus !== undefined;
    });
  }, [submissions, selectedService, viewHistory]);

  const pendingReplies = useMemo(() => {
    return interactions.filter((i) => {
      if (selectedService !== 'all' && i.serviceId !== selectedService) return false;
      if (viewHistory === 'pending') return i.replyApprovalStatus === 'pending_approval';
      return i.replyApprovalStatus !== undefined;
    });
  }, [interactions, selectedService, viewHistory]);

  const pendingSuggestions = useMemo(() => {
    return suggestions.filter((sug) => {
      if (selectedService !== 'all' && sug.serviceId !== selectedService) return false;
      if (viewHistory === 'pending') {
        return sug.status === 'pending_approval' || sug.status === 'approved';
      }
      return true;
    });
  }, [suggestions, selectedService, viewHistory]);

  const counts = useMemo(() => {
    const mCount = materials.filter(
      (m) =>
        m.approvalStatus === 'pending_approval' &&
        (selectedService === 'all' || !m.serviceId || m.serviceId === selectedService)
    ).length;
    const gCount = submissions.filter(
      (s) =>
        s.gradeApprovalStatus === 'pending_approval' &&
        (selectedService === 'all' || s.serviceId === selectedService)
    ).length;
    const rCount = interactions.filter(
      (i) =>
        i.replyApprovalStatus === 'pending_approval' &&
        (selectedService === 'all' || i.serviceId === selectedService)
    ).length;
    const sCount = suggestions.filter(
      (sug) =>
        sug.status === 'pending_approval' &&
        (selectedService === 'all' || sug.serviceId === selectedService)
    ).length;
    return {
      materials: mCount,
      grades: gCount,
      replies: rCount,
      suggestions: sCount,
      total: mCount + gCount + rCount + sCount,
    };
  }, [materials, submissions, interactions, suggestions, selectedService]);

  const notifySuccess = (msg: string) => {
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(null), 4000);
  };

  const handleReviewMaterial = async (mat: LearningMaterial, decision: 'approved' | 'rejected') => {
    setActionError(null);
    setProcessingId(mat.id);
    try {
      await educationService.reviewLearningMaterial(mat.id, decision, adminInfo, notesMap[mat.id]);
      notifySuccess(
        decision === 'approved'
          ? `Material "${mat.title}" approved and published live for enrolled learners.`
          : `Material "${mat.title}" returned to educator as rejected draft.`
      );
      await onRefresh();
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Failed to review learning material.'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleReviewGrade = async (sub: Submission, decision: 'approved' | 'rejected') => {
    setActionError(null);
    setProcessingId(sub.id);
    try {
      await educationService.reviewSubmissionGrade(sub.id, decision, adminInfo, notesMap[sub.id]);
      notifySuccess(
        decision === 'approved'
          ? `Grade for ${sub.learnerName} on "${sub.materialTitle}" approved and released to student.`
          : `Grade for ${sub.learnerName} rejected for educator revision.`
      );
      await onRefresh();
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Failed to review student grade.'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleReviewReply = async (item: CourseInteraction, decision: 'approved' | 'rejected') => {
    setActionError(null);
    setProcessingId(item.id);
    try {
      await educationService.reviewCourseInteractionReply(
        item.id,
        decision,
        adminInfo,
        item.pendingStatus || 'replied',
        notesMap[item.id]
      );
      notifySuccess(
        decision === 'approved'
          ? `Instructor reply to ${item.studentName} approved and visible to the student.`
          : `Instructor reply to ${item.studentName} declined for revision.`
      );
      await onRefresh();
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Failed to review instructor reply.'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleReviewSuggestion = async (
    sug: CourseSuggestion,
    decision: 'approved' | 'implemented' | 'rejected'
  ) => {
    setActionError(null);
    setProcessingId(sug.id);
    try {
      await educationService.reviewCourseSuggestion(sug.id, decision, adminInfo, notesMap[sug.id]);
      notifySuccess(
        decision === 'rejected'
          ? `Proposal "${sug.subject}" declined.`
          : `Proposal "${sug.subject}" marked as ${decision === 'implemented' ? 'Implemented / In Effect' : 'Approved'}.`
      );
      await onRefresh();
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Failed to update proposal status.'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleSaveEditedGrade = async (sub: Submission, approveImmediately: boolean) => {
    setActionError(null);
    setProcessingId(sub.id);
    try {
      await educationService.gradeSubmission(sub.id, {
        score: gradeEditForm.score,
        maxScore: gradeEditForm.maxScore,
        feedback: gradeEditForm.feedback,
        gradedBy: adminInfo.uid,
        gradedByName: adminInfo.name,
        status: gradeEditForm.status,
        isAdmin: approveImmediately,
      });
      setEditingGradeId(null);
      notifySuccess(
        approveImmediately
          ? `Grade for ${sub.learnerName} updated, approved, and released to student.`
          : `Grade edit saved for ${sub.learnerName}.`
      );
      await onRefresh();
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Failed to update student grade.'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleSaveEditedReply = async (item: CourseInteraction, approveImmediately: boolean) => {
    if (!replyEditForm.instructorReply.trim()) {
      setActionError('Reply text cannot be empty.');
      return;
    }
    setActionError(null);
    setProcessingId(item.id);
    try {
      await educationService.updateCourseInteractionReplyByAdmin(
        item.id,
        {
          instructorReply: replyEditForm.instructorReply,
          pendingStatus: replyEditForm.pendingStatus,
          approveImmediately,
          notes: notesMap[item.id],
        },
        adminInfo
      );
      setEditingReplyId(null);
      notifySuccess(
        approveImmediately
          ? `Edited reply to ${item.studentName} approved and sent to student.`
          : `Edited reply draft saved for ${item.studentName}.`
      );
      await onRefresh();
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Failed to update instructor reply.'));
    } finally {
      setProcessingId(null);
    }
  };

  const handleSaveEditedSuggestion = async (sug: CourseSuggestion) => {
    if (!suggestionEditForm.subject.trim() || !suggestionEditForm.message.trim()) {
      setActionError('Proposal subject and details are required.');
      return;
    }
    setActionError(null);
    setProcessingId(sug.id);
    try {
      await educationService.updateCourseSuggestionByAdmin(
        sug.id,
        {
          subject: suggestionEditForm.subject,
          message: suggestionEditForm.message,
          suggestionType: suggestionEditForm.suggestionType,
          adminNotes: suggestionEditForm.adminNotes || notesMap[sug.id],
        },
        adminInfo
      );
      setEditingSuggestionId(null);
      notifySuccess(`Proposal "${suggestionEditForm.subject.trim()}" updated.`);
      await onRefresh();
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'Failed to update course proposal.'));
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Pending Summary */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Administrator Approval Queue
            </h2>
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            Every Educator submission (learning materials, student grades, concern replies, and course/material suggestions) waits here until you approve it to take effect.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs shrink-0">
          <button
            type="button"
            onClick={() => setViewHistory('pending')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              viewHistory === 'pending'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Pending Review ({counts.total})
          </button>
          <button
            type="button"
            onClick={() => setViewHistory('all')}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              viewHistory === 'all'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Educator Items
          </button>
        </div>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex items-center gap-1.5 flex-wrap p-1 bg-slate-100 rounded-lg text-xs">
        {(
          [
            { id: 'all' as const, label: `All Queues (${counts.total})` },
            { id: 'materials' as const, label: `Learning Materials (${counts.materials})` },
            { id: 'grades' as const, label: `Student Grades (${counts.grades})` },
            { id: 'replies' as const, label: `Concern Replies (${counts.replies})` },
            { id: 'suggestions' as const, label: `Course Suggestions (${counts.suggestions})` },
          ]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
              section === tab.id
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {actionSuccess && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* 1. LEARNING MATERIALS QUEUE */}
      {(section === 'all' || section === 'materials') && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 tabular-nums">
            <FileText className="w-4 h-4 text-blue-600" />
            <span>Learning Materials ({pendingMaterials.length})</span>
          </h3>

          {pendingMaterials.length === 0 ? (
            <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
              No learning materials awaiting administrator approval.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingMaterials.map((mat) => (
                <div
                  key={mat.id}
                  className="p-4 rounded-xl bg-white border border-slate-200 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                        <span className="capitalize font-semibold text-slate-700">{mat.type.replace('_', ' ')}</span>
                        <span aria-hidden="true">·</span>
                        <span>{mat.courseTitle || mat.courseId}</span>
                        {mat.lessonTitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{mat.lessonTitle}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>Submitted by {mat.submittedByName || mat.createdByName || 'Educator'}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">{mat.title}</h4>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded text-[11px] font-bold border shrink-0 ${
                        mat.approvalStatus === 'approved'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : mat.approvalStatus === 'rejected'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {mat.approvalStatus === 'approved'
                        ? 'Approved & Live'
                        : mat.approvalStatus === 'rejected'
                        ? 'Rejected'
                        : 'Pending Admin Approval'}
                    </span>
                  </div>

                  <ReadMore lines={4} className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200/80 whitespace-pre-line">
                    {(mat.content || mat.description || '').replace(/^### /gm, '')}
                  </ReadMore>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={notesMap[mat.id] ?? mat.approvalNotes ?? ''}
                      onChange={(e) => setNotesMap((prev) => ({ ...prev, [mat.id]: e.target.value }))}
                      placeholder="Optional review note for educator..."
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                    />
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        disabled={processingId === mat.id}
                        onClick={() => setEditingMaterial(mat)}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-700 border border-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit Content</span>
                      </button>
                      <button
                        type="button"
                        disabled={processingId === mat.id}
                        onClick={() => handleReviewMaterial(mat, 'approved')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve &amp; Publish</span>
                      </button>
                      <button
                        type="button"
                        disabled={processingId === mat.id}
                        onClick={() => handleReviewMaterial(mat, 'rejected')}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. STUDENT GRADES QUEUE */}
      {(section === 'all' || section === 'grades') && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 tabular-nums">
            <Award className="w-4 h-4 text-emerald-600" />
            <span>Student Grades &amp; Evaluations ({pendingGrades.length})</span>
          </h3>

          {pendingGrades.length === 0 ? (
            <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
              No student grades awaiting administrator approval.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingGrades.map((sub) => (
                <div
                  key={sub.id}
                  className="p-4 rounded-xl bg-white border border-slate-200 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                        <span className="font-bold text-slate-800">{sub.learnerName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sub.courseTitle}</span>
                        <span aria-hidden="true">·</span>
                        <span>Graded by {sub.gradedByName || 'Educator'}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-0.5">
                        {sub.materialTitle} — Score: {sub.score}/{sub.maxScore} ({sub.percentage}% · Grade {sub.gradeLetter})
                      </h4>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded text-[11px] font-bold border shrink-0 ${
                        sub.gradeApprovalStatus === 'approved'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : sub.gradeApprovalStatus === 'rejected'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {sub.gradeApprovalStatus === 'approved'
                        ? 'Released to Student'
                        : sub.gradeApprovalStatus === 'rejected'
                        ? 'Rejected'
                        : 'Pending Admin Approval'}
                    </span>
                  </div>

                  {editingGradeId === sub.id ? (
                    <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-950">Edit Grade &amp; Educator Feedback</span>
                        <button
                          type="button"
                          onClick={() => setEditingGradeId(null)}
                          className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Score</label>
                          <input
                            type="number"
                            min={0}
                            max={gradeEditForm.maxScore}
                            value={gradeEditForm.score}
                            onChange={(e) =>
                              setGradeEditForm((prev) => ({ ...prev, score: safeFiniteNumber(e.target.value, 0) }))
                            }
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Max Score</label>
                          <input
                            type="number"
                            min={1}
                            value={gradeEditForm.maxScore}
                            onChange={(e) =>
                              setGradeEditForm((prev) => ({
                                ...prev,
                                maxScore: Math.max(1, safeFiniteNumber(e.target.value, 100)),
                              }))
                            }
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Evaluation Status</label>
                          <select
                            value={gradeEditForm.status}
                            onChange={(e) =>
                              setGradeEditForm((prev) => ({
                                ...prev,
                                status: e.target.value as 'graded' | 'revision_requested',
                              }))
                            }
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                          >
                            <option value="graded">Graded</option>
                            <option value="revision_requested">Revision Requested</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Feedback to Learner</label>
                        <textarea
                          rows={2}
                          value={gradeEditForm.feedback}
                          onChange={(e) =>
                            setGradeEditForm((prev) => ({ ...prev, feedback: e.target.value }))
                          }
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 resize-none"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setEditingGradeId(null)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={processingId === sub.id}
                          onClick={() => handleSaveEditedGrade(sub, false)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Save Draft Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={processingId === sub.id}
                          onClick={() => handleSaveEditedGrade(sub, true)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Save &amp; Approve Grade</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {sub.marking && (
                        <div className="rounded-lg border border-slate-200 bg-white px-3 py-1">
                          <MarkingResult submission={sub} />
                          <p className="border-t border-slate-200 py-2 text-[13px] text-slate-600">To change these marks, open this work in the grading list.</p>
                        </div>
                      )}
                      {sub.feedback && (
                        <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200/80 whitespace-pre-line">
                          <strong className="text-slate-800">Educator Feedback: </strong>
                          {sub.feedback}
                        </p>
                      )}

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
                        <input
                          type="text"
                          value={notesMap[sub.id] ?? sub.gradeReviewNotes ?? ''}
                          onChange={(e) => setNotesMap((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                          placeholder="Optional approval or revision note..."
                          className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                        />
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          {!sub.marking && <button
                            type="button"
                            disabled={processingId === sub.id}
                            onClick={() => {
                              setEditingGradeId(sub.id);
                              setGradeEditForm({
                                score: safeFiniteNumber(sub.score, 0),
                                maxScore: Math.max(1, safeFiniteNumber(sub.maxScore, 100)),
                                feedback: sub.feedback || '',
                                status: sub.status === 'revision_requested' ? 'revision_requested' : 'graded',
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-700 border border-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Grade</span>
                          </button>}
                          <button
                            type="button"
                            disabled={processingId === sub.id}
                            onClick={() => handleReviewGrade(sub, 'approved')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve &amp; Release Grade</span>
                          </button>
                          <button
                            type="button"
                            disabled={processingId === sub.id}
                            onClick={() => handleReviewGrade(sub, 'rejected')}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. STUDENT CONCERN REPLIES QUEUE */}
      {(section === 'all' || section === 'replies') && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 tabular-nums">
            <MessageSquare className="w-4 h-4 text-indigo-600" />
            <span>Instructor Replies to Student Concerns ({pendingReplies.length})</span>
          </h3>

          {pendingReplies.length === 0 ? (
            <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
              No student concern replies awaiting administrator approval.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingReplies.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-white border border-slate-200 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                        <span className="font-bold text-slate-800">{item.studentName}</span>
                        <span aria-hidden="true">·</span>
                        <span>To {item.instructorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.courseTitle}</span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-0.5">
                        {item.materialTitle || item.topicTitle || item.lessonTitle}
                      </h4>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded text-[11px] font-bold border shrink-0 ${
                        item.replyApprovalStatus === 'approved'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : item.replyApprovalStatus === 'rejected'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {item.replyApprovalStatus === 'approved'
                        ? 'Approved & Visible'
                        : item.replyApprovalStatus === 'rejected'
                        ? 'Rejected'
                        : 'Pending Admin Approval'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="font-bold text-slate-700 mb-1">Student Concern / Message</div>
                      <p className="text-slate-600 whitespace-pre-line">{item.message}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-blue-50/50 border border-blue-200">
                      <div className="font-bold text-blue-900 mb-1">
                        Proposed Reply / Action ({item.pendingStatus || 'replied'}) by {item.repliedByName || item.instructorName}
                      </div>
                      <p className="text-slate-800 whitespace-pre-line">
                        {item.instructorReply || '(Status update request only)'}
                      </p>
                    </div>
                  </div>

                  {editingReplyId === item.id ? (
                    <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-950">Edit Instructor Reply Before Sending</span>
                        <button
                          type="button"
                          onClick={() => setEditingReplyId(null)}
                          className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <textarea
                        rows={3}
                        value={replyEditForm.instructorReply}
                        onChange={(e) =>
                          setReplyEditForm((prev) => ({ ...prev, instructorReply: e.target.value }))
                        }
                        placeholder="Edit reply message..."
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 resize-none"
                      />
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <select
                          value={replyEditForm.pendingStatus}
                          onChange={(e) =>
                            setReplyEditForm((prev) => ({
                              ...prev,
                              pendingStatus: e.target.value as 'replied' | 'acknowledged' | 'resolved',
                            }))
                          }
                          className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                        >
                          <option value="replied">Status: Replied</option>
                          <option value="acknowledged">Status: Acknowledged</option>
                          <option value="resolved">Status: Resolved</option>
                        </select>
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setEditingReplyId(null)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={processingId === item.id}
                            onClick={() => handleSaveEditedReply(item, false)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Save Draft Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={processingId === item.id}
                            onClick={() => handleSaveEditedReply(item, true)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Save &amp; Send to Student</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
                      <input
                        type="text"
                        value={notesMap[item.id] ?? item.replyReviewNotes ?? ''}
                        onChange={(e) => setNotesMap((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="Optional note for instructor..."
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                      />
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <button
                          type="button"
                          disabled={processingId === item.id}
                          onClick={() => {
                            setEditingReplyId(item.id);
                            setReplyEditForm({
                              instructorReply: item.instructorReply || '',
                              pendingStatus: item.pendingStatus || 'replied',
                            });
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-700 border border-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Reply</span>
                        </button>
                        <button
                          type="button"
                          disabled={processingId === item.id}
                          onClick={() => handleReviewReply(item, 'approved')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve &amp; Send to Student</span>
                        </button>
                        <button
                          type="button"
                          disabled={processingId === item.id}
                          onClick={() => handleReviewReply(item, 'rejected')}
                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. COURSE & MATERIAL SUGGESTIONS QUEUE */}
      {(section === 'all' || section === 'suggestions') && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2 tabular-nums">
            <Lightbulb className="w-4 h-4 text-amber-600" />
            <span>Educator Course &amp; Material Proposals ({pendingSuggestions.length})</span>
          </h3>

          {pendingSuggestions.length === 0 ? (
            <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500 text-center">
              No course suggestions or correction requests in this view.
            </div>
          ) : (
            <div className="space-y-3">
              {pendingSuggestions.map((sug) => (
                <div
                  key={sug.id}
                  className="p-4 rounded-xl bg-white border border-slate-200 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                        <span className="font-bold text-slate-800 capitalize">{sug.suggestionType}</span>
                        <span aria-hidden="true">·</span>
                        <span>By {sug.educatorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{sug.courseTitle}</span>
                        {sug.lessonTitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{sug.lessonTitle}</span>
                          </>
                        )}
                        {sug.materialTitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{sug.materialTitle}</span>
                          </>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-0.5">{sug.subject}</h4>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded text-[11px] font-bold border shrink-0 ${
                        sug.status === 'implemented'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : sug.status === 'approved'
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : sug.status === 'rejected'
                          ? 'bg-rose-50 text-rose-800 border-rose-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {sug.status === 'implemented'
                        ? 'Implemented'
                        : sug.status === 'approved'
                        ? 'Approved'
                        : sug.status === 'rejected'
                        ? 'Declined'
                        : 'Pending Admin Approval'}
                    </span>
                  </div>

                  {editingSuggestionId === sug.id ? (
                    <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-950">Edit Course / Material Proposal</span>
                        <button
                          type="button"
                          onClick={() => setEditingSuggestionId(null)}
                          className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Type</label>
                          <select
                            value={suggestionEditForm.suggestionType}
                            onChange={(e) =>
                              setSuggestionEditForm((prev) => ({
                                ...prev,
                                suggestionType: e.target.value as 'addition' | 'correction' | 'suggestion',
                              }))
                            }
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                          >
                            <option value="addition">Addition</option>
                            <option value="correction">Correction</option>
                            <option value="suggestion">Suggestion</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">Subject *</label>
                          <input
                            type="text"
                            value={suggestionEditForm.subject}
                            onChange={(e) =>
                              setSuggestionEditForm((prev) => ({ ...prev, subject: e.target.value }))
                            }
                            className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Details *</label>
                        <textarea
                          rows={3}
                          value={suggestionEditForm.message}
                          onChange={(e) =>
                            setSuggestionEditForm((prev) => ({ ...prev, message: e.target.value }))
                          }
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 resize-none"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Admin Notes</label>
                        <input
                          type="text"
                          value={suggestionEditForm.adminNotes}
                          onChange={(e) =>
                            setSuggestionEditForm((prev) => ({ ...prev, adminNotes: e.target.value }))
                          }
                          placeholder="Optional implementation note..."
                          className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingSuggestionId(null)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={processingId === sug.id}
                          onClick={() => handleSaveEditedSuggestion(sug)}
                          className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Save Changes</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200/80 whitespace-pre-line">
                        {sug.message}
                      </p>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-2 border-t border-slate-100">
                        <input
                          type="text"
                          value={notesMap[sug.id] ?? sug.adminNotes ?? ''}
                          onChange={(e) => setNotesMap((prev) => ({ ...prev, [sug.id]: e.target.value }))}
                          placeholder="Optional admin notes or implementation update..."
                          className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900"
                        />
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <button
                            type="button"
                            disabled={processingId === sug.id}
                            onClick={() => {
                              setEditingSuggestionId(sug.id);
                              setSuggestionEditForm({
                                suggestionType: sug.suggestionType,
                                subject: sug.subject,
                                message: sug.message,
                                adminNotes: sug.adminNotes || notesMap[sug.id] || '',
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-800 hover:text-blue-700 border border-slate-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Proposal</span>
                          </button>
                          {sug.status === 'pending_approval' && (
                            <button
                              type="button"
                              disabled={processingId === sug.id}
                              onClick={() => handleReviewSuggestion(sug, 'approved')}
                              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span>Approve Proposal</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={processingId === sug.id}
                            onClick={() => handleReviewSuggestion(sug, 'implemented')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Put Into Effect</span>
                          </button>
                          <button
                            type="button"
                            disabled={processingId === sug.id}
                            onClick={() => handleReviewSuggestion(sug, 'rejected')}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Admin Edit Educator Learning Material Modal */}
      {editingMaterial && (
        <LearningMaterialModal
          isOpen={Boolean(editingMaterial)}
          onClose={() => setEditingMaterial(null)}
          material={editingMaterial}
          courses={courses}
          selectedService={selectedService}
          existingMaterials={materials}
          onSave={async (updatedMat) => {
            await educationService.saveLearningMaterial(updatedMat);
            notifySuccess(`Material "${updatedMat.title}" updated and published.`);
            await onRefresh();
          }}
          currentUserName={adminInfo.name}
          currentUserId={adminInfo.uid}
          isAdmin={true}
        />
      )}
    </div>
  );
};
