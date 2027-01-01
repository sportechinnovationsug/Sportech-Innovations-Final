import React, { useEffect, useState, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  X,
  Upload,
  Link as LinkIcon,
  FileText,
  Send,
  BookOpen,
  Layers,
  Award,
  Clock,
  CheckCircle2,
  XCircle,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { LearningMaterial, Submission } from '../../types';
import { educationService, QUIZ_TRIES, type QuizResult } from '../../services/educationService';
import { notifyPopupError, safeFormatDate, safeFormatDateTime } from '../../utils/safeHelpers';
import { readLocalDocumentFile } from '../../utils/fileUpload';
import { isGradeApprovedForLearner, isGradeRevisionApproved } from '../../utils/approvalHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { ProjectTextView } from './ModuleProjectPanel';
import { TaskText } from './TopicTasks';

interface AssessmentHandInModalProps {
  material: LearningMaterial;
  existingSubmission?: Submission | null;
  currentUser?: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
  } | null;
  courseTitle?: string;
  onClose: () => void;
  onSubmitted?: (savedSubmission: Submission) => void;
}

export const AssessmentHandInModal: React.FC<AssessmentHandInModalProps> = ({
  material,
  existingSubmission,
  currentUser,
  courseTitle,
  onClose,
  onSubmitted,
}) => {
  const isQuiz = material.type === 'quiz' || (material.quizData?.questions && material.quizData.questions.length > 0);

  // Keyboard: focus stays inside this window (task 10.1j). Escape is left off so answers are not lost by accident.
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: true });

  // Active method for non-quiz assessments
  const [activeMethod, setActiveMethod] = useState<'file' | 'link' | 'text'>(
    existingSubmission?.attachmentUrl
      ? 'file'
      : existingSubmission?.externalLink
      ? 'link'
      : 'file'
  );

  // Form states
  const [uploadedFile, setUploadedFile] = useState<{
    fileName: string;
    fileSizeFormatted: string;
    dataUrl: string;
    detectedType: 'pdf' | 'slides' | 'sheet' | 'doc' | 'zip' | 'other';
    storageObjectKey?: string;
    sha256?: string;
    scanStatus?: 'verified_clean' | 'pending_scan' | 'quarantined';
  } | null>(
    existingSubmission?.attachmentUrl
      ? {
          fileName: existingSubmission.attachmentName || 'submitted_assignment_file',
          fileSizeFormatted: existingSubmission.attachmentSize || '',
          dataUrl: existingSubmission.attachmentUrl,
          detectedType: existingSubmission.attachmentType || 'other',
          storageObjectKey: existingSubmission.attachmentStorageKey,
          sha256: existingSubmission.attachmentSha256,
          scanStatus: existingSubmission.attachmentScanStatus,
        }
      : null
  );

  const [externalLink, setExternalLink] = useState(existingSubmission?.externalLink || '');
  const [selectedPlatform, setSelectedPlatform] = useState<string>(
    existingSubmission?.externalLinkPlatform || 'Google Drive'
  );

  const [textContent, setTextContent] = useState(existingSubmission?.content || '');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  const [uploadError, setUploadErrorState] = useState<string | null>(null);
  const setUploadError = (msg: string | null) => {
    setUploadErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Assessment File Upload Issue',
        where: 'Assessment Hand-In · File Upload',
        message: msg,
        source: 'AssessmentHandInModal.upload',
      });
    }
  };
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [quizResult, setQuizResult] = useState<QuizResult | null>(null);
  /** The last try, while the learner fills in a new one. */
  const [lastTry, setLastTry] = useState<QuizResult | null>(null);
  const [isQuizLoading, setIsQuizLoading] = useState(isQuiz);
  useEffect(() => {
    if (!isQuiz) return;
    let live = true;
    educationService.getMyQuiz(material.id)
      .then((quiz) => live && quiz?.tries && setQuizResult(quiz as QuizResult))
      // Without this the learner can still answer; the database counts the tries.
      .catch((err) => console.warn('Could not read the tries of this quiz:', err))
      .finally(() => live && setIsQuizLoading(false));
    return () => {
      live = false;
    };
  }, [isQuiz, material.id]);
  const [submitError, setSubmitErrorState] = useState<string | null>(null);
  const setSubmitError = (msg: string | null) => {
    setSubmitErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Assessment Submission Issue',
        where: 'Assessment Hand-In · Submission Check',
        message: msg,
        source: 'AssessmentHandInModal.submit',
      });
    }
  };

  // Local file picker handler
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    if (file.size > 750 * 1024) {
      setUploadError(
        'Direct file upload supports verified documents up to 750 KB. For larger files, please upload to Google Drive or OneDrive and use "Share Link".'
      );
      return;
    }

    try {
      const res = await readLocalDocumentFile(file);
      setUploadedFile({
        fileName: res.sanitizedFileName || res.fileName,
        fileSizeFormatted: res.fileSizeFormatted,
        dataUrl: res.dataUrl,
        detectedType: res.detectedType,
        storageObjectKey: res.storageObjectKey,
        sha256: res.sha256,
        scanStatus: res.scanStatus || 'verified_clean',
      });
      setActiveMethod('file');
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'File failed security verification or could not be read. Try another document or provide an external link.';
      setUploadError(msg);
    }
  };

  // Submit assessment handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!currentUser?.uid) {
      setSubmitError('Please sign in with your verified Sportech account before submitting an assessment.');
      return;
    }

    // Validation
    if (isQuiz) {
      const questions = material.quizData?.questions || [];
      const answeredCount = Object.keys(quizAnswers).length;
      if (answeredCount < questions.length) {
        setSubmitError(`Please answer all ${questions.length} quiz questions before submitting (currently answered: ${answeredCount}/${questions.length}).`);
        return;
      }
    } else {
      if (activeMethod === 'file' && !uploadedFile) {
        setSubmitError('Please choose and upload your solution file (PDF, Word, Excel, ZIP, etc.), or switch to Link / Text response.');
        return;
      }
      if (activeMethod === 'link') {
        if (!externalLink.trim()) {
          setSubmitError('Please enter the URL link to your completed assignment (e.g., Google Drive, Docs, GitHub).');
          return;
        }
        if (!externalLink.startsWith('http://') && !externalLink.startsWith('https://')) {
          setSubmitError('Please provide a valid web URL starting with https:// or http://');
          return;
        }
      }
      if (activeMethod === 'text' && !textContent.trim()) {
        setSubmitError('Please enter your written solution or response text.');
        return;
      }
    }

    setSubmitting(true);

    try {
      if (isQuiz) {
        // The database marks the quiz (task 4.6): the browser only sends answers.
        const result = await educationService.submitQuiz(material.id, quizAnswers);
        setQuizResult(result);
        if (onSubmitted) {
          onSubmitted({
            ...(existingSubmission || {}),
            id: result.submissionId,
            materialId: material.id,
            materialTitle: material.title,
            courseId: material.courseId,
            courseTitle: courseTitle || material.courseTitle || '',
            serviceId: material.serviceId || 'coach-education',
            lessonId: material.lessonId,
            lessonTitle: material.lessonTitle,
            topicId: material.topicId,
            topicTitle: material.topicTitle,
            userId: currentUser.uid,
            learnerName: currentUser.displayName || currentUser.email || 'Enrolled Sportech Student',
            learnerEmail: currentUser.email || '',
            submissionType: material.type,
            submissionMethod: 'interactive_quiz',
            submittedAt: result.best.submittedAt,
            content: `Completed ${Object.keys(quizAnswers).length} quiz questions. Score: ${result.best.score}/${result.maxScore}`,
            status: 'graded',
            score: result.best.score,
            maxScore: result.maxScore,
            percentage: result.best.percentage,
            gradeLetter: result.best.gradeLetter as Submission['gradeLetter'],
            feedback: `Automatic quiz evaluation: ${result.best.score} / ${result.maxScore} points.`,
          } as Submission);
        }
        return;
      }

      // Determine method
      const chosenMethod = activeMethod === 'file'
        ? 'file_upload'
        : activeMethod === 'link'
        ? 'external_link'
        : 'text_response';

      // Summary content string
      let summaryText = textContent.trim();
      if (!summaryText) {
        if (chosenMethod === 'file_upload' && uploadedFile) {
          summaryText = `Solution attached via file: ${uploadedFile.fileName} (${uploadedFile.fileSizeFormatted})`;
        } else if (chosenMethod === 'external_link' && externalLink) {
          summaryText = `Assignment link (${selectedPlatform}): ${externalLink}`;
        }
      }

      const submissionPayload: Submission = {
        id: existingSubmission?.id || `sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        materialId: material.id,
        materialTitle: material.title,
        courseId: material.courseId,
        courseTitle: courseTitle || material.courseTitle || 'Sportech Academic Course',
        serviceId: material.serviceId || 'coach-education',
        lessonId: material.lessonId,
        lessonTitle: material.lessonTitle,
        topicId: material.topicId,
        topicTitle: material.topicTitle,
        userId: currentUser.uid,
        learnerName: currentUser.displayName || currentUser.email || 'Enrolled Sportech Student',
        learnerEmail: currentUser.email || '',
        submissionType: material.type,
        submissionMethod: chosenMethod,
        submittedAt: new Date().toISOString(),
        content: summaryText,
        attachmentUrl: activeMethod === 'file' && uploadedFile ? uploadedFile.dataUrl : undefined,
        attachmentName: activeMethod === 'file' && uploadedFile ? uploadedFile.fileName : undefined,
        attachmentType: activeMethod === 'file' && uploadedFile ? uploadedFile.detectedType : undefined,
        attachmentSize: activeMethod === 'file' && uploadedFile ? uploadedFile.fileSizeFormatted : undefined,
        attachmentStorageKey: activeMethod === 'file' && uploadedFile ? uploadedFile.storageObjectKey : undefined,
        attachmentSha256: activeMethod === 'file' && uploadedFile ? uploadedFile.sha256 : undefined,
        attachmentScanStatus: activeMethod === 'file' && uploadedFile ? (uploadedFile.scanStatus || 'verified_clean') : undefined,
        externalLink: activeMethod === 'link' ? externalLink.trim() : undefined,
        externalLinkPlatform: activeMethod === 'link' ? selectedPlatform : undefined,
        status: 'pending',
        score: existingSubmission?.score,
        maxScore: material.totalPoints || 100,
        percentage: existingSubmission?.percentage,
        gradeLetter: existingSubmission?.gradeLetter,
        feedback: existingSubmission?.feedback,
      };

      await educationService.saveSubmission(submissionPayload);

      setSubmitSuccess('Your work has been handed in. Your educator will grade it.');

      if (onSubmitted) {
        onSubmitted(submissionPayload);
      }

      setTimeout(() => {
        onClose();
      }, 1400);
    } catch (err: unknown) {
      console.info('Failed to submit assignment:', err);
      const reason = err instanceof Error && err.message ? err.message : '';
      setSubmitError(
        isQuiz && reason && !/fetch|network/i.test(reason)
          ? reason
          : 'Your work could not be submitted. Check your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="hand-in-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-in fade-in overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl text-slate-900 my-6 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded text-xs font-semibold capitalize bg-[#245BFF]/10 text-[#245BFF] border border-[#245BFF]/30">
                {isQuiz ? 'Quiz' : material.type.replace('_', ' ')}
              </span>
              <span className="text-xs font-bold text-black bg-black/5 px-2 py-0.5 rounded border border-black/10">
                {material.totalPoints || 100} marks
              </span>
              {material.topicTitle && (
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-black/5 text-black/70 border border-black/10 flex items-center gap-1">
                  <Layers className="w-3 h-3 text-black/50" />
                  <span>Topic: {material.topicTitle}</span>
                </span>
              )}
            </div>
            <h3 id="hand-in-title" className="text-base sm:text-lg font-bold text-slate-900 mt-1">
              {material.title}
            </h3>
            {material.dueDate && (
              <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                <Clock className="w-3 h-3 text-slate-400" />
                <span>Due {safeFormatDate(material.dueDate)}</span>
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-11 h-11 flex items-center justify-center text-slate-500 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Existing Submission Status Alert */}
        {existingSubmission && !isQuiz && (
          <div className="px-5 py-3 border-b border-slate-200 bg-[#FAF8F3] flex items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#245BFF] shrink-0" />
              <div>
                <span className="font-semibold text-slate-900">
                  {isGradeApprovedForLearner(existingSubmission)
                    ? `Graded: ${existingSubmission.score}/${existingSubmission.maxScore} (${existingSubmission.gradeLetter || '—'})`
                    : existingSubmission.gradeApprovalStatus === 'pending_approval'
                    ? 'Graded, waiting for approval'
                    : isGradeRevisionApproved(existingSubmission)
                    ? 'Your educator asked for changes'
                    : 'Handed in, waiting for grading'}
                </span>
                <span className="text-[11px] text-slate-600 block">
                  Last submitted {safeFormatDateTime(existingSubmission.submittedAt)}
                </span>
              </div>
            </div>
            {existingSubmission.feedback &&
              (isGradeApprovedForLearner(existingSubmission) ||
                isGradeRevisionApproved(existingSubmission)) && (
                <div className="text-[11px] text-black/80 font-medium bg-white px-2.5 py-1 rounded-lg border border-black/10 max-w-xs min-w-0 wrap-break-word">
                  Feedback: {existingSubmission.feedback}
                </div>
              )}
          </div>
        )}

        {quizResult && (
          <div className="p-5 sm:p-6 space-y-5 overflow-y-auto grow" aria-live="polite">
            <div className="rounded-2xl border border-black/10 bg-[#FAF8F3] p-5 text-center">
              <p className="text-[15px] font-semibold text-[#5E6168]">Your result, try {quizResult.tries} of {QUIZ_TRIES}</p>
              <p className="mt-1 text-4xl font-bold text-black">
                {quizResult.score} / {quizResult.maxScore}
              </p>
              <p className="mt-1 text-sm text-black/70">
                {quizResult.percentage}% · Grade {quizResult.gradeLetter}
              </p>
              {quizResult.best.score > quizResult.score && (
                <p className="mt-2 text-[15px] font-semibold text-black">Your best result counts: {quizResult.best.score} / {quizResult.maxScore}</p>
              )}
              <p className="mt-2 text-[15px] leading-relaxed text-[#3A3D44]">
                {quizResult.isOpen
                  ? quizResult.best.percentage >= 100 ? 'Full marks. Well done!' : 'You have used your three tries. Below you see the right answers.'
                  : `You have ${quizResult.triesLeft === 1 ? 'one more try' : `${quizResult.triesLeft} more tries`}. Read the notes again first. The right answers show after the third try.`}
              </p>
            </div>
            <ol className="space-y-3">
              {(material.quizData?.questions || []).map((q, qIdx) => {
                const r = quizResult.review.find((item) => item.questionId === q.id);
                const correct = Boolean(r?.isCorrect);
                return (
                  <li
                    key={q.id}
                    className={`rounded-xl border p-4 ${correct ? 'border-[#16A34A]/40 bg-[#16A34A]/5' : 'border-[#DC2626]/40 bg-[#DC2626]/5'}`}
                  >
                    <div className="flex items-start gap-2">
                      {correct ? (
                        <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-5 h-5 text-[#DC2626] shrink-0" aria-hidden="true" />
                      )}
                      <div className="min-w-0 text-[15px] leading-snug">
                        <p className="font-semibold text-black">
                          {qIdx + 1}. {q.question}
                          <span className="sr-only">{correct ? ' (correct)' : ' (incorrect)'}</span>
                        </p>
                        <p className="mt-1 text-black/70">
                          Your answer: {typeof r?.chosenIndex === 'number' ? q.options[r.chosenIndex] : '—'}
                        </p>
                        {!correct && typeof r?.correctIndex === 'number' && (
                          <p className="mt-0.5 text-black">Correct answer: {q.options[r.correctIndex]}</p>
                        )}
                        {r?.explanation && <p className="mt-1.5 text-black/60">{r.explanation}</p>}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className="pt-4 border-t border-black/10 flex flex-wrap justify-end gap-2.5">
              {!quizResult.isOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setLastTry(quizResult);
                    setQuizAnswers({});
                    setSubmitError(null);
                    setQuizResult(null);
                  }}
                  className="min-h-11 px-5 rounded-xl border border-[#E2E2DC] bg-white hover:bg-[#F3F3EF] text-black font-semibold text-[15px] cursor-pointer focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
                >
                  Try again
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 px-5 rounded-xl bg-[#245BFF] hover:bg-[#1d4ed8] text-white font-semibold text-[15px] cursor-pointer focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {isQuizLoading && <p role="status" className="p-6 text-[16px] text-[#3A3D44]">Opening the quiz…</p>}

        {/* Scrollable Form Content */}
        {!quizResult && !isQuizLoading && (
        <form noValidate onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto grow">
          {submitError && (
            <PopupMessageNotice
              variant="error"
              title="Couldn't submit"
              message={submitError}
              onDismiss={() => setSubmitError(null)}
            />
          )}
          {submitSuccess && (
            <PopupMessageNotice
              variant="success"
              title="Handed in"
              message={submitSuccess}
              onDismiss={() => setSubmitSuccess(null)}
            />
          )}

          {/* Prompt & Instructions */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <span className="font-bold text-slate-900 text-[15px] block">
              Instructions
            </span>
            {material.type === 'project' ? (
              <ProjectTextView text={material.content || material.description} />
            ) : (
              <TaskText text={material.content || material.description} />
            )}

            {material.resourceLinks && material.resourceLinks.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 block">
                  Reference materials
                </span>
                {material.resourceLinks.map((r, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 text-[11px] text-[#245BFF]">
                    <BookOpen className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                    <span className="font-medium">{r.title}</span>
                    <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-[#245BFF]/10 border border-[#245BFF]/20">
                      {r.fileType}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* QUIZ INTERACTIVE QUESTIONS */}
          {isQuiz && material.quizData?.questions && (
            <div className="space-y-4">
              <p className="rounded-xl bg-[#EDF2FF] p-4 text-[15px] leading-relaxed text-black">
                {lastTry ? <><strong>Try {lastTry.tries + 1} of {QUIZ_TRIES}.</strong> Your best result is {lastTry.best.score} of {lastTry.maxScore}, and it stays when this try is lower.</>
                  : <><strong>You have three tries.</strong> Your best result counts. After a try you see which questions were wrong. The right answers show after the third try, or after full marks.</>}
              </p>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm block">
                  Questions ({material.quizData.questions.length})
                </span>
                <span className="text-[14px] font-semibold text-[#3A3D44]" aria-live="polite">
                  {Object.keys(quizAnswers).length} of {material.quizData.questions.length} answered
                </span>
              </div>

              {material.quizData.questions.map((q, qIdx) => (
                <div key={q.id} role="radiogroup" aria-labelledby={`question-${q.id}`} className="min-w-0 p-4 rounded-xl border border-slate-200 space-y-3 bg-white shadow-2xs">
                  <div className="flex items-start justify-between gap-2">
                    <span id={`question-${q.id}`} className="min-w-0 wrap-break-word text-[17px] font-semibold leading-snug text-black">
                      {qIdx + 1}. {q.question}
                      {lastTry?.review.some((r) => r.questionId === q.id && !r.isCorrect) && <span className="mt-1 block text-[14px] font-semibold text-red-700">Wrong in your last try</span>}
                    </span>
                    <span className="text-[13px] font-bold text-[#245BFF] bg-[#245BFF]/10 px-2 py-0.5 rounded border border-[#245BFF]/30 shrink-0">
                      {q.points || 10} {q.points === 1 ? 'mark' : 'marks'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {q.options.map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className={`flex min-h-[48px] items-center gap-3 px-3 py-2 rounded-lg border text-[16px] leading-snug cursor-pointer transition-colors ${
                          quizAnswers[q.id] === oIdx
                            ? 'bg-[#245BFF]/10 border-[#245BFF] text-black font-medium'
                            : 'bg-slate-50/50 border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={quizAnswers[q.id] === oIdx}
                          onChange={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                          className="h-5 w-5 shrink-0 accent-[#245BFF]"
                        />
                        <span className="min-w-0 wrap-break-word">{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* NON-QUIZ DELIVERABLE: FILE UPLOAD OR EXTERNAL LINK OR WRITTEN WORK */}
          {!isQuiz && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-sm font-bold text-slate-900 block">
                  How do you want to hand in your work?
                </label>
              </div>

              {/* Method Tabs */}
              <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setActiveMethod('file')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    activeMethod === 'file'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload File</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveMethod('link')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    activeMethod === 'link'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  <span>Share Link</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveMethod('text')}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                    activeMethod === 'text'
                      ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Written Answer</span>
                </button>
              </div>

              {/* OPTION 1: FILE UPLOAD */}
              {activeMethod === 'file' && (
                <div className="space-y-3">
                  {uploadError && (
                    <PopupMessageNotice
                      variant="error"
                      message={uploadError}
                      onDismiss={() => setUploadError(null)}
                    />
                  )}

                  {!uploadedFile ? (
                    <label className="border-2 border-dashed border-slate-300 hover:border-[#245BFF] rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer bg-slate-50 hover:bg-[#245BFF]/5 transition-colors group">
                      <input
                        type="file"
                        onChange={handleFileUpload}
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,.png,.jpg,.jpeg"
                        className="hidden"
                      />
                      <div className="w-12 h-12 rounded-xl bg-[#245BFF]/10 group-hover:bg-[#245BFF]/20 text-[#245BFF] flex items-center justify-center mb-3 transition-colors">
                        <Upload className="w-6 h-6" />
                      </div>
                      <span className="text-xs font-bold text-slate-900">
                        Choose a file from your device
                      </span>
                      <span className="text-[11px] text-slate-500 mt-1 max-w-sm">
                        Supports PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), ZIP project archives, and images (up to 750 KB).
                      </span>
                    </label>
                  ) : (
                    <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-xs text-slate-900 min-w-0 wrap-break-word">
                            {uploadedFile.fileName}
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2">
                            <span>{uploadedFile.fileSizeFormatted}</span>
                            <span>•</span>
                            <span className="uppercase font-semibold text-emerald-700">
                              {uploadedFile.detectedType}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <label className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer flex items-center gap-1">
                          <input
                            type="file"
                            onChange={handleFileUpload}
                            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,.png,.jpg,.jpeg"
                            className="hidden"
                          />
                          <RefreshCw className="w-3 h-3" />
                          <span>Change</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => setUploadedFile(null)}
                          className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Optional comments with file */}
                  <div className="space-y-1.5 pt-1">
                    <label className="text-[11px] font-semibold text-slate-700">
                      Notes for your educator (optional)
                    </label>
                    <textarea
                      rows={3}
                      value={textContent}
                      onChange={(e) => setTextContent(e.target.value)}
                      placeholder="Add any specific context, assumptions, or questions for your educator regarding this file submission..."
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
                    />
                  </div>
                </div>
              )}

              {/* OPTION 2: EXTERNAL LINK */}
              {activeMethod === 'link' && (
                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Where is it saved?
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Google Drive',
                        'Google Docs',
                        'GitHub',
                        'Figma',
                        'Dropbox',
                        'OneDrive',
                        'Other Link',
                      ].map((plat) => (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => setSelectedPlatform(plat)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                            selectedPlatform === plat
                              ? 'bg-[#245BFF]/10 border-[#245BFF] text-[#245BFF] font-semibold'
                              : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {plat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                      <span>Link to your work *</span>
                      <span className="text-[10px] text-slate-400">e.g. Google Drive, Docs, GitHub repo</span>
                    </label>
                    <div className="relative">
                      <LinkIcon className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                      <input
                        type="url"
                        required
                        value={externalLink}
                        onChange={(e) => setExternalLink(e.target.value)}
                        placeholder={
                          selectedPlatform === 'Google Drive'
                            ? 'https://drive.google.com/file/d/.../view?usp=sharing'
                            : selectedPlatform === 'GitHub'
                            ? 'https://github.com/username/project-drill'
                            : 'https://docs.google.com/document/d/.../edit?usp=sharing'
                        }
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-[#245BFF]/5 border border-[#245BFF]/20 text-black/80 text-[11px] leading-relaxed">
                    <strong>Tip for Google Drive & Docs links:</strong> Make sure the link sharing setting is set to <em>"Anyone with the link can view"</em> so that your instructor and grading team can inspect your work.
                  </div>

                  {/* Optional notes with link */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-700">
                      Notes for your educator (optional)
                    </label>
                    <textarea
                      rows={3}
                      value={textContent}
                      onChange={(e) => setTextContent(e.target.value)}
                      placeholder="Briefly describe what you did or point out specific sheets/sections in your link..."
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
                    />
                  </div>
                </div>
              )}

              {/* OPTION 3: WRITTEN ANSWER */}
              {activeMethod === 'text' && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Your answer *
                  </label>
                  <textarea
                    required
                    rows={8}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    placeholder="Type your detailed answer, methodology, training schedules, tactical diagrams breakdown, or solution steps here..."
                    className="w-full p-3 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF] leading-relaxed font-mono"
                  />
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Your text response will be submitted directly to the grading queue.</span>
                    <span>{textContent.trim().split(/\s+/).filter(Boolean).length} words</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={submitting}
              className="min-h-11 px-5 rounded-xl bg-[#245BFF] hover:bg-[#1d4ed8] text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isQuiz
                      ? 'Submit quiz'
                      : existingSubmission
                      ? 'Hand in revised work'
                      : 'Hand in work'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};
