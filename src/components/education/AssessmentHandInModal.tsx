import React, { useState } from 'react';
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
  Trash2,
  RefreshCw,
} from 'lucide-react';
import { LearningMaterial, Submission } from '../../types';
import { educationService } from '../../services/educationService';
import { notifyPopupError, safeFormatDate, safeFormatDateTime } from '../../utils/safeHelpers';
import { readLocalDocumentFile } from '../../utils/fileUpload';
import { isGradeApprovedForLearner, isGradeRevisionApproved } from '../../utils/approvalHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';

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
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>(
    existingSubmission?.quizAnswers || {}
  );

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
      // Calculate quiz score if quiz
      let calculatedScore: number | undefined;
      let calculatedPercentage: number | undefined;
      let calculatedGradeLetter: 'A' | 'B' | 'C' | 'D' | 'F' | undefined;

      if (isQuiz && material.quizData?.questions) {
        let earned = 0;
        let total = 0;
        material.quizData.questions.forEach((q) => {
          total += q.points || 10;
          if (quizAnswers[q.id] === q.correctOptionIndex) {
            earned += q.points || 10;
          }
        });
        calculatedScore = earned;
        const pct = total > 0 ? Math.round((earned / total) * 100) : 0;
        calculatedPercentage = pct;
        if (pct >= 85) calculatedGradeLetter = 'A';
        else if (pct >= 70) calculatedGradeLetter = 'B';
        else if (pct >= 55) calculatedGradeLetter = 'C';
        else if (pct >= 40) calculatedGradeLetter = 'D';
        else calculatedGradeLetter = 'F';
      }

      // Determine method
      const chosenMethod = isQuiz
        ? 'interactive_quiz'
        : activeMethod === 'file'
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
        } else if (chosenMethod === 'interactive_quiz') {
          summaryText = `Completed ${Object.keys(quizAnswers).length} quiz questions. Score: ${calculatedScore}/${material.totalPoints || 100}`;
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
        quizAnswers: isQuiz ? quizAnswers : undefined,
        status: isQuiz ? 'graded' : 'pending',
        score: isQuiz ? calculatedScore : existingSubmission?.score,
        maxScore: material.totalPoints || 100,
        percentage: isQuiz ? calculatedPercentage : existingSubmission?.percentage,
        gradeLetter: isQuiz ? calculatedGradeLetter : existingSubmission?.gradeLetter,
        feedback: isQuiz
          ? `Automatic quiz evaluation: ${calculatedScore} / ${material.totalPoints || 100} points.`
          : existingSubmission?.feedback,
      };

      await educationService.saveSubmission(submissionPayload);

      setSubmitSuccess(
        isQuiz
          ? `Quiz completed! Your score: ${calculatedScore} / ${material.totalPoints || 100} pts (${calculatedPercentage}%).`
          : 'Your solution has been successfully handed in and queued for the educator to grade!'
      );

      if (onSubmitted) {
        onSubmitted(submissionPayload);
      }

      setTimeout(() => {
        onClose();
      }, 1400);
    } catch (err: unknown) {
      console.info('Failed to submit assignment:', err);
      setSubmitError('Failed to submit assignment. Please verify your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-in fade-in overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-2xl text-slate-900 my-6 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                {isQuiz ? 'Interactive Quiz' : material.type.replace('_', ' ')}
              </span>
              <span className="text-xs font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                Max Marks: {material.totalPoints || 100} pts
              </span>
              {material.topicTitle && (
                <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-purple-50 text-purple-700 border border-purple-200 flex items-center gap-1">
                  <Layers className="w-3 h-3 text-purple-500" />
                  <span>Topic: {material.topicTitle}</span>
                </span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-bold font-['Space_Grotesk'] text-slate-900 mt-1">
              {material.title}
            </h3>
            {material.dueDate && (
              <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                <Clock className="w-3 h-3 text-slate-400" />
                <span>Due Date: {safeFormatDate(material.dueDate)}</span>
              </div>
            )}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Existing Submission Status Alert */}
        {existingSubmission && (
          <div className="px-5 py-3 border-b border-slate-200 bg-amber-50/70 flex items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span className="font-semibold text-slate-900">
                  {isGradeApprovedForLearner(existingSubmission)
                    ? `Previously Graded: ${existingSubmission.score}/${existingSubmission.maxScore} (${existingSubmission.gradeLetter || '—'})`
                    : existingSubmission.gradeApprovalStatus === 'pending_approval'
                    ? 'Evaluated — Pending Administrator Approval'
                    : isGradeRevisionApproved(existingSubmission)
                    ? 'Revision Requested by Educator'
                    : 'Submitted (Pending Educator Review)'}
                </span>
                <span className="text-[11px] text-slate-600 block">
                  Last submitted {safeFormatDateTime(existingSubmission.submittedAt)}
                </span>
              </div>
            </div>
            {existingSubmission.feedback &&
              (isGradeApprovedForLearner(existingSubmission) ||
                isGradeRevisionApproved(existingSubmission)) && (
                <div className="text-[11px] text-amber-900 font-medium bg-white/80 px-2.5 py-1 rounded-lg border border-amber-200 max-w-xs truncate">
                  Feedback: {existingSubmission.feedback}
                </div>
              )}
          </div>
        )}

        {/* Scrollable Form Content */}
        <form noValidate onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-5 overflow-y-auto grow">
          {submitError && (
            <PopupMessageNotice
              variant="error"
              title="Submission Notice"
              message={submitError}
              onDismiss={() => setSubmitError(null)}
            />
          )}
          {submitSuccess && (
            <PopupMessageNotice
              variant="success"
              title="Submission Recorded"
              message={submitSuccess}
              onDismiss={() => setSubmitSuccess(null)}
            />
          )}

          {/* Prompt & Instructions */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
            <span className="font-bold text-slate-900 uppercase tracking-wider text-[10px] block">
              Educator Instructions & Deliverable Prompt:
            </span>
            <p className="text-slate-700 leading-relaxed whitespace-pre-line">
              {material.content || material.description}
            </p>

            {material.resourceLinks && material.resourceLinks.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 block">
                  Reference Materials provided by Educator:
                </span>
                {material.resourceLinks.map((r, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 text-[11px] text-blue-700">
                    <BookOpen className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span className="font-medium">{r.title}</span>
                    <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200">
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
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-xs uppercase tracking-wider block">
                  Interactive Quiz Questions ({material.quizData.questions.length})
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  {Object.keys(quizAnswers).length} of {material.quizData.questions.length} answered
                </span>
              </div>

              {material.quizData.questions.map((q, qIdx) => (
                <div key={q.id} className="p-4 rounded-xl border border-slate-200 space-y-3 bg-white shadow-2xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-xs text-slate-900">
                      {qIdx + 1}. {q.question}
                    </span>
                    <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 shrink-0">
                      {q.points || 10} pts
                    </span>
                  </div>

                  <div className="space-y-1.5 pl-2">
                    {q.options.map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className={`flex items-center gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                          quizAnswers[q.id] === oIdx
                            ? 'bg-blue-50 border-blue-400 text-blue-900 font-medium'
                            : 'bg-slate-50/50 border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={quizAnswers[q.id] === oIdx}
                          onChange={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                          className="text-blue-600 focus:ring-blue-500"
                        />
                        <span>{opt}</span>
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
                <label className="text-xs font-bold text-slate-900 uppercase tracking-wider block">
                  How are you submitting your assignment?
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
                    <label className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl p-6 flex flex-col items-center justify-center text-center cursor-pointer bg-slate-50 hover:bg-blue-50/40 transition-colors group">
                      <input
                        type="file"
                        onChange={handleFileUpload}
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.txt,.png,.jpg,.jpeg"
                        className="hidden"
                      />
                      <div className="w-12 h-12 rounded-xl bg-blue-100 group-hover:bg-blue-200 text-blue-700 flex items-center justify-center mb-3 transition-colors">
                        <Upload className="w-6 h-6" />
                      </div>
                      <span className="text-xs font-bold text-slate-900">
                        Click to select solution file from your device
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
                          <div className="font-bold text-xs text-slate-900 truncate">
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
                      Notes or Comments for the Educator (Optional):
                    </label>
                    <textarea
                      rows={3}
                      value={textContent}
                      onChange={(e) => setTextContent(e.target.value)}
                      placeholder="Add any specific context, assumptions, or questions for your educator regarding this file submission..."
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                </div>
              )}

              {/* OPTION 2: EXTERNAL LINK */}
              {activeMethod === 'link' && (
                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Link Source / Platform:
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
                              ? 'bg-blue-50 border-blue-400 text-blue-800 font-semibold'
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
                      <span>Assignment URL Link *</span>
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
                        className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 text-blue-900 text-[11px] leading-relaxed">
                    <strong>Tip for Google Drive & Docs links:</strong> Make sure the link sharing setting is set to <em>"Anyone with the link can view"</em> so that your instructor and grading team can inspect your work.
                  </div>

                  {/* Optional notes with link */}
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-slate-700">
                      Notes or Summary of your Work (Optional):
                    </label>
                    <textarea
                      rows={3}
                      value={textContent}
                      onChange={(e) => setTextContent(e.target.value)}
                      placeholder="Briefly describe what you did or point out specific sheets/sections in your link..."
                      className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                    />
                  </div>
                </div>
              )}

              {/* OPTION 3: WRITTEN ANSWER */}
              {activeMethod === 'text' && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Your Written Solution / Tactical Plan *
                  </label>
                  <textarea
                    required
                    rows={8}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    placeholder="Type your detailed answer, methodology, training schedules, tactical diagrams breakdown, or solution steps here..."
                    className="w-full p-3 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 leading-relaxed font-mono"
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
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isQuiz
                      ? 'Submit Quiz for Grading'
                      : existingSubmission
                      ? 'Submit Revised Assignment'
                      : 'Hand In Assignment'}
                  </span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
