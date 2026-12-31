import React, { useState, useEffect, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  X,
  ThumbsUp,
  HelpCircle,
  MessageSquare,
  Send,
  CheckCircle2,
  Sparkles,
  UserCheck,
  Clock,
  Layers,
  Award,
  Heart,
} from 'lucide-react';
import {
  CourseInteraction,
  InteractionType,
  ServiceId,
  UnitTopic,
} from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { notifyPopupError, safeFiniteNumber, safeFormatDate } from '../../utils/safeHelpers';
import { ResolvedInstructor } from '../../utils/instructorResolver';
import { isInteractionReplyApproved } from '../../utils/approvalHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';

export interface InteractionTargetContext {
  courseId: string;
  courseTitle: string;
  serviceId: ServiceId;
  lessonId: string;
  lessonTitle: string;
  topicId?: string;
  topicTitle?: string;
  materialId?: string;
  materialTitle?: string;
  materialType?: string;
  instructorId?: string;
  instructorName: string;
  instructorEmail?: string;
  instructorRole?: string;
  availableInstructors?: ResolvedInstructor[];
  unitTopics?: UnitTopic[];
  initialMode?: 'question' | 'praise';
}

const PRAISE_TAGS = [
  'Clear & Easy to Follow',
  'Great Practical Example',
  'Inspiring Topic Delivery',
  'Well-Structured Notes',
  'Helpful Demonstration',
];

interface StudentInstructorFeedbackModalProps {
  target: InteractionTargetContext | null;
  onClose: () => void;
  currentUser: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
  } | null;
  existingInteractions?: CourseInteraction[];
  onInteractionCreated?: (created: CourseInteraction) => void;
}

export const StudentInstructorFeedbackModal: React.FC<StudentInstructorFeedbackModalProps> = ({
  target,
  onClose,
  currentUser,
  existingInteractions = [],
  onInteractionCreated,
}) => {
  const [mode, setMode] = useState<'question' | 'praise'>(target?.initialMode || 'question');
  const [inquirySubtype, setInquirySubtype] = useState<'question' | 'enquiry'>('question');
  const [selectedTopicTitle, setSelectedTopicTitle] = useState<string>(target?.topicTitle || '');
  const [selectedTopicId, setSelectedTopicId] = useState<string>(target?.topicId || '');
  const [selectedInstructorIdx, setSelectedInstructorIdx] = useState<number>(0);
  const [subject, setSubject] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [includeThumbsUp, setIncludeThumbsUp] = useState<boolean>(false);
  const [praiseTag, setPraiseTag] = useState<string>(PRAISE_TAGS[0]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsgState] = useState<string | null>(null);
  const setErrorMsg = (msg: string | null) => {
    setErrorMsgState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Instructor Message Issue',
        where: 'Course Q&A · Instructor Feedback',
        message: msg,
        source: 'StudentInstructorFeedbackPanel',
      });
    }
  };
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setMode(target.initialMode || 'question');
    setInquirySubtype('question');
    setSelectedTopicTitle(target.topicTitle || '');
    setSelectedTopicId(target.topicId || '');
    setSelectedInstructorIdx(0);
    setSubject(
      target.materialTitle
        ? `Question on: ${target.materialTitle}`
        : target.topicTitle
        ? `Question on: ${target.topicTitle}`
        : ''
    );
    setMessage('');
    setIncludeThumbsUp(false);
    setPraiseTag(PRAISE_TAGS[0]);
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [target]);

  // Keyboard: focus stays inside, Escape closes this window only (task 10.1j).
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: !!target, onClose });

  if (!target) return null;

  const instructorOptions: ResolvedInstructor[] =
    target.availableInstructors && target.availableInstructors.length > 0
      ? target.availableInstructors
      : [
          {
            instructorId: target.instructorId,
            instructorName: target.instructorName,
            instructorEmail: target.instructorEmail,
            instructorRole: target.instructorRole || 'Module Instructor',
            source: 'unit',
          },
        ];

  const chosenInstructor = instructorOptions[selectedInstructorIdx] || instructorOptions[0];

  const scopedHistory = existingInteractions.filter((item) => {
    if (item.courseId !== target.courseId || item.lessonId !== target.lessonId) return false;
    if (target.materialId && item.materialId) {
      return item.materialId === target.materialId;
    }
    if (target.topicTitle && item.topicTitle) {
      return item.topicTitle.toLowerCase() === target.topicTitle.toLowerCase();
    }
    return true;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser?.uid) {
      setErrorMsg('Please sign in to message your instructor.');
      return;
    }

    if (mode === 'question' && !message.trim()) {
      setErrorMsg('Please enter your question or enquiry for the instructor.');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    try {
      const typeToSave: InteractionType = mode === 'praise' ? 'praise' : inquirySubtype;
      const thumbsUpToSave = mode === 'praise' ? true : includeThumbsUp;
      const finalMessage =
        mode === 'praise'
          ? message.trim() || `Thumbs up on "${target.materialTitle || selectedTopicTitle || target.lessonTitle}" — ${praiseTag}.`
          : message.trim();

      const created = await educationService.createCourseInteraction({
        type: typeToSave,
        thumbsUp: thumbsUpToSave,
        praiseTag: mode === 'praise' ? praiseTag : undefined,
        sentimentLabel:
          mode === 'praise'
            ? 'positive'
            : inquirySubtype === 'question'
            ? 'curious'
            : 'needs_clarification',
        courseId: target.courseId,
        courseTitle: target.courseTitle,
        serviceId: target.serviceId,
        lessonId: target.lessonId,
        lessonTitle: target.lessonTitle,
        topicId: selectedTopicId || target.topicId,
        topicTitle: selectedTopicTitle || target.topicTitle,
        materialId: target.materialId || target.lessonId,
        materialTitle: target.materialTitle || target.lessonTitle,
        materialType: target.materialType || 'unit',
        instructorId: chosenInstructor.instructorId,
        instructorName: chosenInstructor.instructorName,
        instructorEmail: chosenInstructor.instructorEmail,
        instructorRole: chosenInstructor.instructorRole,
        studentId: currentUser.uid,
        studentName: currentUser.displayName || currentUser.email?.split('@')[0] || 'Student',
        studentEmail: currentUser.email || '',
        subject:
          mode === 'praise'
            ? `Praise: ${target.materialTitle || selectedTopicTitle || target.lessonTitle}`
            : subject.trim() || `Enquiry on ${target.materialTitle || target.lessonTitle}`,
        message: finalMessage,
      });

      onInteractionCreated?.(created);
      setSuccessMsg(
        mode === 'praise'
          ? `Your praise & thumbs-up was sent to ${chosenInstructor.instructorName}!`
          : `Your ${inquirySubtype} was delivered directly to ${chosenInstructor.instructorName}.`
      );
      setMessage('');
      setIncludeThumbsUp(false);
    } catch (err: any) {
      setErrorMsg(getReadableErrorMessage(err, 'Could not send message right now. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
    >
      <div className="relative w-full max-w-2xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-linear-to-r from-blue-50 via-indigo-50/40 to-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200 flex items-center gap-1">
                <MessageSquare className="w-3 h-3" />
                <span>Direct Instructor Interaction</span>
              </span>
              <span className="text-[11px] font-semibold text-slate-500 min-w-0 wrap-break-word">
                {target.courseTitle}
              </span>
            </div>
            <h3 className="font-bold text-base sm:text-lg text-slate-900 min-w-0 wrap-break-word">
              {target.materialTitle || target.topicTitle || target.lessonTitle}
            </h3>
            <p className="text-[11px] text-slate-500 min-w-0 wrap-break-word">
              Module: {target.lessonTitle}
              {target.topicTitle ? ` • Topic: ${target.topicTitle}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Close instructor feedback dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Specific Target Instructor Banner */}
          <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-sm shrink-0 shadow-xs">
                {chosenInstructor.instructorName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>
                    {chosenInstructor.source === 'material'
                      ? 'Material Instructor'
                      : chosenInstructor.source === 'unit'
                      ? 'Module Instructor'
                      : 'Course Lead Instructor'}
                  </span>
                </div>
                <div className="font-bold text-sm text-slate-900 min-w-0 wrap-break-word">
                  {chosenInstructor.instructorName}
                </div>
                <div className="text-[11px] text-slate-500 min-w-0 wrap-anywhere">
                  {chosenInstructor.instructorRole}
                  {chosenInstructor.instructorEmail ? ` • ${chosenInstructor.instructorEmail}` : ''}
                </div>
              </div>
            </div>

            {instructorOptions.length > 1 && (
              <div className="shrink-0">
                <label className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                  Recipient Instructor
                </label>
                <select
                  value={safeFiniteNumber(selectedInstructorIdx, 0)}
                  onChange={(e) => setSelectedInstructorIdx(Math.max(0, safeFiniteNumber(e.target.value, 0)))}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-600"
                >
                  {instructorOptions.map((opt, idx) => (
                    <option key={`${opt.instructorName}_${idx}`} value={idx}>
                      {opt.instructorName} ({opt.source === 'material' ? 'Material Author' : opt.source === 'unit' ? 'Module Lead' : 'Course Lead'})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Mode Selector */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-2xl border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setMode('question');
                setSuccessMsg(null);
                setErrorMsg(null);
              }}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === 'question'
                  ? 'bg-white text-blue-700 shadow-xs border border-blue-200'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <HelpCircle className="w-4 h-4" />
              <span>Ask Question / Enquiry</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('praise');
                setSuccessMsg(null);
                setErrorMsg(null);
              }}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === 'praise'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ThumbsUp className="w-4 h-4" />
              <span>Send Praise & Thumbs Up</span>
            </button>
          </div>

          {errorMsg && (
            <PopupMessageNotice
              variant="error"
              title="Feedback Notice"
              message={errorMsg}
              onDismiss={() => setErrorMsg(null)}
            />
          )}

          {successMsg && (
            <PopupMessageNotice
              variant="success"
              title="Feedback Sent"
              message={successMsg}
              onDismiss={() => setSuccessMsg(null)}
            />
          )}

          {/* Composer Form */}
          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            {/* Optional Topic Picker when unit topics exist */}
            {target.unitTopics && target.unitTopics.length > 0 && (
              <div>
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1.5">
                  Related Topic Inside This Module (Optional)
                </label>
                <select
                  value={selectedTopicTitle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedTopicTitle(val);
                    const matched = target.unitTopics?.find((t) => t.title === val);
                    setSelectedTopicId(matched?.id || '');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-blue-600"
                >
                  <option value="">General Module / Specific Material ({target.materialTitle || target.lessonTitle})</option>
                  {target.unitTopics.map((tp) => (
                    <option key={tp.id} value={tp.title}>
                      {tp.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {mode === 'question' ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Type:</span>
                  <button
                    type="button"
                    onClick={() => setInquirySubtype('question')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      inquirySubtype === 'question'
                        ? 'bg-blue-50 text-blue-700 border-blue-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Learning Question
                  </button>
                  <button
                    type="button"
                    onClick={() => setInquirySubtype('enquiry')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      inquirySubtype === 'enquiry'
                        ? 'bg-indigo-50 text-indigo-700 border-indigo-300'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Topic Enquiry / Clarification
                  </button>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
                    Subject / Concept
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g., Clarification on tactical pressing trigger in Topic 2"
                    maxLength={180}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
                    Your Question or Enquiry on What You Learnt *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={`Ask ${chosenInstructor.instructorName} anything about what you learnt in "${target.materialTitle || target.lessonTitle}"...`}
                    maxLength={2000}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-600 leading-relaxed"
                  />
                </div>

                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer text-xs text-emerald-900">
                  <input
                    type="checkbox"
                    checked={includeThumbsUp}
                    onChange={(e) => setIncludeThumbsUp(e.target.checked)}
                    className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <ThumbsUp className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="font-medium">Also give a Thumbs Up 👍 on this material / topic</span>
                </label>
              </>
            ) : (
              <>
                <div className="space-y-2">
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                    What Did You Appreciate Most?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {PRAISE_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setPraiseTag(tag)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                          praiseTag === tag
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span>{tag}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
                    Appreciation Note to {chosenInstructor.instructorName} (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={`Share what you enjoyed or learnt best from "${target.materialTitle || target.lessonTitle}"...`}
                    maxLength={2000}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-emerald-600 leading-relaxed"
                  />
                </div>
              </>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submitting}
                className={`px-5 py-2.5 rounded-xl text-white text-xs font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer disabled:opacity-50 ${
                  mode === 'praise'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {submitting ? (
                  <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : mode === 'praise' ? (
                  <ThumbsUp className="w-3.5 h-3.5" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>
                  {mode === 'praise'
                    ? `Send Thumbs Up & Praise`
                    : `Send ${inquirySubtype === 'enquiry' ? 'Enquiry' : 'Question'} to Instructor`}
                </span>
              </button>
            </div>
          </form>

          {/* Student's Scoped Interaction History for this Material / Unit */}
          {scopedHistory.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                  <span>Your Activity & Replies on This Item ({scopedHistory.length})</span>
                </h4>
              </div>

              <div className="space-y-2.5">
                {scopedHistory.map((item) => (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                      item.type === 'praise'
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                            item.type === 'praise'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : item.type === 'enquiry'
                              ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                              : 'bg-blue-100 text-blue-800 border-blue-300'
                          }`}
                        >
                          {item.type === 'praise' ? '👍 Praise' : item.type === 'enquiry' ? 'Enquiry' : 'Question'}
                        </span>
                        {item.thumbsUp && item.type !== 'praise' && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            👍 Thumbs Up
                          </span>
                        )}
                        <span className="text-[11px] font-semibold text-slate-700">
                          To: {item.instructorName}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {safeFormatDate(item.createdAt)}
                      </span>
                    </div>

                    <p className="text-slate-700 leading-relaxed">{item.message}</p>

                    {isInteractionReplyApproved(item) ? (
                      <div className="p-2.5 rounded-xl bg-white border border-blue-200 space-y-1">
                        <div className="text-[10px] font-bold uppercase text-blue-700 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Reply from {item.repliedByName || item.instructorName}</span>
                        </div>
                        <p className="text-slate-800 leading-relaxed">{item.instructorReply}</p>
                      </div>
                    ) : item.replyApprovalStatus === 'pending_approval' ? (
                      <div className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-medium">
                        <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>Instructor reply submitted — pending Administrator approval</span>
                      </div>
                    ) : (
                      <div className="text-[10px] text-slate-500 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>
                          {item.status === 'acknowledged'
                            ? 'Acknowledged by instructor'
                            : 'Sent to instructor — awaiting reply'}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface UnitInteractionsPanelProps {
  courseId: string;
  courseTitle: string;
  serviceId: ServiceId;
  lessonId: string;
  lessonTitle: string;
  instructor: ResolvedInstructor;
  availableInstructors: ResolvedInstructor[];
  unitTopics: UnitTopic[];
  interactions: CourseInteraction[];
  currentUser: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
  } | null;
  onOpenFeedbackModal: (initialMode: 'question' | 'praise', topic?: UnitTopic) => void;
}

export const UnitInteractionsPanel: React.FC<UnitInteractionsPanelProps> = ({
  courseTitle,
  lessonTitle,
  instructor,
  interactions,
  onOpenFeedbackModal,
}) => {
  return (
    <div className="space-y-4 animate-in fade-in">
      {/* Header Prompt Card */}
      <div className="p-4 sm:p-5 rounded-2xl bg-linear-to-r from-blue-50 via-indigo-50/50 to-emerald-50/40 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
              Module Q&A & Appreciation
            </span>
            <span className="text-[11px] font-semibold text-slate-600">
              Instructor: <strong className="text-slate-900">{instructor.instructorName}</strong>
            </span>
          </div>
          <h4 className="font-bold text-sm text-slate-900">
            Have a question on what you learnt in {lessonTitle}, or want to praise a topic?
          </h4>
          <p className="text-xs text-slate-600">
            Messages here go directly to the specific instructor teaching this module or material inside {courseTitle}.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => onOpenFeedbackModal('praise')}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>Praise / Thumbs Up</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenFeedbackModal('question')}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>Ask Question / Enquiry</span>
          </button>
        </div>
      </div>

      {/* Unit Interaction Threads */}
      {interactions.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2">
          <MessageSquare className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-xs font-bold text-slate-700">
            No questions or praise sent in this module yet
          </div>
          <p className="text-[11px] text-slate-500 max-w-md mx-auto">
            Use the buttons above or click the 👍 Praise / Ask Instructor button on any reading, video, audio, or topic in this module.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {interactions.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                      item.type === 'praise'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : item.type === 'enquiry'
                        ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                        : 'bg-blue-50 text-blue-800 border-blue-200'
                    }`}
                  >
                    {item.type === 'praise' ? '👍 Topic Praise' : item.type === 'enquiry' ? 'Enquiry' : 'Question'}
                  </span>
                  {item.thumbsUp && item.type !== 'praise' && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      👍 Thumbs Up
                    </span>
                  )}
                  <span className="font-bold text-slate-900 text-xs">
                    {item.materialTitle || item.topicTitle || item.lessonTitle}
                  </span>
                </div>
                <span className="text-[10px] text-slate-400">
                  Sent {safeFormatDate(item.createdAt)}
                </span>
              </div>

              <div className="text-[11px] text-slate-500 flex items-center gap-3 flex-wrap">
                <span className="flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                  To: <strong className="text-slate-700">{item.instructorName}</strong>
                </span>
                {item.topicTitle && (
                  <span className="flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5 text-purple-600" />
                    Topic: <strong className="text-slate-700">{item.topicTitle}</strong>
                  </span>
                )}
                {item.praiseTag && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold flex items-center gap-1">
                    <Heart className="w-3 h-3" />
                    {item.praiseTag}
                  </span>
                )}
              </div>

              <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200/80 leading-relaxed whitespace-pre-line">
                {item.message}
              </p>

              {isInteractionReplyApproved(item) ? (
                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-bold text-blue-800 uppercase tracking-wider">
                    <span className="flex items-center gap-1">
                      <Award className="w-3.5 h-3.5 text-blue-600" />
                      Instructor Reply • {item.repliedByName || item.instructorName}
                    </span>
                    {item.repliedAt && (
                      <span className="font-normal text-blue-600">
                        {safeFormatDate(item.repliedAt)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                    {item.instructorReply}
                  </p>
                </div>
              ) : item.replyApprovalStatus === 'pending_approval' ? (
                <div className="flex items-center gap-1.5 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl font-medium">
                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>Instructor reply submitted — pending Administrator approval</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {item.status === 'acknowledged'
                      ? 'Acknowledged by instructor 👍'
                      : `Waiting for ${item.instructorName} to respond`}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
