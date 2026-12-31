import { ModuleUnitOptions } from '../courses/ModuleUnitOptions';
import { moduleHeadings, unitNumber } from '../../utils/academicStructure';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ThumbsUp,
  HelpCircle,
  MessageSquare,
  Send,
  CheckCircle2,
  Clock,
  BookOpen,
  Layers,
  UserCheck,
  Search,
  Filter,
  Sparkles,
  TrendingUp,
  Award,
  Heart,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Course, CourseInteraction, EducatorAccount, Lesson, ServiceId } from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice, safeFormatDateTime } from '../../utils/safeHelpers';
import { isInteractionAddressedToEducator } from '../../utils/approvalHelpers';

interface CourseInteractionsTabProps {
  interactions: CourseInteraction[];
  courses: Course[];
  courseLessonsMap: Record<string, Lesson[]>;
  educators: EducatorAccount[];
  selectedService: ServiceId | 'all';
  preselectedCourseId?: string;
  isAdmin: boolean;
  currentUser: {
    uid: string;
    displayName: string;
    email: string;
  };
  onRefresh: () => Promise<void>;
}

export const CourseInteractionsTab: React.FC<CourseInteractionsTabProps> = ({
  interactions,
  courses,
  courseLessonsMap,
  educators = [],
  selectedService,
  preselectedCourseId,
  isAdmin,
  currentUser,
  onRefresh,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>(
    () => (preselectedCourseId ? preselectedCourseId : 'all')
  );
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'question' | 'enquiry' | 'praise'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'replied' | 'acknowledged' | 'resolved'>('all');
  const [instructorFilter, setInstructorFilter] = useState<string>('all');
  const [onlyAddressedToMe, setOnlyAddressedToMe] = useState<boolean>(false);
  const [activeSubView, setActiveSubView] = useState<'feed' | 'sentiment'>('sentiment');
  const [expandedCourseIds, setExpandedCourseIds] = useState<Record<string, boolean>>(() =>
    preselectedCourseId ? { [preselectedCourseId]: true } : {}
  );

  useEffect(() => {
    if (preselectedCourseId !== undefined) {
      setCourseFilter(preselectedCourseId || 'all');
      setUnitFilter('all');
      if (preselectedCourseId) {
        setExpandedCourseIds((prev) => ({ ...prev, [preselectedCourseId]: true }));
      }
    }
  }, [preselectedCourseId]);

  // Reply state per interaction
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [activeReplyId, setActiveReplyId] = useState<string | null>(null);
  const [savingReplyId, setSavingReplyId] = useState<string | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  useEffect(() => {
    if (!errorToast) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Interaction Action Notice',
      message: errorToast,
      userTaskPrompt: 'Please check your permissions and connection, then try again.',
      source: 'interactions',
    });
    setErrorToast(null);
  }, [errorToast]);

  const permittedCourseIds = useMemo(() => new Set(courses.map((c) => c.id)), [courses]);

  const currentEducatorRecord = useMemo(() => {
    const emailLower = (currentUser.email || '').trim().toLowerCase();
    return educators.find(
      (e) =>
        (e.id && e.id === currentUser.uid) ||
        (e.uid && e.uid === currentUser.uid) ||
        (emailLower && (e.email || '').trim().toLowerCase() === emailLower)
    );
  }, [educators, currentUser.uid, currentUser.email]);

  // Scope interactions by selected service & strictly to assigned courses + directed concerns when !isAdmin
  const serviceScopedInteractions = useMemo(() => {
    return interactions.filter((item) => {
      if (selectedService !== 'all' && item.serviceId !== selectedService) return false;
      if (!isAdmin) {
        if (!permittedCourseIds.has(item.courseId)) return false;
        if (!isInteractionAddressedToEducator(item, currentUser, currentEducatorRecord)) {
          return false;
        }
      }
      return true;
    });
  }, [interactions, selectedService, isAdmin, permittedCourseIds, currentUser, currentEducatorRecord]);

  const distinctInstructors = useMemo(() => {
    const map = new Map<string, string>();
    serviceScopedInteractions.forEach((i) => {
      if (i.instructorName) {
        map.set(i.instructorName, i.instructorName);
      }
    });
    return Array.from(map.values()).sort();
  }, [serviceScopedInteractions]);

  const availableUnitsForSelectedCourse = useMemo(() => {
    if (courseFilter === 'all') return [];
    return courseLessonsMap[courseFilter] || [];
  }, [courseFilter, courseLessonsMap]);

  const filteredInteractions = useMemo(() => {
    return serviceScopedInteractions.filter((item) => {
      if (courseFilter !== 'all' && item.courseId !== courseFilter) return false;
      if (unitFilter !== 'all' && item.lessonId !== unitFilter) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (instructorFilter !== 'all' && item.instructorName !== instructorFilter) return false;
      if (onlyAddressedToMe) {
        const curEmail = (currentUser.email || '').toLowerCase();
        const curName = (currentUser.displayName || '').toLowerCase();
        const matchesMe =
          item.instructorId === currentUser.uid ||
          (item.instructorEmail && curEmail && item.instructorEmail.toLowerCase() === curEmail) ||
          ((item.instructorName || '').toLowerCase() !== '' && (item.instructorName || '').toLowerCase() === curName);
        if (!matchesMe) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = [
          item.studentName,
          item.studentEmail,
          item.instructorName,
          item.courseTitle,
          item.lessonTitle,
          item.topicTitle,
          item.materialTitle,
          item.subject,
          item.message,
          item.instructorReply,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    serviceScopedInteractions,
    courseFilter,
    unitFilter,
    typeFilter,
    statusFilter,
    instructorFilter,
    onlyAddressedToMe,
    currentUser,
    searchQuery,
  ]);

  // Aggregate metrics
  const metrics = useMemo(() => {
    const total = serviceScopedInteractions.length;
    const thumbsUpCount = serviceScopedInteractions.filter((i) => i.thumbsUp || i.type === 'praise').length;
    const praiseOnlyCount = serviceScopedInteractions.filter((i) => i.type === 'praise').length;
    const questionsAndEnquiries = serviceScopedInteractions.filter(
      (i) => i.type === 'question' || i.type === 'enquiry'
    );
    const openQuestionsCount = questionsAndEnquiries.filter((i) => i.status === 'open').length;
    const answeredQuestionsCount = questionsAndEnquiries.filter(
      (i) => Boolean(i.instructorReply) || i.status === 'replied' || i.status === 'resolved'
    ).length;

    const sentimentScore = total > 0 ? Math.round((thumbsUpCount / total) * 100) : 100;
    const replyRate =
      questionsAndEnquiries.length > 0
        ? Math.round((answeredQuestionsCount / questionsAndEnquiries.length) * 100)
        : 100;

    return {
      total,
      thumbsUpCount,
      praiseOnlyCount,
      questionsCount: questionsAndEnquiries.length,
      openQuestionsCount,
      answeredQuestionsCount,
      sentimentScore,
      replyRate,
    };
  }, [serviceScopedInteractions]);

  // Course & Unit Content Sentiment Breakdown
  const courseSentimentSummaries = useMemo(() => {
    return courses
      .filter((c) => selectedService === 'all' || c.serviceId === selectedService)
      .map((course) => {
        const cInteractions = serviceScopedInteractions.filter((i) => i.courseId === course.id);
        const lessons = courseLessonsMap[course.id] || [];

        const thumbs = cInteractions.filter((i) => i.thumbsUp || i.type === 'praise').length;
        const questions = cInteractions.filter((i) => i.type === 'question' || i.type === 'enquiry').length;
        const replied = cInteractions.filter((i) => Boolean(i.instructorReply)).length;
        const openCount = cInteractions.filter((i) => i.status === 'open').length;
        const positivePct = cInteractions.length > 0 ? Math.round((thumbs / cInteractions.length) * 100) : 0;

        const unitStats = lessons.map((unit) => {
          const uInteractions = cInteractions.filter((i) => i.lessonId === unit.id);
          const uThumbs = uInteractions.filter((i) => i.thumbsUp || i.type === 'praise').length;
          const uQuestions = uInteractions.filter((i) => i.type === 'question' || i.type === 'enquiry').length;
          const uOpen = uInteractions.filter((i) => i.status === 'open').length;
          const uReplied = uInteractions.filter((i) => Boolean(i.instructorReply)).length;
          const uPositivePct = uInteractions.length > 0 ? Math.round((uThumbs / uInteractions.length) * 100) : 0;

          // Collect top praised materials/topics
          const topicCounts = new Map<string, { label: string; thumbs: number; questions: number }>();
          uInteractions.forEach((item) => {
            const label = item.materialTitle || item.topicTitle || unit.title;
            const prev = topicCounts.get(label) || { label, thumbs: 0, questions: 0 };
            if (item.thumbsUp || item.type === 'praise') prev.thumbs += 1;
            if (item.type === 'question' || item.type === 'enquiry') prev.questions += 1;
            topicCounts.set(label, prev);
          });

          return {
            unit,
            total: uInteractions.length,
            thumbs: uThumbs,
            questions: uQuestions,
            open: uOpen,
            replied: uReplied,
            positivePct: uPositivePct,
            highlights: Array.from(topicCounts.values()).sort((a, b) => b.thumbs + b.questions - (a.thumbs + a.questions)),
          };
        });

        return {
          course,
          headings: moduleHeadings(lessons, course),
          total: cInteractions.length,
          thumbs,
          questions,
          replied,
          openCount,
          positivePct,
          unitStats,
        };
      })
      .filter((cs) => isAdmin || cs.total > 0 || permittedCourseIds.has(cs.course.id))
      .sort((a, b) => b.total - a.total);
  }, [courses, courseLessonsMap, serviceScopedInteractions, selectedService, isAdmin, permittedCourseIds]);

  const handleSendReply = async (interactionId: string) => {
    const text = (replyDrafts[interactionId] || '').trim();
    if (!text) return;
    setSavingReplyId(interactionId);
    setErrorToast(null);
    try {
      await educationService.replyToCourseInteraction(interactionId, {
        replyText: text,
        repliedById: currentUser.uid,
        repliedByName: currentUser.displayName || currentUser.email || 'Instructor',
        status: 'replied',
        isAdmin,
      });
      setReplyDrafts((prev) => ({ ...prev, [interactionId]: '' }));
      setActiveReplyId(null);
      setFeedbackToast(
        isAdmin
          ? 'Reply sent directly to student!'
          : 'Reply submitted for Administrator approval before appearing to the student.'
      );
      setTimeout(() => setFeedbackToast(null), 4000);
      await onRefresh();
    } catch (err) {
      console.info('Interaction reply notice:', err);
      setErrorToast(getReadableErrorMessage(err, 'Could not send the reply. Please try again.'));
    } finally {
      setSavingReplyId(null);
    }
  };

  const handleQuickStatus = async (interactionId: string, status: CourseInteraction['status']) => {
    setSavingReplyId(interactionId);
    setErrorToast(null);
    try {
      await educationService.updateCourseInteractionStatus(interactionId, status, {
        uid: currentUser.uid,
        name: currentUser.displayName || currentUser.email || 'Instructor',
        isAdmin,
      });
      setFeedbackToast(
        isAdmin
          ? `Marked interaction as ${status}.`
          : `Status update (${status}) submitted for Administrator approval.`
      );
      setTimeout(() => setFeedbackToast(null), 3500);
      await onRefresh();
    } catch (err) {
      console.info('Interaction status update notice:', err);
      setErrorToast(getReadableErrorMessage(err, 'Could not update interaction status. Please try again.'));
    } finally {
      setSavingReplyId(null);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in">
      {feedbackToast && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {/* Executive Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Total Interactions</span>
            <MessageSquare className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">
            {metrics.total}
          </div>
          <p className="text-[11px] text-slate-500">
            Student ↔ Instructor messages & reactions
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 shadow-xs space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 flex items-center justify-between">
            <span>Praise & Thumbs Up</span>
            <ThumbsUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-800 flex items-baseline gap-2">
            <span>{metrics.thumbsUpCount}</span>
            <span className="text-xs font-bold text-emerald-700">({metrics.sentimentScore}% Positive)</span>
          </div>
          <p className="text-[11px] text-emerald-700">
            Topics & materials appreciated by learners
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 shadow-xs space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800 flex items-center justify-between">
            <span>Questions & Enquiries</span>
            <HelpCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-900 flex items-baseline gap-2">
            <span>{metrics.questionsCount}</span>
            <span className="text-xs font-bold text-rose-700">
              {metrics.openQuestionsCount} awaiting reply
            </span>
          </div>
          <p className="text-[11px] text-amber-800">
            Direct topic & material clarification requests
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 shadow-xs space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 flex items-center justify-between">
            <span>Instructor Reply Rate</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-blue-900">
            {metrics.replyRate}%
          </div>
          <p className="text-[11px] text-blue-700">
            {metrics.answeredQuestionsCount} of {metrics.questionsCount} questions answered
          </p>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900">
            {isAdmin
              ? 'Course Sentiment & Student–Instructor Engagement Oversight'
              : 'My Course Q&A, Enquiries & Topic Praise'}
          </h2>
          <p className="text-xs text-slate-500">
            See how students feel about specific courses, modules, and materials, and monitor or reply to instructor questions.
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveSubView('sentiment')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeSubView === 'sentiment'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Course & Module Sentiment</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('feed')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeSubView === 'feed'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>All Messages ({serviceScopedInteractions.length})</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: COURSE & UNIT SENTIMENT ANALYTICS */}
      {activeSubView === 'sentiment' && (
        <div className="space-y-4">
          {courseSentimentSummaries.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
              No courses available in this workspace yet.
            </div>
          ) : (
            courseSentimentSummaries.map((cs) => {
              const isExpanded = expandedCourseIds[cs.course.id] ?? cs.total > 0;
              return (
                <div
                  key={cs.course.id}
                  className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCourseIds((prev) => ({
                        ...prev,
                        [cs.course.id]: !isExpanded,
                      }))
                    }
                    className="w-full p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                          {cs.course.serviceId}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          Lead: {cs.course.instructorName || 'Sportech Faculty'}
                        </span>
                        {cs.openCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
                            {cs.openCount} Unanswered
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900">
                        {cs.course.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="flex items-center gap-3 text-xs">
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold flex items-center gap-1">
                          <ThumbsUp className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{cs.thumbs} Praise</span>
                        </span>
                        <span className="px-2.5 py-1 rounded-xl bg-blue-50 text-blue-800 border border-blue-200 font-bold flex items-center gap-1">
                          <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
                          <span>{cs.questions} Q&A</span>
                        </span>
                        {cs.total > 0 && (
                          <span className="text-xs font-black text-emerald-700">
                            {cs.positivePct}% 👍
                          </span>
                        )}
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-5 pb-5 pt-2 border-t border-slate-100 bg-slate-50/50 space-y-3">
                      {cs.unitStats.length === 0 ? (
                        <div className="p-4 rounded-xl bg-white border border-dashed border-slate-200 text-xs text-slate-500 text-center">
                          No syllabus modules created for this course yet.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {cs.unitStats.map((us, uIdx) => (
                            <React.Fragment key={us.unit.id}>
                            {cs.headings[us.unit.id] && <p className="md:col-span-2 pt-1 text-[14px] font-bold text-black">{cs.headings[us.unit.id]}</p>}
                            <div
                              className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3 shadow-2xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    {unitNumber(us.unit.id, cs.unitStats.map((x) => x.unit), cs.course) || uIdx + 1} • Instructor: {us.unit.instructorName || cs.course.instructorName || 'Faculty'}
                                  </span>
                                  <h4 className="font-bold text-xs sm:text-sm text-slate-900 min-w-0 wrap-break-word">
                                    {us.unit.title}
                                  </h4>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border shrink-0 ${
                                    us.total === 0
                                      ? 'bg-slate-50 text-slate-500 border-slate-200'
                                      : us.positivePct >= 65
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : us.open > 0
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-blue-50 text-blue-800 border-blue-200'
                                  }`}
                                >
                                  {us.total === 0
                                    ? 'No Feedback Yet'
                                    : us.positivePct >= 65
                                    ? `Highly Appreciated (${us.positivePct}% 👍)`
                                    : 'Active Discussion'}
                                </span>
                              </div>

                              {/* Progress / Sentiment Ratio Bar */}
                              <div className="space-y-1">
                                <div className="flex items-center justify-between text-[11px] text-slate-600">
                                  <span>👍 {us.thumbs} Praise / Thumbs Up</span>
                                  <span>❓ {us.questions} Questions ({us.replied} Replied)</span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden flex">
                                  {us.total > 0 ? (
                                    <>
                                      <div
                                        className="h-full bg-emerald-500"
                                        style={{ width: `${(us.thumbs / (us.thumbs + us.questions || 1)) * 100}%` }}
                                      />
                                      <div
                                        className="h-full bg-blue-500"
                                        style={{ width: `${(us.questions / (us.thumbs + us.questions || 1)) * 100}%` }}
                                      />
                                    </>
                                  ) : null}
                                </div>
                              </div>

                              {us.highlights.length > 0 && (
                                <div className="pt-2 border-t border-slate-100 space-y-1">
                                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                    Topic & Material Sentiment Breakdown
                                  </span>
                                  {us.highlights.slice(0, 3).map((hl) => (
                                    <div
                                      key={hl.label}
                                      className="flex items-center justify-between text-[11px] bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100"
                                    >
                                      <span className="font-medium text-slate-700 min-w-0 wrap-break-word mr-2">
                                        {hl.label}
                                      </span>
                                      <span className="text-[10px] font-bold shrink-0 text-slate-600">
                                        {hl.thumbs > 0 ? `👍 ${hl.thumbs}` : ''}{' '}
                                        {hl.questions > 0 ? `❓ ${hl.questions}` : ''}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {us.total > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCourseFilter(cs.course.id);
                                    setUnitFilter(us.unit.id);
                                    setActiveSubView('feed');
                                  }}
                                  className="w-full py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[11px] transition-colors cursor-pointer"
                                >
                                  Inspect {us.total} Interaction{us.total > 1 ? 's' : ''} in This Module →
                                </button>
                              )}
                            </div>
                            </React.Fragment>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* VIEW 2: FULL STUDENT <-> INSTRUCTOR INTERACTION FEED & REPLY WORKSPACE */}
      {activeSubView === 'feed' && (
        <div className="space-y-4">
          {/* Filters Toolbar */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3">
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by student, instructor, course, module, topic, or question..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              {isAdmin && (
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={onlyAddressedToMe}
                    onChange={(e) => setOnlyAddressedToMe(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Addressed to Me Only</span>
                </label>
              )}
            </div>

            <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-2.5 text-xs`}>
              <select
                value={courseFilter}
                onChange={(e) => {
                  setCourseFilter(e.target.value);
                  setUnitFilter('all');
                }}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Courses</option>
                {courses
                  .filter((c) => selectedService === 'all' || c.serviceId === selectedService)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
              </select>

              <select
                value={unitFilter}
                onChange={(e) => setUnitFilter(e.target.value)}
                disabled={courseFilter === 'all'}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-blue-600 disabled:bg-slate-100 disabled:text-slate-400"
              >
                <option value="all">All Modules</option>
                <ModuleUnitOptions units={availableUnitsForSelectedCourse} course={courses.find((c) => c.id === courseFilter)} />
              </select>

              {isAdmin && (
                <select
                  value={instructorFilter}
                  onChange={(e) => setInstructorFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-blue-600"
                >
                  <option value="all">All Instructors</option>
                  {distinctInstructors.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Types</option>
                <option value="question">Learning Questions</option>
                <option value="enquiry">Topic Enquiries</option>
                <option value="praise">Praise & Thumbs Up 👍 </option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-blue-600"
              >
                <option value="all">All Statuses</option>
                <option value="open">Open / Awaiting Reply</option>
                <option value="replied">Replied</option>
                <option value="acknowledged">Acknowledged</option>
                <option value="resolved">Resolved</option>
              </select>
            </div>
          </div>

          {/* Filtered Feed */}
          {filteredInteractions.length === 0 ? (
            <div className="p-10 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
              <Filter className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-800">No Matching Student–Instructor Interactions</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                When learners send questions, enquiries, or thumbs-up praise from within a module or learning material, they appear here immediately.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredInteractions.map((item) => {
                const isReplying = activeReplyId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`p-5 rounded-2xl bg-white border shadow-xs space-y-3 ${
                      item.type === 'praise'
                        ? 'border-emerald-200'
                        : item.status === 'open'
                        ? 'border-amber-300'
                        : 'border-slate-200'
                    }`}
                  >
                    {/* Header Row */}
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                              item.type === 'praise'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : item.type === 'enquiry'
                                ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                                : 'bg-blue-100 text-blue-800 border-blue-300'
                            }`}
                          >
                            {item.type === 'praise'
                              ? '👍 Topic Praise'
                              : item.type === 'enquiry'
                              ? 'Topic Enquiry'
                              : 'Student Question'}
                          </span>

                          {item.thumbsUp && item.type !== 'praise' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                              <ThumbsUp className="w-3 h-3" />
                              <span>Thumbs Up</span>
                            </span>
                          )}

                          {item.praiseTag && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                              <Heart className="w-3 h-3 text-emerald-600" />
                              <span>{item.praiseTag}</span>
                            </span>
                          )}

                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                              item.status === 'open'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : item.status === 'replied' || item.status === 'resolved'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {item.status}
                          </span>

                          {item.replyApprovalStatus === 'pending_approval' && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-amber-50 text-amber-800 border-amber-200 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              <span>
                                {item.pendingStatus ? `Pending Admin Approval (→ ${item.pendingStatus})` : 'Reply Pending Admin Approval'}
                              </span>
                            </span>
                          )}
                          {item.replyApprovalStatus === 'rejected' && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-rose-50 text-rose-700 border-rose-200">
                              Reply Rejected by Admin
                            </span>
                          )}
                        </div>

                        {/* Student -> Instructor Pairing */}
                        <div className="text-xs text-slate-700 flex items-center gap-2 flex-wrap">
                          <span>
                            From: <strong className="text-slate-900">{item.studentName}</strong>{' '}
                            <span className="text-slate-400">({item.studentEmail})</span>
                          </span>
                          <span className="text-slate-300">→</span>
                          <span className="flex items-center gap-1 text-blue-800 font-semibold">
                            <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                            <span>
                              To Instructor: <strong>{item.instructorName}</strong>{' '}
                              {item.instructorRole ? `(${item.instructorRole})` : ''}
                            </span>
                          </span>
                        </div>

                        {/* Course > Unit > Material Breadcrumb */}
                        <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                          <span className="flex items-center gap-1 font-semibold text-slate-700">
                            <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                            {item.courseTitle}
                          </span>
                          <span>›</span>
                          <span className="font-medium text-slate-700">{item.lessonTitle}</span>
                          {item.topicTitle && (
                            <>
                              <span>›</span>
                              <span className="flex items-center gap-1 text-purple-700 font-medium">
                                <Layers className="w-3 h-3" />
                                {item.topicTitle}
                              </span>
                            </>
                          )}
                          {item.materialTitle && item.materialTitle !== item.lessonTitle && (
                            <>
                              <span>›</span>
                              <span className="px-2 py-0.2 rounded bg-slate-100 text-slate-800 font-semibold border border-slate-200">
                                Material: {item.materialTitle}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <span className="text-[10px] text-slate-400 whitespace-nowrap shrink-0">
                        {safeFormatDateTime(item.createdAt)}
                      </span>
                    </div>

                    {/* Message Body */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 space-y-1">
                      {item.subject && (
                        <div className="font-bold text-slate-900">{item.subject}</div>
                      )}
                      <p className="leading-relaxed whitespace-pre-line">{item.message}</p>
                    </div>

                    {/* Existing Instructor Reply */}
                    {item.instructorReply && (
                      <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase text-blue-800 flex-wrap gap-1">
                          <span className="flex items-center gap-1">
                            <Award className="w-3.5 h-3.5 text-blue-600" />
                            Instructor Response • {item.repliedByName || item.instructorName}
                          </span>
                          <div className="flex items-center gap-2">
                            {item.replyApprovalStatus && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                                  item.replyApprovalStatus === 'pending_approval'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : item.replyApprovalStatus === 'rejected'
                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                }`}
                              >
                                {item.replyApprovalStatus === 'pending_approval'
                                  ? 'Pending Admin Approval'
                                  : item.replyApprovalStatus === 'rejected'
                                  ? 'Rejected'
                                  : 'Approved & Visible'}
                              </span>
                            )}
                            {item.repliedAt && (
                              <span className="font-normal text-blue-600">
                                {safeFormatDateTime(item.repliedAt)}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-slate-800 leading-relaxed whitespace-pre-line">
                          {item.instructorReply}
                        </p>
                        {item.replyReviewNotes && (
                          <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2">
                            <span className="font-bold">Admin Review Note: </span>
                            {item.replyReviewNotes}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Inline Reply & Action Controls */}
                    {isReplying ? (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-blue-200 space-y-2.5">
                        <textarea
                          rows={3}
                          value={replyDrafts[item.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder={`Write a helpful explanation or response to ${item.studentName}...`}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 focus:outline-none focus:border-blue-600"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveReplyId(null)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-600 text-xs font-semibold hover:bg-white cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingReplyId === item.id || !(replyDrafts[item.id] || '').trim()}
                            onClick={() => handleSendReply(item.id)}
                            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>{savingReplyId === item.id ? 'Sending...' : 'Post Reply'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end gap-2 flex-wrap pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveReplyId(item.id);
                            if (item.instructorReply && !replyDrafts[item.id]) {
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [item.id]: item.instructorReply || '',
                              }));
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{item.instructorReply ? 'Edit Reply' : 'Reply to Student'}</span>
                        </button>

                        {item.status !== 'acknowledged' && item.type === 'praise' && (
                          <button
                            type="button"
                            disabled={savingReplyId === item.id}
                            onClick={() => handleQuickStatus(item.id, 'acknowledged')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>Acknowledge Praise</span>
                          </button>
                        )}

                        {item.status !== 'resolved' && (
                          <button
                            type="button"
                            disabled={savingReplyId === item.id}
                            onClick={() => handleQuickStatus(item.id, 'resolved')}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Mark Resolved</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
