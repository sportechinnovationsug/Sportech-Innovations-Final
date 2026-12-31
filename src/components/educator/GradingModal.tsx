import React, { useState, useEffect } from 'react';
import {
  X,
  Award,
  CheckCircle2,
  FileText,
  HelpCircle,
  ExternalLink,
  Sparkles,
  Download,
  Link as LinkIcon,
  BookOpen,
  ShieldAlert,
} from 'lucide-react';
import { LearningMaterial, Submission } from '../../types';
import { InAppMediaViewerModal, InAppMediaItem } from '../education/InAppMediaViewerModal';
import { getReadableErrorMessage } from '../../firebase/errors';
import {
  notifyPopupError,
  safeFiniteNumber,
  safeFormatDateTime,
  safePercentage,
  sanitizeDownloadFilename,
  sanitizeSafeHref,
  triggerSafeFileDownload,
} from '../../utils/safeHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';
import type { ProjectMarkingSheet } from '../../types';
import { isModuleProject, markingProblem, markingTotal } from '../../utils/moduleProjects';
import { MarkingGuide, MarkingSheet } from './MarkingSheet';
import { gradeLetter as letterOf, type GradeLetter } from '../../utils/gradeScale';

interface GradingModalProps {
  isOpen: boolean;
  onClose: () => void;
  submission: Submission | null;
  material?: LearningMaterial | null;
  onSaveGrade: (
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
  ) => Promise<void>;
  educatorId: string;
  educatorName: string;
  isAdmin?: boolean;
  /** Industrial training has a marking sheet of its own. */
  isTraining?: boolean;
}

export const GradingModal: React.FC<GradingModalProps> = ({
  isOpen,
  onClose,
  submission,
  material,
  onSaveGrade,
  educatorId,
  educatorName,
  isAdmin = false,
  isTraining = false,
}) => {
  const [score, setScore] = useState<number>(0);
  const [maxScore, setMaxScore] = useState<number>(100);
  const [gradeLetter, setGradeLetter] = useState<GradeLetter>('A');
  const [status, setStatus] = useState<'graded' | 'revision_requested'>('graded');
  const [feedback, setFeedback] = useState<string>('');
  const [sheet, setSheet] = useState<ProjectMarkingSheet>({ lines: {} });
  const [sheetProblem, setSheetProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setErrorState] = useState<string | null>(null);
  const setError = (msg: string | null) => {
    setErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Grading Validation Issue',
        where: 'Learner Grading Console · Evaluation Form',
        message: msg,
        source: 'GradingModal',
      });
    }
  };
  const [mediaToPreview, setMediaToPreview] = useState<InAppMediaItem | null>(null);

  useEffect(() => {
    if (submission) {
      const rawMax = safeFiniteNumber(submission.maxScore || material?.totalPoints, 100);
      const currentMax = rawMax > 0 ? rawMax : 100;
      setMaxScore(currentMax);
      const currentScore =
        submission.score !== undefined
          ? Math.max(0, Math.min(currentMax, safeFiniteNumber(submission.score, 0)))
          : Math.round(currentMax * 0.85);
      setScore(currentScore);
      setFeedback(submission.feedback || '');
      setSheet(submission.marking || { ...(isTraining ? { kind: 'training' as const } : {}), lines: {} });
      setSheetProblem('');
      setStatus(submission.status === 'revision_requested' ? 'revision_requested' : 'graded');

      const pct = safePercentage(currentScore, currentMax);
      setGradeLetter(
        submission.gradeLetter ||
        letterOf(pct)
      );
    }
  }, [submission, material, isTraining]);

  if (!isOpen || !submission) return null;

  const currentPercentage = safePercentage(score, maxScore);
  // The project of a module is marked line by line. Everything else gets one mark, as before.
  const hasSheet = Boolean(submission.marking) || Boolean(material && isModuleProject(material));

  const handleScoreChange = (rawVal: string | number) => {
    const parsed = safeFiniteNumber(rawVal, 0);
    const clamped = Math.max(0, Math.min(parsed, maxScore > 0 ? maxScore : 100));
    setScore(clamped);
    const pct = safePercentage(clamped, maxScore);
    setGradeLetter(letterOf(pct));
  };

  const handleQuickPreset = (presetPercentage: number) => {
    const calculated = Math.round((presetPercentage / 100) * maxScore);
    handleScoreChange(calculated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (hasSheet) {
      const wrong = markingProblem(sheet, maxScore, status === 'graded');
      setSheetProblem(wrong);
      if (wrong) return;
    }
    if (!Number.isFinite(score) || score < 0 || score > maxScore) {
      setError(`Score must be between 0 and ${maxScore}.`);
      return;
    }
    if (!feedback.trim()) {
      setError('Please provide feedback comments for the learner.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSaveGrade(submission.id, {
        score: hasSheet ? markingTotal(sheet, maxScore) : score,
        maxScore,
        gradeLetter: hasSheet ? letterOf(safePercentage(markingTotal(sheet, maxScore), maxScore)) : gradeLetter,
        ...(hasSheet ? { marking: sheet } : {}),
        feedback: feedback.trim(),
        gradedBy: educatorId,
        gradedByName: educatorName,
        status,
      });
      onClose();
    } catch (err: any) {
      setError(getReadableErrorMessage(err, 'Failed to record learner grade.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in overflow-y-auto">
      <div className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-2xl shadow-2xl text-slate-900 my-8 flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50 rounded-t-2xl">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Educator Evaluation & Grading
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Submission ID: {submission.id}
              </span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 mt-1">
              Grade Learner: {submission.learnerName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {submission.courseTitle} &bull; <span className="font-semibold text-slate-700">{submission.materialTitle}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form noValidate onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6 overflow-y-auto grow">
          {error && (
            <PopupMessageNotice
              variant="error"
              title="Evaluation Notice"
              message={error}
              onDismiss={() => setError(null)}
            />
          )}

          {/* Learner & Submission Metadata Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#245BFF]/10 text-[#245BFF] flex items-center justify-center font-bold">
                {submission.learnerName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 wrap-break-word">
                <div className="font-bold text-slate-900 min-w-0 wrap-break-word">{submission.learnerName}</div>
                <div className="text-[11px] text-slate-500 min-w-0 wrap-anywhere">{submission.learnerEmail}</div>
              </div>
            </div>

            <div>
              <span className="text-slate-400 block text-[10px] font-semibold">
                Submission Type
              </span>
              <span className="font-semibold text-slate-700 capitalize">
                {submission.submissionType}
              </span>
            </div>

            <div>
              <span className="text-slate-400 block text-[10px] font-semibold">
                Date Submitted
              </span>
              <span className="font-semibold text-slate-700">
                {safeFormatDateTime(submission.submittedAt, 'en-GB')}
              </span>
            </div>
          </div>

          {/* Submitted Work Display */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#245BFF]" />
                <span>Learner's work</span>
              </label>
              <div className="flex items-center gap-2">
                {submission.submissionMethod && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    Method: {submission.submissionMethod.replace('_', ' ')}
                  </span>
                )}
                {submission.status === 'graded' && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Previously Graded ({submission.score}/{submission.maxScore})
                  </span>
                )}
              </div>
            </div>

            {/* 1. If student uploaded a file (PDF, Doc, Sheet, Zip, etc.) */}
            {submission.attachmentUrl && (() => {
              const canAccessSubmissionFile = Boolean(educatorId && educatorId.trim());
              const isQuarantined = submission.attachmentScanStatus === 'quarantined';
              const safeDisplayName = sanitizeDownloadFilename(
                submission.attachmentName,
                'student_solution_deliverable'
              );
              return (
                <div className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs ${
                  isQuarantined ? 'border-red-200 bg-red-50/70' : 'border-[#245BFF]/20 bg-[#245BFF]/5'
                }`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                      isQuarantined ? 'bg-red-100 text-red-700' : 'bg-[#245BFF]/10 text-[#245BFF]'
                    }`}>
                      {isQuarantined ? <ShieldAlert className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <span className={`text-[10px] font-semibold block ${
                        isQuarantined ? 'text-red-700' : 'text-[#245BFF]'
                      }`}>
                        {isQuarantined
                          ? 'Attachment Quarantined (Blocked)'
                          : `Uploaded Solution File (${submission.attachmentType || 'document'})`}
                      </span>
                      <div className="font-bold text-xs text-slate-900 min-w-0 wrap-break-word">
                        {safeDisplayName}
                      </div>
                      {submission.attachmentSize && (
                        <span className="text-[10px] text-slate-500">File Size: {submission.attachmentSize}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isQuarantined || !canAccessSubmissionFile ? (
                      <span className="px-3 py-1.5 rounded-lg bg-red-100 text-red-800 text-xs font-semibold">
                        {isQuarantined ? 'Blocked by Security Scan' : 'Sign In Required'}
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setMediaToPreview({
                              title: safeDisplayName,
                              url: submission.attachmentUrl!,
                              type: submission.attachmentType || 'pdf',
                              description: `Submitted by ${submission.learnerName} for ${submission.materialTitle}`,
                              courseTitle: submission.courseTitle,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-[#245BFF] hover:bg-[#1d4ed8] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Preview in App</span>
                        </button>

                        {sanitizeSafeHref(submission.attachmentUrl, { allowSafeAttachmentDataUri: true }) && (
                          <button
                            type="button"
                            onClick={() => {
                              const dl = triggerSafeFileDownload({
                                url: submission.attachmentUrl,
                                fileName: safeDisplayName,
                                authorized: canAccessSubmissionFile && !isQuarantined,
                              });
                              if (!dl.ok && dl.error) {
                                setError(dl.error);
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
                          >
                            <Download className="w-3.5 h-3.5 text-slate-500" />
                            <span>Download</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* 2. If student provided an external link (Google Drive, Docs, GitHub, etc.) */}
            {submission.externalLink && (
              <div className="p-4 rounded-xl border border-black/10 bg-[#FAF8F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-black/5 text-black flex items-center justify-center shrink-0">
                    <LinkIcon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px]  font-bold text-black/60 tracking-wider">
                        External Solution Link
                      </span>
                      {submission.externalLinkPlatform && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] bg-black/10 text-black font-bold ">
                          {submission.externalLinkPlatform}
                        </span>
                      )}
                    </div>
                    {sanitizeSafeHref(submission.externalLink) ? (
                      <a
                        href={sanitizeSafeHref(submission.externalLink)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[#245BFF] hover:text-black underline min-w-0 wrap-break-word block mt-0.5"
                      >
                        {submission.externalLink}
                      </a>
                    ) : (
                      <span className="text-xs text-slate-500 block mt-0.5">Invalid or unsupported link</span>
                    )}
                  </div>
                </div>

                {sanitizeSafeHref(submission.externalLink) && (
                  <a
                    href={sanitizeSafeHref(submission.externalLink)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-black hover:bg-black/80 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open link in new tab</span>
                  </a>
                )}
              </div>
            )}

            {/* 3. Written notes, solution text, or response description */}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-500 block">
                Learner Written Solution / Context Notes:
              </span>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs text-slate-800 leading-relaxed whitespace-pre-wrap max-h-56 overflow-y-auto">
                {submission.content || 'No additional written text provided with this submission.'}
              </div>
            </div>

            {/* If Quiz submission: show question-by-question breakdown */}
            {submission.submissionType === 'quiz' && material?.quizData?.questions && (
              <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
                <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <HelpCircle className="w-4 h-4 text-[#245BFF]" />
                  <span>Quiz answers</span>
                </h4>
                <div className="space-y-2.5">
                  {material.quizData.questions.map((q, idx) => {
                    const chosenIdx = submission.quizAnswers?.[q.id] ?? submission.quizAnswers?.[`q${idx + 1}`];
                    const isCorrect = chosenIdx !== undefined && chosenIdx === q.correctOptionIndex;
                    return (
                      <div
                        key={q.id || idx}
                        className={`p-2.5 rounded-lg border text-xs ${
                          isCorrect
                            ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                            : chosenIdx !== undefined
                            ? 'bg-slate-50 border-slate-200 text-slate-800'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 font-medium mb-1">
                          <span>Q{idx + 1}: {q.question}</span>
                          <span className="font-bold text-[11px] shrink-0">
                            {isCorrect ? `+${q.points} pts` : `0 / ${q.points} pts`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600">
                          <span className="font-semibold">Learner Choice: </span>
                          {chosenIdx !== undefined ? q.options[chosenIdx] : 'Unanswered'}
                          {isCorrect ? ' (Correct)' : ` (Correct: ${q.options[q.correctOptionIndex]})`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Assessment & Grading Form */}
          <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <h3 className="text-xs font-bold text-slate-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-[#245BFF]" />
              <span>Score and grade</span>
            </h3>

            <MarkingGuide materialId={submission.materialId} />
            {hasSheet && <MarkingSheet sheet={sheet} maxScore={maxScore} onChange={setSheet} />}

            {/* Score Presets */}
            {!hasSheet && <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-slate-500 font-semibold">Quick Presets:</span>
              {[
                { label: 'Full Marks (100%)', pct: 100 },
                { label: 'A+ (90%)', pct: 90 },
                { label: 'B+ (75%)', pct: 75 },
                { label: 'Pass (50%)', pct: 50 },
              ].map((preset) => (
                <button
                  key={preset.pct}
                  type="button"
                  onClick={() => handleQuickPreset(preset.pct)}
                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 shadow-2xs"
                >
                  {preset.label}
                </button>
              ))}
            </div>}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {!hasSheet && <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Score Awarded (out of {maxScore}) *
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    required
                    min="0"
                    max={maxScore}
                    value={Number.isFinite(score) ? score : 0}
                    onChange={(e) => handleScoreChange(e.target.value)}
                    className="w-24 px-3 py-2 bg-white border border-slate-300 rounded-xl text-base font-bold text-slate-900 text-center focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
                  />
                  <span className="text-xs text-slate-500 font-medium">/ {maxScore} pts</span>
                </div>
              </div>}

              {!hasSheet && <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Calculated Percentage & Letter
                </label>
                <div className="flex items-center gap-2 py-1">
                  <span className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-extrabold text-base text-slate-900">
                    {currentPercentage}%
                  </span>
                  <span
                    className={`px-3 py-1.5 rounded-xl font-extrabold text-base border ${
                      gradeLetter.startsWith('A')
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : gradeLetter.startsWith('B')
                        ? 'bg-[#245BFF]/10 text-[#245BFF] border-[#245BFF]/30'
                        : gradeLetter.startsWith('C')
                        ? 'bg-black/5 text-black border-black/10'
                        : 'bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                  >
                    Grade {gradeLetter}
                  </span>
                </div>
              </div>}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Grading Status *
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as any)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
                >
                  <option value="graded">Graded & Completed</option>
                  <option value="revision_requested">Revision Requested (Re-submit)</option>
                </select>
              </div>
            </div>

            {/* Formatted Feedback & Coaching Remarks */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Constructive Feedback & Tactical Coaching Remarks *
              </label>
              <textarea
                required
                rows={4}
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Write specific feedback for this learner: strengths identified, tactical adjustments needed, recommendations for next drills, or praise for thorough execution..."
                className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF] leading-relaxed font-sans"
              />
              <span className="text-[10px] text-slate-500 block mt-1">
                {isAdmin
                  ? 'This feedback will be released directly to the learner on their dashboard and course record.'
                  : 'Grade and feedback will be reviewed and approved by the Administrator before becoming visible to the learner.'}
              </span>
            </div>
          </div>

          {sheetProblem && <p role="alert" className="rounded-[14px] border border-red-200 bg-red-50 px-4 py-3 text-[15px] text-red-800">{sheetProblem}</p>}

          {/* Modal Footer Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#245BFF]" />
              <span>Graded by <strong className="text-slate-700">{educatorName}</strong></span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1d4ed8] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Recording Grade...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{isAdmin ? 'Save grade and feedback' : 'Send grade for approval'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* In-App Reader for Submitted Files */}
      <InAppMediaViewerModal
        media={mediaToPreview}
        onClose={() => setMediaToPreview(null)}
      />
    </div>
  );
};
